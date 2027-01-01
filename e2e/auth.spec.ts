import { test, expect, type Page, type Request } from '@playwright/test'
import type { RecordRow } from '../src/domain/model'
import type { FlightSearchRequest } from '../supabase/functions/search/contracts'
import { normalizeSerpApi } from '../supabase/functions/search/serpapi'

const id = 'e1ec7419-ff1e-4dd2-93e9-92545f7c1180'
const email = 'conta@example.com'

test('Login oferece cadastro verificado e recuperação sem código de convite', async ({ page }) => {
  const calls: string[] = []
  await page.route('https://*.neon.tech/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    calls.push(path)
    await route.fulfill({
      json: path.endsWith('/get-session') ? null : { status: true },
      headers: {
        'Access-Control-Allow-Origin': 'http://127.0.0.1:4173',
        'Access-Control-Allow-Credentials': 'true',
      },
    })
  })
  await page.goto('/familia')
  await expect(page.getByRole('heading', { name: 'Entrar na Avoa' })).toBeVisible()
  await expect(page.getByText('Código do convite')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible()
  await expect(page.getByLabel('Senha', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Pessoa teste')
  await page.getByLabel('E-mail', { exact: true }).fill('pessoa@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-local')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByRole('heading', { name: 'Confirmar e-mail' })).toBeVisible()
  await page.getByLabel('Código', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'Confirmar e-mail' }).click()
  await expect(page.getByText('E-mail confirmado. Entre com sua senha.')).toBeVisible()
  await page.getByRole('button', { name: 'Esqueci a senha' }).click()
  await page.getByRole('button', { name: 'Enviar código' }).click()
  await expect(page.getByRole('heading', { name: 'Salvar nova senha' })).toBeVisible()
  await page.getByLabel('Código', { exact: true }).fill('654321')
  await page.getByLabel('Nova senha', { exact: true }).fill('nova-senha-ficticia')
  await page.getByRole('button', { name: 'Salvar nova senha' }).click()
  await expect(page.getByText('Senha atualizada. Entre com a nova senha.')).toBeVisible()
  expect(calls).toEqual(
    expect.arrayContaining([
      '/neondb/auth/sign-up/email',
      '/neondb/auth/email-otp/verify-email',
      '/neondb/auth/email-otp/request-password-reset',
      '/neondb/auth/email-otp/reset-password',
    ]),
  )
})

async function mockAccount(
  page: Page,
  handle: (path: string, request: Request) => unknown,
  records: RecordRow[] = [],
) {
  const token = [
    Buffer.from('{"alg":"none"}').toString('base64url'),
    Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 600 })).toString(
      'base64url',
    ),
    'fixture',
  ].join('.')
  await page.route('https://*.neon.tech/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const headers = {
      'Access-Control-Allow-Origin': 'http://127.0.0.1:4173',
      'Access-Control-Allow-Credentials': 'true',
    }
    if (path.endsWith('/get-session'))
      return route.fulfill({
        headers,
        json: {
          session: { id, token, userId: id, expiresAt: new Date(Date.now() + 600_000).toISOString() },
          user: {
            id,
            email,
            name: 'Pessoa teste',
            emailVerified: true,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        },
      })
    if (path.endsWith('/family_members'))
      return route.fulfill({
        headers,
        json: [{ user_id: id, family_id: id, role: 'admin', display_name: 'Pessoa teste' }],
      })
    if (path.endsWith('/offer_versions')) return route.fulfill({ headers, json: [] })
    if (path.endsWith('/records'))
      return route.fulfill({ headers, json: request.method() === 'POST' ? { id } : records })
    return route.fulfill({ headers, json: (await handle(path, request)) ?? { status: true } })
  })
}

test('A abertura cobre a sessão e os dados até o Início ficar pronto', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockAccount(page, () => undefined)
  let allowAccess!: () => void
  let allowRecords!: () => void
  const access = new Promise<void>((resolve) => {
    allowAccess = resolve
  })
  const records = new Promise<void>((resolve) => {
    allowRecords = resolve
  })
  await page.route('https://*.neon.tech/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/family_members')) await access
    if (path.endsWith('/records')) await records
    await route.fallback()
  })
  const splash = page.getByRole('status', { name: 'Carregando a Avoa' })
  const requestingAccess = page.waitForRequest(/\/family_members\?/)
  await page.goto('/')
  await requestingAccess
  await expect(splash).toBeVisible()
  await expect(page.getByText('Entrar na Avoa')).toHaveCount(0)
  const requestingRecords = page.waitForRequest(/\/records\?/)
  allowAccess()
  await requestingRecords
  await expect(splash).toBeVisible()
  await expect(page.getByText('Entrar na Avoa')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(splash.locator('.launch-plane')).toHaveCSS('animation-name', 'none')
  allowRecords()
  await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toBeVisible()
  await expect(splash).toBeHidden()
})

