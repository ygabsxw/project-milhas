import { test, expect } from '@playwright/test'
for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [320, 640],
  [844, 390],
  [768, 1024],
]) {
  test('Navegação em ' + width, async ({ page }, info) => {
    page.on('pageerror', (error) => console.log(error.message))
    await page.setViewportSize({ width, height })
    for (const route of [
      '/',
      '/buscar',
      '/voos',
      '/promocoes',
      '/familia',
      '/familia/carteira',
      '/familia/alertas',
      '/familia/perfil',
      '/viagem/trip',
      '/milhas',
      '/oferta/demo-5',
      '/oferta/demo-3',
      '/nova',
      '/configuracoes',
      '/configuracoes/fontes',
      '/avisos',
    ]) {
      await page.goto(route)
      await expect(page.getByText('Demonstração', { exact: true })).toBeVisible({ timeout: 5000 })
      if (route === '/familia/perfil') {
        await expect(page.getByRole('heading', { name: 'Meu espaço', exact: true })).toBeVisible()
        await expect(page.getByRole('heading', { name: 'Meu perfil', exact: true })).toBeVisible()
      }
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({
        path: info.outputPath((route.slice(1).replaceAll('/', '-') || 'home') + '.jpg'),
        quality: 80,
      })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
  })
}

test('Navegação e seletor de aeroportos respeitam as áreas seguras e o teclado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: 'Navegação principal' })).toBeVisible()
  await page.addStyleTag({
    content: `:root {
      --safe-top: 59px;
      --safe-bottom: 34px;
      --safe-left: 12px;
      --safe-right: 16px;
      --visible-height: 480px !important;
    }`,
  })
  const nav = page.getByRole('navigation', { name: 'Navegação principal' })
  const navBox = (await nav.boundingBox())!
  const flightsLink = (await nav.getByRole('link', { name: 'Meus voos' }).boundingBox())!
  expect(navBox.y + navBox.height).toBeLessThanOrEqual(844)
  expect(flightsLink.y + flightsLink.height).toBeLessThanOrEqual(844 - 34)
  expect(flightsLink.width).toBeGreaterThanOrEqual(44)
  expect((await page.getByRole('link', { name: 'avoa', exact: true }).boundingBox())!.y).toBeGreaterThan(
    59,
  )

  await page.getByRole('button', { name: /^Origem/ }).click()
  const dialog = page.getByRole('dialog')
  const bounds = (await dialog.boundingBox())!
  expect(bounds.y).toBeGreaterThan(59)
  expect(bounds.y + bounds.height).toBeLessThan(480 - 34)
  expect(bounds.x).toBeGreaterThan(12)
  expect(bounds.x + bounds.width).toBeLessThan(390 - 16)
  const airportInput = dialog.getByLabel('Cidade ou aeroporto')
  await airportInput.fill('Viracopos')
  await dialog.getByRole('button', { name: /Viracopos.*VCP/ }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Origem Viracopos/ })).toBeVisible()
})
