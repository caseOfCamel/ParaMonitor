import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { versionFromSubjects } from './src/shared/appVersion';

/** "v2.<merged PRs since #34>" from git (see src/shared/appVersion.ts), so the label updates itself on every deploy. */
function appVersion(): string {
  try {
    const log = execSync('git log -n 2000 --format=%s', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return versionFromSubjects(log.split('\n').filter(Boolean));
  } catch {
    return 'v2';
  }
}

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
} as never);
