import { describe, expect, it } from 'vitest';
import { versionFromSubjects } from './appVersion';

describe('versionFromSubjects', () => {
  it('uses the PR number of the latest merged PR', () => {
    expect(versionFromSubjects(['Version label on every screen (#15)', 'Shark fin (#14)'])).toBe('v1.15');
  });
  it('marks commits on top of the last merged PR with +', () => {
    expect(versionFromSubjects(['work in progress', 'Shark fin (#14)'])).toBe('v1.14+');
  });
  it('ignores a PR number that is not at the end of the subject', () => {
    expect(versionFromSubjects(['Fix (#3) follow-up', 'Thing (#2)'])).toBe('v1.2+');
  });
  it('falls back to v1 with no merged PRs', () => {
    expect(versionFromSubjects([])).toBe('v1');
    expect(versionFromSubjects(['Initial commit'])).toBe('v1');
  });
});
