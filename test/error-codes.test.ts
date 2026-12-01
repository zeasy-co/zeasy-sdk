import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { errorCodes } from '../src';

const dir = fileURLToPath(new URL('./contract/', import.meta.url));

describe('catálogo de códigos de erro', () => {
  it('todo código de erro das fixtures de contrato está catalogado', () => {
    const seen = new Set<string>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      const body = JSON.parse(readFileSync(`${dir}${file}`, 'utf8')).body;
      const code = body?.error?.code;
      if (typeof code === 'string') seen.add(code);
    }
    const missing = [...seen].filter((code) => !(code in errorCodes));
    expect(missing).toEqual([]);
    expect(seen.size).toBeGreaterThan(10);
  });

  it('todo código tem significado e ação preenchidos', () => {
    for (const [code, info] of Object.entries(errorCodes)) {
      expect(info.meaning.length, code).toBeGreaterThan(10);
      expect(info.action.length, code).toBeGreaterThan(10);
    }
  });
});
