import { expect, test } from '@playwright/test';
import { expectAccessible, say, STORE_URL, watchProblems } from './support.ts';

test('the widget opens in the page of the store, and closes with the keyboard', async ({
  page,
}) => {
  const problems = watchProblems(page);
  await page.goto(STORE_URL);
  await page.getByRole('button', { name: 'Help' }).focus();
  await page.keyboard.press('Enter');
  const chat = page.frameLocator('iframe[title="Help"]').locator('body');
  await expect(chat.getByRole('heading', { name: 'How can we help?' })).toBeVisible();
  await expectAccessible(page);
  await say(chat, 'Can I return a product?');
  await expect(chat.getByText('within 30 days after its delivery')).toBeVisible();
  await chat.getByRole('button', { name: 'Close the chat' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Help' })).toBeFocused();
  expect(problems).toEqual([]);
});

test('the widget knows the customer of the page, and the agent acts in the page', async ({
  page,
}) => {
  await page.goto(`${STORE_URL}/?customer=alice`);
  await page.getByRole('button', { name: 'Help' }).click();
  const chat = page.frameLocator('iframe[title="Help"]').locator('body');
  await say(chat, 'Where is my order S-1002?');
  await expect(chat.getByText('Your order S-1002 is delivered.')).toBeVisible();
  await say(chat, 'Show me the returns');
  await expect(page.getByRole('heading', { name: 'Returns' })).toHaveClass('highlight');
  await expect(chat.getByText('Here it is, on the page.')).toBeVisible();
});

test('only the pages an administrator allowed can frame the apps', async ({ page, request }) => {
  const policy = async (path: string): Promise<string> =>
    (await request.get(path)).headers()['content-security-policy'] ?? '';
  expect(await policy('/')).toContain("frame-ancestors 'none'");
  expect(await policy('/admin/')).toContain("frame-ancestors 'none'");
  expect(await policy('/widget/')).toContain(`frame-ancestors 'self' ${STORE_URL}`);

  await page.goto('/widget/');
  await expect(page.getByRole('textbox')).toHaveCount(0);
});
