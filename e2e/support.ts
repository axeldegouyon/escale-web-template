import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

export const STORE_URL = process.env['E2E_STORE_URL'] ?? 'http://localhost:8090';
export const ADMIN = {
  email: 'admin@example.com',
  password: process.env['E2E_ADMIN_PASSWORD'] ?? 'demo password 2026',
};

/** Fails when the page breaks a rule of WCAG 2.2 AA that a program can check. */
export async function expectAccessible(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const found = violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(' ')}`,
  );
  expect(found).toEqual([]);
}

/** Collects what the browser refuses or fails to run. Call it before the page opens. */
export function watchProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text())) problems.push(message.text());
  });
  return problems;
}

/** Opens the customer app as somebody the store has signed in. */
export async function openAsCustomer(page: Page, customer: string, place = '/'): Promise<void> {
  const response = await page.request.get(`${STORE_URL}/escale-token?customer=${customer}`);
  const { token } = (await response.json()) as { token: string };
  await page.goto(`/#/sign-in?token=${token}&next=${encodeURIComponent(place)}`);
}

/** Writes a message in a chat and sends it. */
export async function say(chat: Page | Locator, text: string): Promise<void> {
  const box = chat.getByRole('textbox', { name: 'Your message' });
  await expect(box).toBeEnabled();
  await box.fill(text);
  await box.press('Enter');
}

/** Signs the first administrator in. */
export async function openAdmin(page: Page): Promise<void> {
  await page.goto('/admin/');
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
}

/** Gives the password again when the app asks for it. */
export async function proveIdentity(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'Confirm that it is you' });
  await dialog.getByLabel('Password').fill(ADMIN.password);
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(dialog).toBeHidden();
}
