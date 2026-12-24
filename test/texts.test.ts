import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { textsOf } from '../scripts/texts.ts';

const readLocale = (path: string): Record<string, string> =>
  JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>;
const marks = (text: string): string => (text.match(/\{\w+\}/g) ?? []).toSorted().join();

const shared = new Set(
  ['shared', 'customer', 'widget'].flatMap((app) => [...textsOf(`${app}/src`)]),
);
const admin = new Set([...textsOf('admin/src')].filter((text) => !shared.has(text)));

for (const [name, texts] of Object.entries({ shared, admin })) {
  for (const path of globSync(`${name}/locales/*.json`)) {
    test(`${path} translates every text, and nothing else`, () => {
      const locale = readLocale(path);
      assert.deepEqual(Object.keys(locale).toSorted(), [...texts].toSorted());
    });

    test(`${path} keeps the marks of the texts`, () => {
      for (const [source, translated] of Object.entries(readLocale(path))) {
        assert.equal(marks(translated), marks(source), source);
        assert.notEqual(translated.trim(), '', source);
      }
    });
  }
}

test('every text is written in the call that translates it', () => {
  for (const path of globSync('{shared,customer,admin,widget}/src/**/*.tsx')) {
    const source = readFileSync(path, 'utf8');
    const [found] = source.match(/(?<![\w.])t\(\s*[^'"\s][^)]*\)/) ?? [];
    assert.equal(found, undefined, `${path}: a script cannot find this text`);
  }
});
