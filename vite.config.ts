import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { versionFromSubjects } from './src/shared/appVersion';

/** "v1.<last merged PR>" from git, so the label updates itself on every deploy. */
function appVersion(): string {
  try {
    const log = execSync('git log -n 200 --format=%s', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return versionFromSubjects(log.split('\n').filter(Boolean));
  } catch {
    return 'v1';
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
