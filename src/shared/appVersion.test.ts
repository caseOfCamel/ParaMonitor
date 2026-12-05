import { describe, expect, it } from 'vitest';
import { compareVersions, parseVersion, versionFromSubjects } from './appVersion';

const base = { major: 2, basePr: 34 };

describe('versionFromSubjects', () => {
  it('is x.0 at the base pull request', () => {
    expect(versionFromSubjects(['School email sign-in (#34)', 'Exam mode (#33)'], base)).toBe('v2.0');
  });
  it('adds 1 for each pull request merged after the base, whatever its number', () => {
    expect(versionFromSubjects(['Solo upgrades (#35)', 'School email sign-in (#34)'], base)).toBe('v2.1');
    expect(versionFromSubjects(['C (#41)', 'B (#38)', 'A (#35)', 'School (#34)'], base)).toBe('v2.3');
  });
  it('marks commits on top of the last merged pull request with +', () => {
    expect(versionFromSubjects(['work in progress', 'School (#34)'], base)).toBe('v2.0+');
    expect(versionFromSubjects(['wip', 'more wip', 'A (#35)', 'School (#34)'], base)).toBe('v2.1+');
  });
  it('ignores a PR number that is not at the end of the subject', () => {
    expect(versionFromSubjects(['Fix (#36) follow-up', 'A (#35)', 'School (#34)'], base)).toBe('v2.1+');
  });
  it('does not bump for a merged pull request marked [no bump], and shows no +', () => {
    expect(versionFromSubjects(['Pulse button (#41) [no bump]', 'A (#40)', 'School (#34)'], base)).toBe('v2.1');
    expect(versionFromSubjects(['wip', 'Pulse (#41) [no bump]', 'A (#40)', 'School (#34)'], base)).toBe('v2.1+');
  });
  it('falls back to the major number when the base pull request is not in the history', () => {
    expect(versionFromSubjects([], base)).toBe('v2');
    expect(versionFromSubjects(['Initial commit', 'Old (#12)'], base)).toBe('v2');
  });
});

describe('compareVersions', () => {
  it('orders by major then minor, ignoring +', () => {
    expect(parseVersion('v2.1+')).toEqual([2, 1]);
    expect(compareVersions('v2.0', 'v2.1')).toBeLessThan(0);
    expect(compareVersions('v2.10', 'v2.9')).toBeGreaterThan(0);
    expect(compareVersions('v2.1+', 'v2.1')).toBe(0);
    expect(compareVersions('v3', 'v2.9')).toBeGreaterThan(0);
  });
});
