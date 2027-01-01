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
