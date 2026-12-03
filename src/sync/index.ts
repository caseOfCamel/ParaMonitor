import type { SyncBackend } from './backend';
import { LocalBackend } from './localBackend';

const env = import.meta.env;

export const firebaseConfigured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_DATABASE_URL);

let instance: Promise<SyncBackend> | null = null;

/** Firebase when configured (or forced with ?sync=firebase), otherwise the local demo backend. */
export function getBackend(): Promise<SyncBackend> {
  if (!instance) {
    const forceLocal = new URLSearchParams(location.search).get('sync') === 'local';
    instance = (async () => {
      let b: SyncBackend;
      if (firebaseConfigured && !forceLocal) {
        const { FirebaseBackend } = await import('./firebaseBackend');
        b = new FirebaseBackend({
          apiKey: env.VITE_FIREBASE_API_KEY,
          authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
          databaseURL: env.VITE_FIREBASE_DATABASE_URL,
          projectId: env.VITE_FIREBASE_PROJECT_ID,
          appId: env.VITE_FIREBASE_APP_ID,
        });
      } else {
        b = new LocalBackend();
      }
      await b.init();
      return b;
    })();
  }
  return instance;
}

export * from './backend';
