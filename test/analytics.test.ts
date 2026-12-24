import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';
import { NO_ANALYTICS, pagePattern } from '../shared/src/analytics/analytics.ts';
import { createAnalytics } from '../shared/src/analytics/drivers.ts';

const URL_OF_EVENTS = 'https://umami.example/api/send';

/** Replaces the network and the globals of a browser. @returns the bodies that were sent. */
function watch(t: TestContext): { url: string; body: unknown }[] {
  const sent: { url: string; body: unknown }[] = [];
  t.mock.method(globalThis, 'fetch', (url: string, { body }: { body: string }) => {
    sent.push({ url, body: JSON.parse(body) });
    // A blocker of the browser refuses such requests
    return Promise.reject(new TypeError('blocked'));
  });
  const browser = {
    location: { hostname: 'help.example' },
    screen: { width: 1920, height: 1080 },
    navigator: { language: 'fr-FR' },
  };
  for (const [name, value] of Object.entries(browser)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (before) Object.defineProperty(globalThis, name, before);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  return sent;
}

test('the address of a page is sent without its IDs', () => {
  assert.equal(pagePattern([]), '/');
  assert.equal(pagePattern(['tickets']), '/tickets');
  assert.equal(pagePattern(['tickets', 'new']), '/tickets/new');
  assert.equal(pagePattern(['tickets', '0197-secret']), '/tickets/:id');
  assert.equal(pagePattern(['chat', '0197-secret']), '/chat/:id');
  assert.equal(pagePattern(['sign-in', 'secret']), '/other');
  assert.equal(pagePattern(['tickets', 'a', 'b']), '/other');
});

test('Umami gets the views and the events, and a refused request harms nothing', async (t) => {
  const sent = watch(t);
  const config = { driver: 'umami', url: URL_OF_EVENTS, websiteId: 'site' };
  const analytics = createAnalytics(config, 'widget');
  analytics.page('/tickets');
  analytics.event('answer_rated', { helpful: true });
  await new Promise(setImmediate);
  const payload = {
    ...{ website: 'site', hostname: 'help.example', screen: '1920x1080' },
    ...{ language: 'fr-FR', url: '/widget/tickets' },
  };
  assert.deepEqual(sent, [
    { url: URL_OF_EVENTS, body: { type: 'event', payload } },
    {
      url: URL_OF_EVENTS,
      body: {
        type: 'event',
        payload: { ...payload, name: 'answer_rated', data: { helpful: true } },
      },
    },
  ]);
});

test('another system gets plain measures', (t) => {
  const sent = watch(t);
  createAnalytics({ driver: 'http', url: 'https://a.example', websiteId: '' }, 'customer').event(
    'chat_started',
  );
  assert.deepEqual(sent[0]?.body, {
    ...{ app: 'customer', page: '/', event: 'chat_started', data: null },
    ...{ language: 'fr-FR', websiteId: '' },
  });
});

test('without a usable configuration, nothing is measured', (t) => {
  const warn = t.mock.method(console, 'warn', () => undefined);
  assert.equal(createAnalytics(null, 'customer'), NO_ANALYTICS);
  for (const driver of ['unknown', 'toString']) {
    const config = { driver, url: URL_OF_EVENTS, websiteId: '' };
    assert.equal(createAnalytics(config, 'customer'), NO_ANALYTICS);
  }
  assert.equal(
    createAnalytics({ driver: 'umami', url: '', websiteId: '' }, 'customer'),
    NO_ANALYTICS,
  );
  assert.equal(warn.mock.callCount(), 3);
});

test('every variable of the web server is documented, and known to the development server', () => {
  const read = (path: string): string => readFileSync(path, 'utf8');
  const names = new Set(read('Caddyfile').match(/ESCALE_\w+/g));
  assert.ok(names.size > 5);
  for (const name of names) assert.match(read('docs/development.md'), new RegExp(`\`${name}\``));
  // The two others are origins for the CSP, which the development server does not send
  const inPages = [...names].filter((name) => !name.endsWith('_ORIGINS'));
  for (const name of inPages) assert.ok(read('vite.config.ts').includes(`'${name}'`), name);
});
