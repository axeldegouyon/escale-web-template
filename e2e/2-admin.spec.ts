import { expect, test, type Page } from '@playwright/test';
import { ADMIN, expectAccessible, openAdmin, proveIdentity, watchProblems } from './support.ts';

// One session for the whole file: Escale limits how often somebody signs in
let page: Page;
let problems: string[];
test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext();
  page = await context.newPage();
  problems = watchProblems(page);
  await openAdmin(page);
});
test.afterAll(async () => {
  expect(problems).toEqual([]);
  await page.context().close();
});

test('a wrong password gives nothing away', async ({ browser }) => {
  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto('/admin/');
  await expectAccessible(other);
  await other.getByLabel('Email').fill(ADMIN.email);
  await other.getByLabel('Password').fill('not the password');
  await other.getByRole('button', { name: 'Sign in' }).click();
  await expect(other.getByRole('alert')).toBeVisible();
  await context.close();
});

const SCREENS = [
  ['/inbox?tab=all', 'Inbox'],
  ['/approvals', 'Approvals'],
  ['/agents/customer', 'Agents and procedures'],
  ['/tools', 'Tools'],
  ['/tools/new', 'New tool'],
  ['/connectors', 'Connections'],
  ['/knowledge', 'Knowledge'],
  ['/knowledge/documents/new', 'Write a document'],
  ['/knowledge/collections', 'Search by meaning'],
  ['/knowledge/gaps', 'Knowledge'],
  ['/simulations', 'Simulations'],
  ['/reports', 'By procedure'],
  ['/reports/topics', 'What people ask about'],
  ['/reports/usage', 'By task and model'],
  ['/audit', 'Audit trail'],
  ['/audit/calls', 'Audit trail'],
  ['/audit/emails', 'Audit trail'],
  ['/settings/general', 'Settings'],
  ['/settings/models', 'Model of each task'],
  ['/settings/email', 'Will the emails arrive?'],
  ['/settings/host', 'Settings'],
  ['/settings/look', 'Logo'],
  ['/settings/team', 'Team'],
  ['/settings/categories', 'Categories'],
  ['/settings/replies', 'Saved replies'],
  ['/settings/integrations', 'API keys'],
  ['/settings/privacy', 'Request of a customer'],
  ['/account', 'Two-factor login'],
] as const;
for (const [path, title] of SCREENS) {
  test(`${path} shows, without a fault of accessibility`, async () => {
    await page.goto(`/admin/#${path}`);
    await expect(page.getByRole('heading', { name: title, exact: true }).first()).toBeVisible();
    await expect(page.getByText('Loading…')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expectAccessible(page);
  });
}

test('a setting of the server shows its variable, and cannot change', async () => {
  await page.route('**/v1/settings/email', async (route) => {
    const response = await route.fetch();
    const settings = (await response.json()) as object;
    const managedFields = { smtpHost: 'ESCALE_SMTP_HOST' };
    await route.fulfill({ response, json: { ...settings, managedFields } });
  });
  await page.goto('/admin/#/settings/email');
  const host = page.getByLabel('SMTP server');
  await expect(host).toBeDisabled();
  await expect(host).toHaveAccessibleDescription('Set by ESCALE_SMTP_HOST on the server');
  await expect(page.getByLabel('Name of the sender')).toBeEnabled();
  await expectAccessible(page);
  await page.unroute('**/v1/settings/email');
});

test('the team answers a ticket with an internal note and a reply', async () => {
  await page.goto('/admin/#/inbox');
  await expect(page.getByText('Waiting for a person')).toBeVisible();
  await page.getByRole('link', { name: 'I want to talk to a person' }).first().click();
  await expect(page.getByText('It is about my backpack.')).toBeVisible();
  await expectAccessible(page);

  await page.getByLabel('Internal note: the customer never sees it').check();
  await page.getByLabel('Internal note', { exact: true }).fill('Checked the stock.');
  await page.getByRole('button', { name: 'Add the note' }).click();
  await expect(page.getByRole('article').filter({ hasText: 'Checked the stock.' })).toBeVisible();

  await page.getByLabel('Internal note: the customer never sees it').uncheck();
  await page.getByLabel('Answer to the customer').fill('Your backpack leaves tomorrow.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('article').filter({ hasText: 'leaves tomorrow' })).toBeVisible();
});

test('the team approves the refund', async () => {
  await page.goto('/admin/#/approvals');
  const waiting = page.getByRole('button', { name: 'Approve' });
  await expect(waiting).toHaveCount(1);
  await expect(page.getByText('Order S-1003 will be refunded.')).toBeVisible();
  await waiting.click();
  await expect(waiting).toHaveCount(0);
  await page.getByRole('link', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Refund' })).toBeVisible();
  // What the action held is deleted once it ends
  await expect(page.getByText('S-1003')).toHaveCount(0);
});

test('a new version of an agent shows what changes, then goes live', async () => {
  await page.goto('/admin/#/agents/customer');
  await page.getByRole('button', { name: 'Edit as a new version' }).click();
  await expectAccessible(page);
  await page.getByLabel('Name shown in the chat').fill('Store assistant');
  await page.getByRole('button', { name: 'Save as a draft' }).click();
  await expect(page.locator('ins')).toHaveText('Store assistant');
  await expectAccessible(page);
  await page.getByRole('button', { name: /^Publish version/ }).click();
  await expect(page.getByText('Published', { exact: true })).toBeVisible();
});

test('a tool runs in the test bench as one customer', async () => {
  await page.goto('/admin/#/tools');
  await page.getByRole('link', { name: 'find_orders', exact: true }).click();
  await page.getByLabel('Customer', { exact: true }).selectOption({ label: 'Bruno Silva' });
  await page.getByLabel('Arguments').fill('{}');
  await page.getByRole('button', { name: 'Run it' }).click();
  const result = page.getByRole('status');
  await expect(result).toContainText('S-2001');
  await expect(result).not.toContainText('S-1001');
  await expectAccessible(page);
});

test('the data policy opens for a review and an edit', async () => {
  await page.goto('/admin/#/connectors');
  await page.getByRole('link', { name: 'Demo store database' }).click();
  await expect(page.getByText('Tools it makes')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Edit as a new version' }).click();
  await page.getByText('orders', { exact: true }).click();
  await expect(page.getByLabel('shipping_address, Change, Customers')).toBeChecked();
  await expectAccessible(page);
});

test('a secret shows once, and a change that matters asks for the password', async () => {
  await page.goto('/admin/#/settings/integrations');
  await page.getByRole('button', { name: 'New key' }).click();
  const dialog = page.getByRole('dialog', { name: 'New key' });
  await dialog.getByLabel('Name', { exact: true }).fill('Export of the reports');
  await dialog.getByLabel('reports:read').check();
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Create' }).click();
  const secret = page.getByRole('dialog', { name: 'API key', exact: true });
  const proof = page.getByRole('dialog', { name: 'Confirm that it is you' });
  await expect(secret.or(proof)).toBeVisible();
  if (await proof.isVisible()) await proveIdentity(page);
  await expect(secret.locator('pre')).toHaveText(/^esk_/);
  await secret.getByRole('button', { name: 'I have kept it' }).click();
  await expect(page.getByText('Export of the reports')).toBeVisible();
});

test('the settings a link drafts are shown and wait for a person', async () => {
  const proposal = Buffer.from(JSON.stringify({ ticketReopenDays: 21 })).toString('base64url');
  await page.goto(`/admin/#/settings/general?proposal=${proposal}`);
  await expect(page.getByText('These changes were drafted for you.')).toBeVisible();
  await expect(page.locator('ins')).toHaveText('21');
});

test('the assistant of the team answers', async () => {
  await page.goto('/admin/#/');
  await page.getByRole('textbox', { name: 'Your message' }).fill('Hello');
  await page.keyboard.press('Enter');
  await expect(page.getByText('I am a scripted model.')).toBeVisible();
  await expectAccessible(page);
});

test('the menu opens on a small screen', async () => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/admin/#/inbox?tab=all');
  await expect(page.getByRole('link', { name: 'Reports' })).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Reports' }).click();
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await expectAccessible(page);
});
