/* global Gmail, LockService, PropertiesService, ScriptApp, UrlFetchApp, Utilities */

function installMilhasTrigger() {
  const existing = ScriptApp.getProjectTriggers()
    .some((trigger) => trigger.getHandlerFunction() === 'importMilhasMail')
  if (!existing) ScriptApp.newTrigger('importMilhasMail').timeBased().everyMinutes(5).create()
}

function removeMilhasTrigger() {
  ScriptApp.getProjectTriggers().filter((trigger) => trigger.getHandlerFunction() === 'importMilhasMail')
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger))
}

function importMilhasMail() {
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(500)) return
  try {
    const started = Date.now()
    const config = PropertiesService.getScriptProperties().getProperties()
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/functions\/v1\/ingest-email$/.test(config.INGEST_URL || '') ||
        !/^[a-z0-9_-]{1,48}$/.test(config.INGEST_CHANNEL || '') || (config.INGEST_SECRET || '').length < 32) {
      throw new Error('Revise INGEST_URL, INGEST_CHANNEL e INGEST_SECRET nas propriedades do projeto.')
    }
    const senders = JSON.parse(config.INGEST_SENDERS || '{}')
    const labels = Gmail.Users.Labels.list('me').labels
    const input = labels.find((label) => label.name === (config.INPUT_LABEL || 'Milhas-coletar'))
    if (!input) throw new Error('Crie e configure o marcador de entrada antes de ativar.')
    const done = getMilhasLabel(labels, 'Milhas-importado')
    const held = getMilhasLabel(labels, 'Milhas-revisar-origem')
    const items = []
    const pending = Gmail.Users.Messages.list('me', { labelIds: [input.id], maxResults: 8 }).messages || []
    for (const candidate of pending) {
      if (Date.now() - started > 10_000) break
      const message = Gmail.Users.Messages.get('me', candidate.id, { format: 'full' })
      const headers = message.payload?.headers || []
      const from = headers.find((header) => header.name.toLowerCase() === 'from')?.value || ''
      const sender = (from.match(/<([^<>\s]+)>$/)?.[1] || from).trim().toLowerCase()
      const policy = Object.hasOwn(senders, sender) ? senders[sender] : null
      if (!policy || (message.sizeEstimate || 0) > 350_000) {
        Gmail.Users.Messages.modify({ addLabelIds: [held.id], removeLabelIds: [input.id] }, 'me', message.id)
        continue
      }
      const subject = headers.find((header) => header.name.toLowerCase() === 'subject')?.value || ''
      const parts = readMilhasText(message.payload)
      const raw = parts.join(' ').slice(0, 32_000)
      items.push({
        id: message.id,
        sender,
        subject: sanitizeMilhasText(subject.replace(/^(?:(?:oi|olá|prezad[ao])\s+)?[\p{L} ]{2,30},\s*/iu, ''), 160),
        evidence: selectMilhasEvidence(raw),
        url: selectMilhasLink(raw, policy),
        receivedAt: new Date(Number(message.internalDate)).toISOString(),
      })
    }
    const statuses = sendMilhasBatch(config, items)
    const attempted = new Set(items.map((item) => item.id))
    for (const { id, status } of statuses) {
      if (!attempted.has(id)) continue
      if (['imported', 'review', 'duplicate', 'sender_not_allowed'].includes(status)) {
        const label = status === 'sender_not_allowed' ? held : done
        Gmail.Users.Messages.modify({ addLabelIds: [label.id], removeLabelIds: [input.id] }, 'me', id)
      }
    }
  } finally {
    lock.releaseLock()
  }
}

function getMilhasLabel(labels, name) {
  return labels.find((label) => label.name === name) || Gmail.Users.Labels.create({ name }, 'me')
}

function readMilhasText(payload) {
  const parts = []
  const queue = [payload]
  let inspected = 0
  while (queue.length && inspected++ < 30 && parts.length < 4) {
    const part = queue.shift()
    if (!part || part.filename || part.mimeType === 'message/rfc822') continue
    if (part.mimeType === 'text/plain' && part.body?.data && (part.body.size || 0) <= 48_000) {
      const bytes = Utilities.base64DecodeWebSafe(part.body.data)
      parts.push(Utilities.newBlob(bytes).getDataAsString('UTF-8'))
    }
    if (part.parts) queue.push(...part.parts)
  }
  return parts
}

function sanitizeMilhasText(text, limit) {
  return text
    .replace(/https?:\/\/[^\s<>"']+/gi, '')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '')
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '')
    .replace(/\b(?:\d[ -]?){10,}\b/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, limit)
}

function selectMilhasEvidence(raw) {
  const text = raw.replace(/\s+/g, ' ')
  const fragments = [
    /(?:a partir de )?R\$\s*\d[\d.,]*(?: por pessoa| total| por trecho)?/gi,
    /(?:válid[ao] até|validad[e]\s*:|termina em|expira em|encerra em)\s*\d{2}\/\d{2}\/\d{4}(?:\s+às\s+\d{2}[h:]\d{2})?/gi,
    /\b(?:rota\s*:?\s*|de\s+)[A-Z]{3}\s*(?:→|–|->|\spara\s|\sa\s)\s*[A-Z]{3}\b/g,
    /(?:até )?\d{1,3}%\s+de bônus/gi,
    /\b(?:cadastro|inscrição) obrigatóri[ao]\b/gi,
  ]
  return sanitizeMilhasText(fragments.flatMap((pattern) => Array.from(text.matchAll(pattern), (match) => match[0]).slice(0, 2)).join(' • '), 320)
}

function selectMilhasLink(raw, policy) {
  // The configured prefix must be reviewed for public campaign paths, with no personal identifiers.
  for (const [candidate] of raw.matchAll(/\bhttps:\/\/[^\s<>"']+/g)) {
    const match = candidate.match(/^https:\/\/([a-z0-9.-]+)(\/[^?#]*)?(?:[?#].*)?$/i)
    if (!match) continue
    const host = match[1].toLowerCase()
    const path = (match[2] || '/').replace(/[.,)\]]+$/, '')
    if (!Array.isArray(policy.hosts) || !policy.hosts.includes(host) ||
        !Array.isArray(policy.pathPrefixes) || !policy.pathPrefixes.some((prefix) => path.startsWith(prefix)) ||
        /[%\\]/.test(path) || path.split('/').some((part) => /^[\w-]{32,}$/i.test(part) && /\d/.test(part))) continue
    return ('https://' + host + path).slice(0, 600)
  }
  return undefined
}

function sendMilhasBatch(config, items) {
  const time = String(Date.now())
  const body = JSON.stringify({ items })
  const signed = config.INGEST_CHANNEL + '.' + time + '.' + body
  const signature = Utilities.computeHmacSha256Signature(signed, config.INGEST_SECRET, Utilities.Charset.UTF_8)
    .map((byte) => (byte & 255).toString(16).padStart(2, '0')).join('')
  const response = UrlFetchApp.fetch(config.INGEST_URL, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-milhas-channel': config.INGEST_CHANNEL, 'x-milhas-time': time, 'x-milhas-signature': signature },
    payload: body,
    muteHttpExceptions: true,
    followRedirects: false,
  })
  if (response.getResponseCode() !== 200) {
    throw new Error('Falha de ingestão. HTTP ' + response.getResponseCode() + '. Marcadores preservados para nova tentativa.')
  }
  const result = JSON.parse(response.getContentText())
  return Array.isArray(result.items) ? result.items : []
}
