import { expect, test } from '@playwright/test';
import { serveSite } from './fixtures';

let site: Awaited<ReturnType<typeof serveSite>>;
test.beforeAll(async () => {
  site = await serveSite();
});
test.afterAll(() => site.close());

test('the website says what it is for and shows how to install', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(site.url);
  const words = (await page.locator('main').innerText()).split(/\s+/).length;
  expect(words).toBeLessThan(260);
  await expect(page.getByText('claude mcp add codebroil -- npx -y codebroil')).toBeVisible();
  await expect(page.getByText('the app you built with AI')).toBeVisible();
  await expect(page.getByRole('link', { name: 'GitHub' })).toHaveAttribute('target', '_blank');
  await page.getByRole('button', { name: 'Antigravity' }).click();
  await expect(page.getByText('~/.gemini/config/mcp_config.json')).toBeVisible();
  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByText('Copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    '{\n  "mcpServers": {\n    "codebroil": {\n      "command": "npx",\n      "args": ["-y", "codebroil"]\n    }\n  }\n}',
  );
});

test('the demo quiz can be played, with points and an explanation for every answer', async ({
  page,
}) => {
  await page.goto(site.url);
  await page.getByRole('button', { name: /^Architecture/ }).click();
  await page.getByRole('button', { name: /^Interview/ }).click();
  const demo = page.getByRole('region', { name: 'Demo' });
  await demo.getByRole('radio', { name: /the one run they both change/ }).click();
  await demo.getByRole('button', { name: 'Answer' }).click();
  await expect(demo.getByText('Right', { exact: true })).toBeVisible();
  await expect(demo.getByRole('meter')).toContainText('1 / 5 pts');
  // Next keeps the reader in the demo instead of jumping to the top of the website
  await demo.getByRole('button', { name: 'Next' }).click();
  await expect(demo.locator('.crumb')).toContainText('2 / 5');
  await expect(demo.locator('.crumb')).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  await demo.getByRole('radio', { name: /Grading answers/ }).click();
  await demo.getByRole('button', { name: 'Answer' }).click();
  await expect(demo.getByText('Wrong', { exact: true })).toBeVisible();
  await expect(demo.getByRole('meter')).toContainText('0.5 / 5 pts');
  for (let i = 0; i < 3; i++) {
    await demo.getByRole('button', { name: 'Next' }).click();
    await demo.getByRole('button', { name: 'Skip' }).click();
  }
  await demo.getByRole('button', { name: 'See result' }).click();
  await demo.getByRole('button', { name: 'Learn what I missed' }).click();
  await expect(demo.getByRole('heading', { name: 'Learn' })).toBeVisible();
});

test('the scroll scale follows the reading', async ({ page }) => {
  await page.goto(site.url);
  await page.getByRole('button', { name: /^Architecture/ }).click();
  await page.getByRole('button', { name: /^Learn/ }).click();
  const rail = page.getByRole('navigation', { name: 'Reading progress' });
  await rail.getByRole('button', { name: /Step 3/ }).click();
  await expect(rail).toContainText('3/4');
  await expect(rail.locator('[aria-current="step"]')).toHaveAccessibleName(/Step 3/);
  await page.getByRole('button', { name: 'Yes, quiz me' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Answers' })).toBeVisible();
  await page.getByRole('button', { name: 'Exit' }).click();
  await expect(page.getByRole('region', { name: 'Demo' })).toHaveCount(0);
});

test('the History shows sample runs: a lesson to read again and a quiz to retake', async ({
  page,
}) => {
  await page.goto(site.url);
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.getByText('A sample.')).toBeVisible();
  const rows = page.locator('.history-row');
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText('Architecture · Mid-level dev · packages/cli');
  await expect(rows.first()).toContainText('2.25 / 5 pts');

  await rows.nth(1).click();
  await expect(page.getByRole('heading', { name: 'Learn', exact: true })).toBeVisible();
  await expect(page.getByText('Quiz yourself on this?')).toHaveCount(0);
  await page.getByRole('button', { name: '← All' }).click();

  await rows.first().click();
  await expect(page.getByRole('button', { name: 'Learn what I missed' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Retake this quiz' }).click();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('button', { name: 'Next' })).toBeVisible();
  await page.getByRole('button', { name: '← Exit' }).click();
  await page.getByRole('button', { name: 'Leave' }).click();
  await page.getByRole('button', { name: '← All' }).click();
  await page.getByRole('button', { name: '← Back' }).click();
  await expect(page.getByText('Pick both to try the demo.')).toBeVisible();
  // The name at the top leads back to the main page
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('link', { name: 'CodeBroil' }).click();
  await expect(page.getByText('Pick both to try the demo.')).toBeVisible();
});
