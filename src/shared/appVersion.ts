/**
 * Version label shown on every screen: "v<major>.<minor>". vite.config.ts works it out from git
 * at build time, so nobody has to bump it by hand.
 *
 * - The major number and the pull request it starts at are set in VERSION_BASE below.
 * - Every pull request merged after that one adds 1 to the minor number. GitHub's squash merges
 *   end their commit subject in "(#N)", which is how they're counted.
 * - "+" marks a build with extra commits that aren't a merged pull request yet (a local or
 *   unmerged branch), e.g. "v2.0+".
 * - A small merged pull request whose squash subject ends in "[no bump]" (e.g.
 *   "Pulse the What's new button (#41) [no bump]") counts as merged (no "+") but leaves the
 *   minor number alone. Use it when the project owner says a change shouldn't bump the version.
 *
 * To start v3.0: only when the project owner explicitly asks for v3. Set major 3 and basePr to
 * the number of the pull request merged as 3.0, and write the v3 news in whatsNew.ts.
 */
export const VERSION_BASE = { major: 2, basePr: 34 } as const;

const PR_AT_END = /\(#(\d+)\)\s*$/;
const NO_BUMP_AT_END = /\[no bump\]\s*$/i;

/** Takes recent commit subjects, newest first. */
export function versionFromSubjects(subjects: string[], base: { major: number; basePr: number } = VERSION_BASE): string {
  const firstPr = subjects.findIndex((s) => PR_AT_END.test(s) || NO_BUMP_AT_END.test(s));
  const baseAt = subjects.findIndex((s) => Number(s.match(PR_AT_END)?.[1]) === base.basePr);
  if (baseAt < 0) return `v${base.major}`;
  // merged pull requests newer than the base one
  const minor = subjects.slice(0, baseAt).filter((s) => PR_AT_END.test(s)).length;
  return `v${base.major}.${minor}${firstPr > 0 ? '+' : ''}`;
}

declare const __APP_VERSION__: string;

/** The version this build was made from, e.g. "v2.1". */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : `v${VERSION_BASE.major}`;

/** "v2.1+" → [2, 1]; anything unreadable → null. */
export function parseVersion(v: string): [number, number] | null {
  const m = /^v?(\d+)(?:\.(\d+))?/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2] ?? 0)] : null;
}

/** Negative when a is older than b, 0 when the same, positive when newer. */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a) ?? [0, 0];
  const y = parseVersion(b) ?? [0, 0];
  return x[0] - y[0] || x[1] - y[1];
}