test('Perfil troca senha com verificação e permite usar código por e-mail', async ({ page }) => {
  const payloads: unknown[] = []
  let resetRequested = false
  await mockAccount(page, (path, request) => {
    if (path.endsWith('/change-password')) payloads.push(request.postDataJSON())
    if (path.endsWith('/email-otp/request-password-reset')) {
      expect(request.postDataJSON()).toEqual({ email })
      resetRequested = true
    }
  })

  await page.goto('/familia/perfil')
  await expect(page.getByRole('heading', { name: 'Conta e segurança' })).toBeVisible()
  await expect(page.getByText(email)).toBeVisible()
  await page.getByRole('button', { name: 'Trocar senha' }).click()
  await page.getByLabel('Senha atual', { exact: true }).fill('atual-ficticia')
  await page.getByLabel('Nova senha', { exact: true }).fill('nova-ficticia')
  await page.getByLabel('Confirmar nova senha').fill('outra-ficticia')
  await page.getByRole('button', { name: 'Salvar nova senha' }).click()
  await expect(page.getByRole('alert')).toHaveText('As senhas não coincidem.')
  expect(payloads).toHaveLength(0)
  await page.getByLabel('Confirmar nova senha').fill('nova-ficticia')
  await page.getByRole('button', { name: 'Salvar nova senha' }).click()
  await expect(page.getByText('Senha atualizada. As outras sessões foram encerradas.')).toBeVisible()
  expect(payloads).toEqual([
    { currentPassword: 'atual-ficticia', newPassword: 'nova-ficticia', revokeOtherSessions: true },
  ])
  await page.getByRole('button', { name: 'Definir senha por e-mail' }).click()
  await expect(page.getByLabel('Código recebido por e-mail')).toBeVisible()
  expect(resetRequested).toBe(true)

  await page.goto('/buscar?origins=GRU&destinations=GIG&depart=2030-02-15&adults=1&cabin=economy')
  const online = page.getByRole('region', { name: 'Busca integrada de passagens' })
  await expect(online.getByRole('button', { name: 'Consultar voos' })).toBeVisible()
  await expect(online).toBeInViewport()
})

test('Busca pela região de Miami em um clique e mostra aeroportos e companhias', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const searches: FlightSearchRequest[] = []
  await mockAccount(page, (path, request) => {
    if (!path.endsWith('/search')) return
    const query = request.postDataJSON() as FlightSearchRequest
    searches.push(query)
    return normalizeSerpApi(
      {
        search_metadata: { status: 'Success' },
        search_parameters: { currency: 'BRL' },
        best_flights: [
          {
            flights: [
              {
                departure_airport: { id: 'VCP', time: `${query.depart} 09:00` },
                arrival_airport: { id: 'FLL', time: `${query.depart} 16:45` },
                airline: 'Azul',
                flight_number: 'AD 0001',
                duration: 525,
              },
            ],
            price: 2_950,
            total_duration: 525,
          },
        ],
      },
      query,
      { today: query.depart, startedAt: Date.now() },
    )
  })

  await page.goto('/')
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: /Origem/ }).click()
  await dialog.getByLabel('Cidade ou aeroporto').fill('Viracopos')
  await dialog.getByRole('button', { name: /Viracopos.*VCP/ }).click()
  await expect(page.getByRole('button', { name: /Origem Viracopos VCP/ })).toBeVisible()
  await page.getByRole('button', { name: /Origem/ }).click()
  await dialog.getByLabel('Cidade ou aeroporto').fill('SP')
  await dialog.getByRole('button', { name: /São Paulo e região/ }).click()
  await page.getByRole('button', { name: /Destino Qualquer lugar/ }).click()
  await dialog.getByLabel('Cidade ou aeroporto').fill('Miami')
  await expect(dialog.getByRole('button', { name: /Fort Lauderdale.*FLL/ })).toBeVisible()
  await dialog.getByRole('button', { name: /Miami e região/ }).click()
  await page.getByLabel('Tipo de viagem').selectOption('one')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()

  await expect(page.getByRole('heading', { name: 'Azul' })).toBeVisible()
  await expect(page.getByText('Campinas (VCP) → Fort Lauderdale (FLL)')).toBeVisible()
  await expect(page.getByText('Ida · VCP 09:00 → FLL 16:45')).toBeVisible()
  await page.getByText('Trechos e condições', { exact: true }).click()
  await expect(page.getByText('Azul · AD 0001', { exact: true })).toBeVisible()
  expect(searches).toHaveLength(1)
  expect(searches[0]).toMatchObject({ origins: ['GRU', 'CGH', 'VCP'], destinations: ['MIA', 'FLL'] })
  expect(searches[0].maxStops).toBeUndefined()
  await page.screenshot({ path: info.outputPath('voos-miami.png'), fullPage: true })

  await page.reload()
  await expect(page.getByRole('button', { name: 'Consultar voos' })).toBeEnabled()
  expect(searches).toHaveLength(1)
})

