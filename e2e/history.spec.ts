import { expect, test } from '@playwright/test'
import { homeWith, openHistory, sampleRecap, sampleRecord } from './fixtures'

test('codebroil open lists past Interviews and shows a Report with Answers', async ({ page }) => {
  const { home, cleanup } = homeWith([sampleRecord()])
  const { url, proc } = await openHistory(home)
  try {
    await page.goto(url)
    await expect(page.getByRole('heading', { name: 'Your Interviews' })).toBeVisible()
    await expect(page.getByText('github.com/demo/app')).toBeVisible()
    const row = page.getByRole('button', { name: /Senior dev/ })
    await expect(row).toContainText('2 / 5 Questions')
    await expect(row).toContainText('Ended early')

    await row.click()
    await expect(page.getByRole('heading', { name: 'Report', exact: true })).toBeVisible()
    await expect(page.getByText('Ended early (2/5) · Senior dev')).toBeVisible()
    const map = page.locator('.map')
    await expect(map.locator('[data-color="red"]')).toContainText('Grading')
    await expect(map.locator('[data-color="skipped"]')).toContainText('Reports')
    await expect(map.locator('[data-color="grey"]')).toHaveCount(2)
    await expect(page.locator('.study')).toContainText('Re-read the boundary check.')

    // Answers and Feedback, Strong answer hidden until asked
    await expect(page.getByText('It passes.')).toBeVisible()
    await expect(page.getByText('Look at the comparison operator.')).toBeVisible()
    await expect(page.getByText('strictly greater than')).toHaveCount(0)
    await page.getByRole('button', { name: 'Show strong answer' }).first().click()
    await expect(page.getByText('strictly greater than')).toBeVisible()

    await page.getByRole('button', { name: '← All Interviews' }).click()
    await expect(page.getByRole('heading', { name: 'Your Interviews' })).toBeVisible()
  } finally {
    proc.kill()
    cleanup()
  }
})

test('the theme switcher changes the look and is remembered', async ({ page }) => {
  const { home, cleanup } = homeWith([])
  const { url, proc } = await openHistory(home)
  try {
    await page.goto(url)
    await expect(page.getByText('No Interviews yet')).toBeVisible()
    await page.getByRole('radio', { name: 'Dark' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.getByRole('radio', { name: 'Light' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  } finally {
    proc.kill()
    cleanup()
  }
})

test('a saved Recap is listed and opens Topic by Topic with Key terms', async ({ page }) => {
  const { home, cleanup } = homeWith([sampleRecord(), sampleRecap()])
  const { url, proc } = await openHistory(home)
  try {
    await page.goto(url)
    const row = page.getByRole('button', { name: /Junior dev/ })
    await expect(row).toContainText('Recap')
    await expect(row).toContainText('Completed')
    await row.click()
    await expect(page.getByRole('heading', { name: 'Recap', exact: true })).toBeVisible()
    await expect(page.getByText('Explained for: Junior dev')).toBeVisible()
    await expect(page.locator('.recap-part')).toHaveCount(4)
    const first = page.locator('.recap-part').first()
    await expect(first.getByRole('heading', { name: 'Grading' })).toBeVisible()
    await expect(first).toContainText('How Grading works, step by step.')
    await expect(first.locator('dt')).toHaveText('Grading term')
    await expect(first.locator('dd')).toHaveText('What Grading means in plain words.')
    await expect(first).toContainText('src/grading.ts')
  } finally {
    proc.kill()
    cleanup()
  }
})

test('next steps from the history copy a ready-made prompt, and a Report after a Recap says so', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const recap = sampleRecap()
  const after = {
    ...sampleRecord(),
    id: 'after-recap',
    from: { id: recap.id, kind: 'recap' as const, createdAt: recap.createdAt },
  }
  const setup = after.events[0]
  if (setup?.type === 'setup') setup.from = after.from
  const { home, cleanup } = homeWith([after, recap])
  const { url, proc } = await openHistory(home)
  try {
    await page.goto(url)
    await page.getByRole('button', { name: /Junior dev/ }).click()
    await page.getByRole('button', { name: 'Interview me on this' }).click()
    const prompt = page.getByRole('status')
    await expect(prompt).toContainText('Copied.')
    await expect(prompt).toContainText(`start_interview with from "${recap.id}"`)
    await expect(prompt).toContainText('Grading (src/grading.ts); Reports (src/reports.ts)')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('start_interview')

    await page.getByRole('button', { name: '← All Interviews' }).click()
    await page.getByRole('button', { name: /Senior dev/ }).click()
    await expect(page.getByText(/after studying \(Recap on /)).toBeVisible()
    await page.getByRole('button', { name: 'Study this Topic' }).first().click()
    await expect(page.getByRole('status')).toContainText(
      'Recap of just the "Grading" Topic, for a Senior dev. Call start_recap with from "after-recap"',
    )
  } finally {
    proc.kill()
    cleanup()
  }
})
