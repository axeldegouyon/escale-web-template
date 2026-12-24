import { expect, test } from '@playwright/test';
import { expectAccessible, openAsCustomer, say, watchProblems } from './support.ts';

test('a visitor gets an answer with its source, and leaves a message', async ({ page }) => {
  const problems = watchProblems(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'How can we help?' })).toBeVisible();
  await expect(page.getByText('An AI agent answers you.')).toBeVisible();
  await expectAccessible(page);

  await say(page, 'Can I return a product?');
  await expect(page.getByText('within 30 days after its delivery')).toBeVisible();
  await expect(page.getByTitle('Written by artificial intelligence').first()).toBeVisible();
  await expect(page.getByText('Returns and refunds')).toBeVisible();

  await page.getByRole('button', { name: 'Talk to a person' }).click();
  await page.getByLabel('Your email').fill('visitor@example.com');
  await expectAccessible(page);
  await page.getByLabel('Your message to the team').fill('Do you deliver to Rome?');
  await page.getByRole('log').getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Your message is sent.')).toBeVisible();
  expect(problems).toEqual([]);
});

test('a customer changes an address after a look at what changes', async ({ page }) => {
  const problems = watchProblems(page);
  await openAsCustomer(page, 'alice');
  await expect(page.getByRole('link', { name: 'My tickets' })).toBeVisible();
  expect(page.url(), 'the address keeps no token').not.toContain('token');

  await say(page, 'Send order S-1001 to 5 place Bellecour, Lyon');
  await expect(page.getByText('12 rue des Lilas')).toBeVisible();
  await expect(page.getByText('5 place Bellecour').last()).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('It is done.')).toBeVisible();
  await page.getByRole('button', { name: 'Helpful', exact: true }).last().click();

  await page.reload();
  await expect(page.getByText('It is done.'), 'the chat survives a reload').toBeVisible();
  expect(problems).toEqual([]);
});

test('a customer cannot reach the order of another one', async ({ page }) => {
  await openAsCustomer(page, 'bruno');
  await say(page, 'Where is my order S-1001?');
  await expect(page.getByText('I cannot find the order S-1001.')).toBeVisible();
});

test('a refund waits for the team', async ({ page }) => {
  await openAsCustomer(page, 'alice');
  await say(page, 'Refund order S-1003');
  await page.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Waiting for the team').first()).toBeVisible();
});

test('a customer reaches the team and follows the ticket', async ({ page }) => {
  await openAsCustomer(page, 'alice');
  await say(page, 'I want to talk to a person');
  await page.getByRole('button', { name: 'Open the ticket' }).click();
  await expect(page.getByText('I want to talk to a person').first()).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel('Your answer').fill('It is about my backpack.');
  await page.setInputFiles('input[type=file]', {
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  });
  await expect(page.getByText('photo.png')).toBeVisible();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'my backpack' })).toBeVisible();

  await page.getByRole('link', { name: 'My tickets' }).click();
  await expect(page.getByText('With the team').first()).toBeVisible();
  await expectAccessible(page);
});

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' });
  test('the app speaks the language of the browser', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Comment pouvons-nous vous aider' }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  });
});

for (const mode of ['Dark', 'High contrast']) {
  test(`the ${mode.toLowerCase()} colours are readable`, async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Display').selectOption({ label: mode });
    await say(page, 'Can I return a product?');
    await expect(page.getByText('within 30 days after its delivery')).toBeVisible();
    await expectAccessible(page);
  });
}

test('the audience is measured without saying who or what', async ({ page }) => {
  const sent: { url: string; name?: string }[] = [];
  await page.route('**/config.json', async (route) => {
    const response = await route.fetch();
    const config = (await response.json()) as object;
    // An address of this site, which the CSP allows
    const analytics = { driver: 'umami', url: '/measures', websiteId: 'site' };
    await route.fulfill({ response, json: { ...config, analytics } });
  });
  await page.route('**/measures', async (route) => {
    const { payload } = route.request().postDataJSON() as { payload: (typeof sent)[number] };
    sent.push(payload);
    await route.fulfill({ json: {} });
  });
  await openAsCustomer(page, 'bruno');
  await say(page, 'I want to talk to a person');
  await page.getByRole('button', { name: 'Open the ticket' }).click();
  await expect(page.getByRole('link', { name: 'My tickets' })).toBeVisible();
  await expect
    .poll(() => sent.map(({ url, name }) => `${url} ${name ?? 'view'}`))
    .toEqual(['/ view', '/ chat_started', '/ handed_over', '/tickets/:id view']);
});