test('Mural mostra anúncios recentes na primeira aba e oferece links dos programas', async ({
  page,
}) => {
  const recent = new Date().toISOString()
  const old = new Date(Date.now() - 8 * 86_400_000).toISOString()
  const editorial = (recordId: string, title: string, observedAt: string): RecordRow => ({
    id: recordId,
    owner_id: id,
    updated_at: observedAt,
    trip_id: null,
    kind: 'offer',
    data: {
      title,
      observedAt,
      category: 'transfer',
      source: 'Fonte teste',
      kind: 'editorial',
      freshness: 'announced',
      review: true,
    },
  })
  await mockAccount(page, () => undefined, [
    editorial('1', 'Transferência bonificada de teste', recent),
    editorial('2', 'Anúncio antigo de teste', old),
  ])
  await page.goto('/promocoes')
  await expect(page.getByRole('heading', { name: 'Transferência bonificada de teste' })).toBeVisible()
  await page.getByRole('button', { name: 'Anúncios', exact: true }).click()
  await expect(page.getByText(/Você não precisa aprovar nada/)).toBeVisible()
  await page.getByRole('button', { name: 'Todas', exact: true }).click()
  await expect(page.getByText('Anúncio antigo de teste')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Registrar manualmente' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Milhas', exact: true }).click()
  await page.getByText('Consultar nos programas de pontos e milhas', { exact: true }).click()
  await expect(page.getByRole('link', { name: 'Livelo', exact: true })).toHaveAttribute(
    'href',
    'https://www.livelo.com.br/ofertas',
  )
  await expect(page.getByRole('link', { name: 'Esfera', exact: true })).toBeVisible()
})

test('Resgate editorial tem link direto mesmo sem prazo e sem simulador de compra', async ({
  page,
}, info) => {
  const url = 'https://exemplo.org/trecho-em-milhas/'
  const now = new Date().toISOString()
  await mockAccount(page, () => undefined, [
    {
      id: '1',
      owner_id: id,
      updated_at: now,
      trip_id: null,
      kind: 'offer',
      data: {
        title: 'Trecho para Orlando a partir de 35 mil milhas',
        category: 'redemption',
        program: 'LATAM Pass',
        kind: 'editorial',
        review: true,
        freshness: 'announced',
        source: 'Fonte teste',
        origin: 'GRU',
        destination: 'MCO',
        points: 35480,
        unit: 'from',
        feesIncluded: false,
        observedAt: now,
        url,
      },
    },
  ])
  await page.goto('/promocoes')
  const article = page.getByRole('link', { name: 'Abrir publicação' })
  await expect(article).toHaveAttribute('href', url)
  await page.getByRole('heading', { name: /Trecho para Orlando/ }).click()
  await expect(page.getByText('A partir de 35.480 milhas + taxas')).toBeVisible()
  await expect(article).toHaveAttribute('href', url)
  await expect(page.getByRole('link', { name: 'Consultar LATAM Pass' })).toBeVisible()
  await expect(page.getByText(/Simular custo do milheiro|Revisar e corrigir/)).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('detalhe-desktop.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: info.outputPath('detalhe-iphone.png') })
  await page.getByRole('link', { name: 'Pesquisar passagens' }).click()
  await expect(page.getByRole('heading', { name: 'Anúncios recentes para a rota' })).toBeVisible()
  await expect(page.getByText('A partir de 35.480 milhas + taxas')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Consultar voos' })).toBeEnabled()
})
