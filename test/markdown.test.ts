import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';

let vite: ViteDevServer;
let Markdown: ComponentType<{ text: string }>;
const render = (text: string): string => renderToStaticMarkup(createElement(Markdown, { text }));

before(async () => {
  // Node runs TypeScript, but not JSX
  vite = await createServer({ server: { middlewareMode: true, ws: false }, logLevel: 'error' });
  const module = await vite.ssrLoadModule('/shared/src/markdown.tsx');
  Markdown = module['Markdown'] as typeof Markdown;
});
after(() => vite.close());

test('Markdown becomes elements', () => {
  assert.match(
    render('**Hi** `a < b`\n\n- one\n- two'),
    /<strong>Hi<\/strong> <code>a &lt; b<\/code>/,
  );
  assert.match(render('| a |\n|---|\n| b |'), /<th>a<\/th>.*<td>b<\/td>/);
});

test('HTML is text, wherever it stands', () => {
  for (const text of [
    '<script>alert(1)</script>',
    'a <img src=x onerror=alert(1)> b',
    '- <b onclick="x()">c</b>',
    '```\n<script>\n```',
    '`<img src=x>`',
  ]) {
    assert.doesNotMatch(render(text), /<(script|img|b)\b/, text);
  }
});

test('a link opens safe addresses only, and an image is a link', () => {
  assert.match(render('[a](https://a.example/x)'), /href="https:\/\/a\.example\/x".*noopener/);
  for (const url of ['javascript:alert(1)', 'data:text/html,x', '/relative', 'JaVaScRiPt:x']) {
    assert.doesNotMatch(render(`[a](${url})`), /<a/, url);
  }
  const image = render('![track](https://evil.example/p.png)');
  assert.doesNotMatch(image, /<img/);
  assert.match(image, /<a href="https:\/\/evil\.example\/p\.png"/);
});
