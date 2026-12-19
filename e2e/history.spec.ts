import { expect, test } from '@playwright/test'
import { homeWith, openHistory, sampleInterview, sampleLearn } from './fixtures'

test('the history shows points and answers, and gives a prompt for the next run', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const { home, cleanup } = homeWith([sampleInterview(), sampleLearn()])
  const { url, proc } = await openHistory(home)
  try {
    await page.goto(url)
    const row = page.getByRole('button', { name: /Interview/ })
    await expect(row).toContainText('Senior dev · src')
    await expect(row).toContainText('0.5 / 3 pts')
    await row.click()
    await expect(page.getByRole('heading', { name: 'Not yet' })).toBeVisible()
    await expect(page.getByText('✓ 1 right (+1)')).toBeVisible()
    await expect(page.getByText('✕ 1 wrong (−0.5)')).toBeVisible()
    await page.getByText('1. Question number 1?').click()
    await expect(page.getByText('50 is not greater than 50.').first()).toBeVisible()
    await page.getByRole('button', { name: 'Learn what I missed' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'start_session' })).toContainText(
      'Copied',
    )
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      'mode "learn" and from "sample-interview"',
    )

    await page.getByRole('button', { name: '← All' }).click()
    await page.getByRole('button', { name: /Learn/ }).click()
    await expect(page.getByText('Explanation 1.')).toBeVisible()
    await page.getByRole('button', { name: 'Yes, quiz me' }).click()
    await expect(page.getByText('mode "interview" and from "sample-learn"')).toBeVisible()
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
    await expect(page.getByText('Nothing yet')).toBeVisible()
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
