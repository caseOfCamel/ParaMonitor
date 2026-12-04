/**
 * Version label shown on every screen: "v1.<PR number>", where the PR number is the latest pull
 * request merged into the code being built. vite.config.ts works it out from git at build time.
 */

/**
 * Takes recent commit subjects, newest first. GitHub's squash merges end in "(#N)".
 * If the newest commit isn't a merged PR (a local or unmerged branch), "+" marks the extra changes.
 */
export function versionFromSubjects(subjects: string[]): string {
  const idx = subjects.findIndex((s) => /\(#\d+\)\s*$/.test(s));
  if (idx < 0) return 'v1';
  const pr = subjects[idx].match(/\(#(\d+)\)\s*$/)![1];
  return `v1.${pr}${idx > 0 ? '+' : ''}`;
}

declare const __APP_VERSION__: string;

/** The version this build was made from, e.g. "v1.15". */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'v1';
