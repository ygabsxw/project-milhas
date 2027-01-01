import { test, expect } from '@playwright/test'
test('A instalação privada fica fechada sem credenciais e preserva apenas o shell offline', async ({
  page,
  context,
}) => {
  const failures: string[] = []
  page.on('requestfailed', (req) => failures.push(req.url()))
  page.on('pageerror', (error) => console.log(error.message))
  await page.goto('/familia')
  await expect(page.getByText(/conexão com a área privada/)).toBeVisible()
  await expect(page.getByText('Demonstração')).toHaveCount(0)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.reload()
  const names = await page.evaluate(async () => {
    const files = await Promise.all(
      (await caches.keys()).map(async (k) =>
        (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname),
      ),
    )
    return files.flat()
  })
  expect(names).toContain('/manifest.webmanifest')
  expect(
    names.every((p) =>
      /^\/(assets\/[^/]+|hero\.webp|icon\.svg|manifest.webmanifest|192.png|512.png)?$/.test(p),
    ),
  ).toBe(true)
  expect(names).toContain('/hero.webp')
  await context.setOffline(true)
  await page.goto('/promocoes')
  await expect(page.getByText(/conexão com a área privada/)).toBeVisible()
  await expect(page.getByText('Rio de Janeiro')).toHaveCount(0)
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const hero = new Image()
        hero.onload = () => resolve(true)
        hero.onerror = reject
        hero.src = '/hero.webp'
      }),
  )
  expect(failures).toEqual([])
})
