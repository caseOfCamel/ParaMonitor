/// <reference types="node" />
/**
 * Checks the real course case files, which are kept OUTSIDE this repo (they must never be
 * committed or bundled). Run it with `npm run check-cases` before uploading cases.
 *
 * Looks in the folder named by CASES_DIR, or by default a "paramonitor-cases" folder next to
 * the repo. If the folder isn't there (as on CI), this is skipped.
 *
 * When every case passes, it writes upload/cases.json in that folder (the cases without their
 * self-tests), ready for: firebase database:set "/schools/<school key>/cases" <that file>
 * (the school key is its email domain with "," for ".", e.g. fanshaweonline,ca)
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { packForUpload } from './course';
import type { CaseFile } from './types';
import { checkCase } from './validate';

const dir = resolve(process.env.CASES_DIR ?? join(process.cwd(), '..', 'paramonitor-cases'));
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
const passed: CaseFile[] = [];

describe.skipIf(files.length === 0)(`course cases in ${dir}`, () => {
  it.each(files)('%s', (name) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    } catch (err) {
      throw new Error(`${name} is not valid JSON: ${(err as Error).message}`);
    }
    const result = checkCase(parsed);
    expect(result.ok ? [] : result.errors).toEqual([]);
    if (result.ok) passed.push(result.file);
  });

  it('has no two files with the same case number', () => {
    const ids = files.map((f) => (JSON.parse(readFileSync(join(dir, f), 'utf8')) as { id?: string }).id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('writes upload/cases.json when every case passes', () => {
    expect(passed.length, 'fix the failing cases first; nothing was written').toBe(files.length);
    const outDir = join(dir, 'upload');
    if (!existsSync(outDir)) mkdirSync(outDir);
    writeFileSync(join(outDir, 'cases.json'), JSON.stringify(packForUpload(passed), null, 2));
  });
});
