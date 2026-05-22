import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore, collection, getDocs, deleteDoc } from 'firebase/firestore';

const required = ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_STORAGE_BUCKET', 'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_FIREBASE_APP_ID'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing ${key}. Load .env.local before running cleanup.`);
}

const config = {
  apiKey: process.env.VITE_FIREBASE_API_KEY,
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.VITE_FIREBASE_APP_ID,
};

const focalPersonId = process.env.VITE_FOCAL_PERSON_ID || 'focal-person';
const app = initializeApp(config);
await signInAnonymously(getAuth(app));
const db = getFirestore(app);
const snap = await getDocs(collection(db, 'patients', focalPersonId, 'vitals'));
let count = 0;
for (const d of snap.docs) {
  const data = d.data();
  if (typeof data.notes === 'string' && data.notes.startsWith('QA_IMPORT_')) {
    await deleteDoc(d.ref);
    count++;
  }
}
console.log(`deleted ${count} QA import docs`);
