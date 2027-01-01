import { test, expect } from '@playwright/test'
for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [768, 1024],
]) {
  test('Navegação em ' + width, async ({ page }, info) => {
    page.on('pageerror', (error) => console.log(error.message))
    await page.setViewportSize({ width, height })
    for (const route of [
      '/',
      '/buscar',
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
