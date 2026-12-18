import { expect, test } from '@playwright/test'
import { serveSite } from './fixtures'

let site: Awaited<ReturnType<typeof serveSite>>
test.beforeAll(async () => {
  site = await serveSite()
})
test.afterAll(() => site.close())

test('the landing page explains CodeBroil and how to install it', async ({ page }) => {
  await page.goto(site.url)
  await expect(page.locator('.hero').getByRole('heading', { name: 'CodeBroil' })).toBeVisible()
  await expect(page.getByText('Your code never leaves your machine')).toBeVisible()
  for (const agent of ['Claude Code', 'Codex', 'Cursor', 'VS Code (Copilot)']) {
    await expect(page.getByRole('heading', { name: agent, exact: true })).toBeVisible()
  }
  await expect(page.getByText('claude mcp add codebroil -- npx -y codebroil')).toBeVisible()
  for (const audience of [
    'Non-developer',
    'Junior dev',
    'Mid-level dev',
    'Senior dev',
    'Recruiter',
  ]) {
    await expect(page.locator('.audiences')).toContainText(audience)
  }
  await expect(page.getByRole('heading', { name: 'How an Interview works' })).toBeVisible()
  await expect(page.getByText(/Recap/).first()).toBeVisible()
})

test('the Demo replay plays the Interview through the real screens', async ({ page }) => {
  await page.goto(site.url)
  const replay = page.getByRole('region', { name: 'Demo replay' })
  await expect(replay).toContainText('Sample Interview')
  await replay.getByRole('button', { name: 'Pause' }).click()
  await replay.getByRole('button', { name: 'Restart' }).click()
  await expect(replay).toContainText('0 / 15')

  const step = replay.getByRole('button', { name: 'Step' })
  // setup → start screen with the Topics
  await step.click()
  await expect(replay.getByRole('heading', { name: 'Interview' })).toBeVisible()
  // started, question, hint request, hint, answer, feedback
  for (let i = 0; i < 6; i++) await step.click()
  await expect(replay).toContainText('Question 1 / 3')
  await expect(replay).toContainText('Look at what happens to this.wake')
  await expect(replay.getByText('Verdict: Good')).toBeVisible()
  // In a replay the Strong answer opens by itself
  await expect(replay).toContainText('A wait never blocks longer than about 45s')
  // The controls of the live tool are shown but do nothing
  await expect(replay.getByRole('button', { name: 'End early' })).toBeDisabled()

  for (let i = 0; i < 8; i++) await step.click()
  await expect(replay).toContainText('15 / 15')
  await expect(replay.getByRole('heading', { name: 'Report', exact: true })).toBeVisible()
  await expect(replay.locator('.map [data-color="green"]')).toContainText('Waiting for the user')
  await expect(replay.locator('.map [data-color="skipped"]')).toContainText(
    'Where records are kept',
  )
  await expect(replay.locator('.study')).toContainText('Trace normalizeRemote')
  await expect(replay.getByRole('button', { name: 'Play again' })).toBeVisible()
})

test('the replay autoplays and types the Answer', async ({ page }) => {
  await page.clock.install()
  await page.goto(site.url)
  const replay = page.getByRole('region', { name: 'Demo replay' })
  await page.clock.runFor(12_000)
  await expect(replay).not.toContainText('0 / 15')
  await expect(replay.getByRole('button', { name: 'Pause' })).toBeVisible()
})
