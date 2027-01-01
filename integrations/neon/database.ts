import type { AdminDb } from '../../supabase/functions/_shared/monitor-db.ts'

type Row = Record<string, unknown>
type RunSql = (statement: string, values: unknown[]) => Promise<Row[]>

const tables = new Set([
  'family_members',
  'records',
  'monitor_source_state',
  'monitor_match_queue',
  'monitor_telegram_links',
  'monitor_telegram_outbox',
])
const upsertKeys = {
  monitor_source_state: ['owner_id', 'source_key'],
  monitor_telegram_links: ['owner_id'],
}
const scalarRpcs = new Set([
  'flight_search_budget',
  'claim_flight_search',
  'finish_flight_search',
  'monitor_import',
  'monitor_publish_match',
  'monitor_bind_telegram',
  'monitor_confirm_telegram',
  'monitor_housekeeping',
  'monitor_due_reminders',
])
const rowRpcs = new Set([
  'monitor_claim_matches',
  'monitor_claim_telegram',
  'monitor_claim_feed',
  'public_feed_recipients',
])

function identifier(value: string) {
  if (!/^[a-z][a-z0-9_]*$/.test(value)) throw new Error('unsupported_identifier')
  return '"' + value + '"'
}

function column(field: string) {
  const [name, jsonKey] = field.split('->>')
  if (!jsonKey) return identifier(field)
  if (name !== 'data' || !['review', 'offerId', 'createdAt'].includes(jsonKey))
    throw new Error('unsupported_field')
  return `data->>'${jsonKey}'`
}

function query(run: RunSql, table: string) {
  if (!tables.has(table)) throw new Error('unsupported_table')
  const target = 'public.' + identifier(table)
  const values: unknown[] = []
  const bind = (value: unknown) => '$' + values.push(value)
  let operation = 'select'
  let fields = '*'
  let returning = false
  let changes: Row = {}
  let sorting = ''
  let maximum: number | undefined
  let count = false
  let head = false
  const predicates: string[] = []

  async function execute(one = false) {
    try {
      const where = predicates.length ? ' where ' + predicates.join(' and ') : ''
      const limit = maximum ?? (one ? 2 : undefined)
      const rowLimit = limit == null ? '' : ' limit ' + limit
      let statement: string
      if (operation === 'select') {
        const projection = head
          ? 'count(*) as count'
          : fields + (count ? ', count(*) over() as total_count' : '')
        statement = 'select ' + projection + ' from ' + target + where + (head ? '' : sorting + rowLimit)
      } else if (operation === 'delete') {
        statement = 'delete from ' + target + where
      } else if (operation === 'update') {
        const assignments = Object.entries(changes).map(
          ([key, value]) => identifier(key) + ' = ' + bind(value),
        )
        statement = 'update ' + target + ' set ' + assignments.join(', ') + where
      } else {
        const keys = upsertKeys[table as keyof typeof upsertKeys]
        const fieldsIn = Object.keys(changes)
        if (!keys || keys.some((key) => !fieldsIn.includes(key))) throw new Error('unsupported_upsert')
        const update = fieldsIn
          .filter((key) => !keys.includes(key))
          .map((key) => identifier(key) + ' = excluded.' + identifier(key))
        statement =
          'insert into ' +
          target +
          ' (' +
          fieldsIn.map(identifier).join(', ') +
          ') values (' +
          Object.values(changes).map(bind).join(', ') +
          ') on conflict (' +
          keys.map(identifier).join(', ') +
          ') do update set ' +
          update.join(', ')
      }
      if (operation !== 'select' && returning) statement += ' returning ' + fields
      const rows = await run(statement, values)
      if (head) return { data: null, count: Number(rows[0]?.count ?? 0), error: null }
      const total = count ? Number(rows[0]?.total_count ?? 0) : null
      if (count) for (const row of rows) delete row.total_count
      if (one && rows.length > 1) throw new Error('unexpected_row_count')
      const data = one ? (rows[0] ?? null) : operation === 'select' || returning ? rows : null
      return { data, count: total, error: null }
    } catch (error) {
      return { data: null, error, count: null }
    }
  }

  const builder = {
    select(selected = '*', options?: { head?: boolean; count?: 'exact' }) {
      fields = selected === '*' ? selected : selected.split(',').map(column).join(', ')
      head = options?.head === true
      count = options?.count === 'exact'
      returning = true
      return builder
    },
    eq(field: string, value: unknown) {
      predicates.push(column(field) + ' = ' + bind(value))
      return builder
    },
    in(field: string, input: unknown[]) {
      predicates.push(
        input.length ? column(field) + ' in (' + input.map(bind).join(', ') + ')' : 'false',
      )
      return builder
    },
    filter(field: string, operator: string, value: unknown) {
      if (operator !== 'eq') throw new Error('unsupported_filter')
      return builder.eq(field, value)
    },
    order(field: string, options?: { ascending?: boolean }) {
      sorting = ' order by ' + column(field) + (options?.ascending === false ? ' desc' : ' asc')
      return builder
    },
    limit(value: number) {
      if (!Number.isSafeInteger(value) || value <= 0) throw new Error('invalid_limit')
      maximum = value
      return builder
    },
    update(input: Row) {
      operation = 'update'
      changes = input
      return builder
    },
    upsert(input: Row) {
      operation = 'upsert'
      changes = input
      return builder
    },
    delete() {
      operation = 'delete'
      return builder
    },
    maybeSingle() {
      return execute(true)
    },
    returns() {
      return builder
    },
    then(resolve: (result: Awaited<ReturnType<typeof execute>>) => unknown) {
      return execute().then(resolve)
    },
  }
  return builder
}

export function neonDatabase(run: RunSql) {
  // Adaptador para o subconjunto interno de operações compartilhado com as Edge Functions.
  // Nenhuma tabela, coluna ou função é recebida do cliente HTTP.
  const service = {
    from: (table: string) => query(run, table),
    async rpc(name: string, args: Row = {}) {
      try {
        if (!scalarRpcs.has(name) && !rowRpcs.has(name)) throw new Error('unsupported_procedure')
        const parameters = Object.keys(args).map((key, index) => identifier(key) + ' => $' + (index + 1))
        const call = 'public.' + identifier(name) + '(' + parameters.join(', ') + ')'
        const scalar = scalarRpcs.has(name)
        const rows = await run(
          scalar ? 'select ' + call + ' as value' : 'select * from ' + call,
          Object.values(args),
        )
        return { data: scalar ? (rows[0]?.value ?? null) : rows, error: null }
      } catch (error) {
        return { data: null, error }
      }
    },
  }
  return service as unknown as AdminDb
}
