import type { FirebaseOptions } from 'firebase/app';

const env = import.meta.env;

export const firebaseConfigured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_DATABASE_URL);

/** The demo backend is used without Firebase config, or when the address has ?sync=local. */
export const useLocalDemo = () => !firebaseConfigured || new URLSearchParams(location.search).get('sync') === 'local';

export const firebaseOptions = (): FirebaseOptions => ({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
});
