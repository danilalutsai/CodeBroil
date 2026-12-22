import { expect, test } from '@playwright/test'
import { serveSite } from './fixtures'

let site: Awaited<ReturnType<typeof serveSite>>
test.beforeAll(async () => {
  site = await serveSite()
})
test.afterAll(() => site.close())

test('the website says what it is for and shows how to install', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto(site.url)
  const words = (await page.locator('main').innerText()).split(/\s+/).length
  expect(words).toBeLessThan(260)
  await expect(page.getByText('claude mcp add codebroil -- npx -y codebroil')).toBeVisible()
  await expect(page.getByText('the app you built with AI')).toBeVisible()
  await expect(page.getByRole('link', { name: 'GitHub' })).toHaveAttribute('target', '_blank')
  await page.getByRole('button', { name: 'Codex' }).click()
  await expect(page.getByText('[mcp_servers.codebroil]')).toBeVisible()
  await page.getByRole('button', { name: 'Copy' }).click()
  await expect(page.getByText('Copied')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    '[mcp_servers.codebroil]\ncommand = "npx"\nargs = ["-y", "codebroil"]',
  )
})

test('the demo quiz can be played, with points and an explanation for every answer', async ({
  page,
}) => {
  await page.goto(site.url)
  await page.getByRole('button', { name: /^Architecture/ }).click()
  await page.getByRole('button', { name: /^Interview/ }).click()
  const demo = page.getByRole('region', { name: 'Demo' })
  await demo.getByRole('radio', { name: /the one run they both change/ }).click()
  await demo.getByRole('button', { name: 'Answer' }).click()
  await expect(demo.getByText('Right', { exact: true })).toBeVisible()
  await expect(demo.getByRole('meter')).toContainText('1 / 5 pts')
  // Next keeps the reader in the demo instead of jumping to the top of the website
  await demo.getByRole('button', { name: 'Next' }).click()
  await expect(demo.locator('.crumb')).toContainText('2 / 5')
  await expect(demo.locator('.crumb')).toBeInViewport()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300)
  await demo.getByRole('radio', { name: /Grading answers/ }).click()
  await demo.getByRole('button', { name: 'Answer' }).click()
  await expect(demo.getByText('Wrong', { exact: true })).toBeVisible()
  await expect(demo.getByRole('meter')).toContainText('0.5 / 5 pts')
  for (let i = 0; i < 3; i++) {
    await demo.getByRole('button', { name: 'Next' }).click()
    await demo.getByRole('button', { name: 'Skip' }).click()
  }
  await demo.getByRole('button', { name: 'See result' }).click()
  await demo.getByRole('button', { name: 'Learn what I missed' }).click()
  await expect(demo.getByRole('heading', { name: 'Learn' })).toBeVisible()
})

test('the scroll scale follows the reading', async ({ page }) => {
  await page.goto(site.url)
  await page.getByRole('button', { name: /^Architecture/ }).click()
  await page.getByRole('button', { name: /^Learn/ }).click()
  const rail = page.getByRole('navigation', { name: 'Reading progress' })
  await rail.getByRole('button', { name: /Step 3/ }).click()
  await expect(rail).toContainText('3/4')
  await expect(rail.locator('[aria-current="step"]')).toHaveAccessibleName(/Step 3/)
  await page.getByRole('button', { name: 'Yes, quiz me' }).click()
  await expect(page.getByRole('radiogroup', { name: 'Answers' })).toBeVisible()
  await page.getByRole('button', { name: 'Exit' }).click()
  await expect(page.getByRole('region', { name: 'Demo' })).toHaveCount(0)
})
