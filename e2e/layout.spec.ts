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
      if (route === '/') {
        const nav = page.getByRole('navigation', { name: 'Navegação principal' })
        await expect(nav.getByRole('link', { name: 'Buscar', exact: true })).toHaveCount(0)
        await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toBeVisible()
      }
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

for (const [width, height, insets] of [
  [320, 640, [48, 0, 21, 0]],
  [390, 844, [59, 16, 34, 12]],
  [844, 390, [0, 59, 21, 59]],
] as const) {
  test(`Barras e campos da PWA em ${width} × ${height}`, async ({ page }, info) => {
    const [top, right, bottom, left] = insets
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await page.addStyleTag({
      content: `:root {
        --safe-top: ${top}px;
        --safe-right: ${right}px;
        --safe-bottom: ${bottom}px;
        --safe-left: ${left}px;
        --status-bar-gap: ${width < height ? 12 : 0}px;
      }
      ${width === 390 ? 'nav a { font-size: 13px; }' : ''}`,
    })
    await page.evaluate(() => document.fonts.ready)

    const header = page.getByRole('banner')
    await expect(header).toHaveCSS('position', 'sticky')
    await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    expect((await header.boundingBox())!.width).toBe(width)
    const profile = (await header.getByRole('link', { name: 'Configurações' }).boundingBox())!
    expect(profile.y).toBeGreaterThanOrEqual(top + (width < height ? 12 : 0))
    expect(profile.x + profile.width).toBeLessThan(width - right)

    const nav = page.getByRole('navigation', { name: 'Navegação principal' })
    await expect(nav.getByRole('link')).toHaveCount(5)
    await expect(nav.getByRole('link', { name: 'Buscar', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toBeVisible()
    const promotions = nav.getByRole('link', { name: 'Promoções' })
    expect(
      await promotions.evaluate((element) => {
        const range = document.createRange()
        range.selectNodeContents(element.querySelector('span')!)
        return range.getClientRects().length
      }),
    ).toBe(1)
    for (const link of await nav.getByRole('link').all()) {
      const bounds = (await link.boundingBox())!
      expect(bounds.width).toBeGreaterThanOrEqual(44)
      expect(bounds.height).toBeGreaterThanOrEqual(44)
      expect(bounds.x).toBeGreaterThanOrEqual(left + 8)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width - right - 8)
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(height - bottom)
      const labelFits = await link.evaluate((element) => {
        const range = document.createRange()
        range.selectNodeContents(element.querySelector('span')!)
        const bounds = element.getBoundingClientRect()
        return [...range.getClientRects()].every(
          ({ top, right, bottom, left }) =>
            top >= bounds.top && right <= bounds.right && bottom <= bounds.bottom && left >= bounds.left,
        )
      })
      expect(labelFits, await link.innerText()).toBe(true)
    }

    const origin = page.getByRole('button', { name: /^Origem/ })
    const destination = page.getByRole('button', { name: /^Destino/ })
    const swap = page.getByRole('button', { name: 'Inverter rota' })
    const originBox = (await origin.boundingBox())!
    const destinationBox = (await destination.boundingBox())!
    const swapBox = (await swap.boundingBox())!
    expect(swapBox.width).toBeGreaterThanOrEqual(44)
    expect(originBox.x + originBox.width).toBeLessThan(swapBox.x)
    expect(swapBox.x + swapBox.width).toBeLessThan(destinationBox.x)

    if (width < height) await page.screenshot({ path: info.outputPath('pwa-inicio.png') })
    await swap.click()
    await expect(origin).toContainText('GIG')
    await expect(destination).toContainText('GRU')
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect.poll(async () => (await header.boundingBox())!.y).toBe(0)
    await nav.getByRole('link', { name: 'Meu espaço' }).click()
    await expect(page).toHaveURL(/\/familia$/)
  })
}
