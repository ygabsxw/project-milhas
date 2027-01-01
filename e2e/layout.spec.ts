import { test, expect } from '@playwright/test'
for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [768, 1024],
]) {
  test('Navegação em ' + width, async ({ page }, info) => {
    page.on('pageerror', (error) => console.log(error.message))
    await page.setViewportSize({ width, height })
    for (const route of ['/', '/buscar', '/promocoes']) {
      await page.goto(route)
      await expect(page.getByText('Demonstração')).toBeVisible({ timeout: 5000 })
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: info.outputPath((route.slice(1) || 'home') + '.jpg'), quality: 80 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
  })
}
