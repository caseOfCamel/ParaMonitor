import { firebaseOptions, useLocalDemo } from '../firebaseConfig';
import type { SyncBackend } from './backend';
import { LocalBackend } from './localBackend';

export { firebaseConfigured } from '../firebaseConfig';

let instance: Promise<SyncBackend> | null = null;

/** Firebase when configured (unless the address has ?sync=local), otherwise the local demo backend. */
export function getBackend(): Promise<SyncBackend> {
  if (!instance) {
    instance = (async () => {
      let b: SyncBackend;
      if (!useLocalDemo()) {
        const { FirebaseBackend } = await import('./firebaseBackend');
        b = new FirebaseBackend(firebaseOptions());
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
