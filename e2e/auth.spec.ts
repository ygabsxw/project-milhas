import { test, expect } from '@playwright/test'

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

test('Perfil troca senha com verificação e permite usar código por e-mail', async ({ page }) => {
  const id = 'e1ec7419-ff1e-4dd2-93e9-92545f7c1180'
  const email = 'conta@example.com'
  const token = [
    Buffer.from('{"alg":"none"}').toString('base64url'),
    Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 600 })).toString(
      'base64url',
    ),
    'fixture',
  ].join('.')
  const payloads: unknown[] = []
  let resetRequested = false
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
    if (path.endsWith('/records')) return route.fulfill({ headers, json: [] })
    if (path.endsWith('/change-password')) payloads.push(request.postDataJSON())
    if (path.endsWith('/email-otp/request-password-reset')) {
      expect(request.postDataJSON()).toEqual({ email })
      resetRequested = true
    }
    return route.fulfill({ headers, json: { status: true } })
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
