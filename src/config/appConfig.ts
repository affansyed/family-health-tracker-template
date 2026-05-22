const env = import.meta.env;

const envString = (key: string, fallback = '') => {
  const value = env[key];
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
};

const envNumber = (key: string, fallback?: number) => {
  const value = envString(key);
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'focal-person';

export const APP_CONFIG = {
  appName: envString('VITE_APP_NAME', 'Family Health Tracker'),
  focalPerson: {
    id: slugify(envString('VITE_FOCAL_PERSON_ID', 'focal-person')),
    displayName: envString('VITE_FOCAL_PERSON_DISPLAY_NAME', 'Focal Person'),
    nickname: envString('VITE_FOCAL_PERSON_NICKNAME', 'Loved One'),
    relationshipLabel: envString('VITE_FOCAL_PERSON_RELATIONSHIP', 'family member'),
    dateOfBirth: envString('VITE_FOCAL_PERSON_DATE_OF_BIRTH', ''),
    gender: envString('VITE_FOCAL_PERSON_GENDER', 'other'),
    currentWeightKg: envNumber('VITE_FOCAL_PERSON_CURRENT_WEIGHT_KG'),
  },
  bootstrapAdmin: {
    accessId: envString('VITE_BOOTSTRAP_ADMIN_ACCESS_ID', ''),
    name: envString('VITE_BOOTSTRAP_ADMIN_NAME', 'Admin'),
  },
  localStorageAccessKey: envString('VITE_LOCAL_STORAGE_ACCESS_KEY', 'familyHealthTrackerAccessId'),
};

export const firebaseConfig = {
  apiKey: envString('VITE_FIREBASE_API_KEY'),
  authDomain: envString('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: envString('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: envString('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: envString('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: envString('VITE_FIREBASE_APP_ID'),
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every(Boolean);
