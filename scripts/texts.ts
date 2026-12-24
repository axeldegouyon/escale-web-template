import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const CALL = /\bt\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g;

/** Lists the texts the source files of a folder translate. */
export function textsOf(folder: string): Set<string> {
  const texts = new Set<string>();
  for (const name of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(name)) continue;
    const source = readFileSync(join(folder, name), 'utf8');
    for (const [, single, double] of source.matchAll(CALL)) {
      texts.add((single ?? double ?? '').replaceAll(/\\(.)/g, '$1'));
    }
  }
  return texts;
}
