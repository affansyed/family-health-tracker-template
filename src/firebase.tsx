import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithRedirect, getRedirectResult, signInAnonymously, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, onSnapshot, collection, getDocs, deleteDoc } from 'firebase/firestore';
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { APP_CONFIG, firebaseConfig, isFirebaseConfigured } from './config/appConfig';

if (!isFirebaseConfigured) {
  console.warn('Firebase is not fully configured. Run `npm run setup` or create .env.local from .env.example.');
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const FOCAL_PATIENT_ID = APP_CONFIG.focalPerson.id;
export const GUEST_PATIENT_PREFIX = 'guest_';
export const getGuestPatientId = (uid: string) => `${GUEST_PATIENT_PREFIX}${uid}`;
export const getActivePatientId = (accessProfile: AccessProfile | null | undefined, user: User | null | undefined) =>
  accessProfile?.role === 'guest' && user ? getGuestPatientId(user.uid) : FOCAL_PATIENT_ID;

const calculateAge = (dateOfBirth?: string) => {
  if (!dateOfBirth) return undefined;
  const birthDate = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(birthDate.getTime())) return undefined;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age -= 1;
  }
  return age;
};

export const FOCAL_PROFILE = {
  id: FOCAL_PATIENT_ID,
  displayName: APP_CONFIG.focalPerson.displayName,
  nickname: APP_CONFIG.focalPerson.nickname,
  role: 'patient',
  ...(APP_CONFIG.focalPerson.dateOfBirth ? {
    dateOfBirth: APP_CONFIG.focalPerson.dateOfBirth,
    age: calculateAge(APP_CONFIG.focalPerson.dateOfBirth),
  } : {}),
  gender: APP_CONFIG.focalPerson.gender,
  ...(APP_CONFIG.focalPerson.currentWeightKg !== undefined ? { currentWeightKg: APP_CONFIG.focalPerson.currentWeightKg } : {}),
  targets: {
    bloodPressure: {
      systolicLessThan: 130,
      diastolicLessThan: 80,
      display: '< 130/80 mmHg'
    },
    restingPulse: {
      min: 60,
      max: 100,
      unit: 'bpm',
      display: '60–100 bpm'
    },
    spo2: {
      min: 95,
      unit: '%',
      display: '95% or higher'
    }
  }
};

export interface AccessProfile {
  id: string;
  name: string;
  role: 'admin' | 'user' | 'guest';
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface AuthContextType {
  user: User | null;
  userData: any | null;
  accessProfile: AccessProfile | null;
  loading: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  verifyAccessId: (accessId: string) => Promise<void>;
  logOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  userData: null,
  accessProfile: null,
  loading: true,
  authError: null,
  signIn: async () => {},
  verifyAccessId: async () => {},
  logOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

const normalizeAccessId = (accessId: string) => accessId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<any | null>(null);
  const [accessProfile, setAccessProfile] = useState<AccessProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadAccessProfile = async (accessId: string): Promise<AccessProfile> => {
    const normalizedId = normalizeAccessId(accessId);
    if (!normalizedId) {
      throw new Error('Please enter your access ID.');
    }

    if (normalizedId === 'guest' || normalizedId === 'demo') {
      return { id: 'guest', name: 'Guest', role: 'guest' };
    }

    const accessRef = doc(db, 'authorizedUsers', normalizedId);
    const accessSnap = await getDoc(accessRef);

    if (!accessSnap.exists()) {
      const bootstrapId = normalizeAccessId(APP_CONFIG.bootstrapAdmin.accessId);
      if (bootstrapId && normalizedId === bootstrapId) {
        const bootstrapProfile: AccessProfile = { id: normalizedId, name: APP_CONFIG.bootstrapAdmin.name, role: 'admin' };
        await setDoc(accessRef, { ...bootstrapProfile, active: true, createdAt: new Date() });
        return bootstrapProfile;
      }
      throw new Error('Access ID not found. Ask the admin to add you.');
    }

    const data = accessSnap.data();
    if (data.active === false) {
      throw new Error('This access ID has been disabled.');
    }

    return {
      id: normalizedId,
      name: data.name || normalizedId,
      role: data.role === 'admin' ? 'admin' : 'user',
    };
  };

  useEffect(() => {
    let unsubscribePatient: () => void;

    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          console.info('Google redirect sign-in completed', {
            uid: result.user.uid,
            email: result.user.email,
            isAnonymous: result.user.isAnonymous,
          });
        }
      })
      .catch((error: any) => {
        console.error('Google redirect sign-in failed', error);
        setAuthError(`[${error.code || 'auth/redirect-error'}] ${error.message || 'Google sign-in redirect failed'}`);
      });

    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      if (unsubscribePatient) {
        unsubscribePatient();
      }

      if (currentUser) {
        setUser(currentUser);
        console.info('Firebase auth state changed', {
          uid: currentUser.uid,
          email: currentUser.email,
          isAnonymous: currentUser.isAnonymous,
        });

        const savedAccessId = localStorage.getItem(APP_CONFIG.localStorageAccessKey);
        let loadedProfile: AccessProfile | null = null;
        if (savedAccessId) {
          try {
            loadedProfile = await loadAccessProfile(savedAccessId);
            setAccessProfile(loadedProfile);
          } catch (error: any) {
            localStorage.removeItem(APP_CONFIG.localStorageAccessKey);
            setAccessProfile(null);
            setAuthError(error.message || 'Access ID validation failed.');
          }
        }

        const patientId = getActivePatientId(loadedProfile, currentUser);
        const patientRef = doc(db, 'patients', patientId);
        unsubscribePatient = onSnapshot(patientRef, async (patientSnap) => {
          const baseProfile = loadedProfile?.role === 'guest'
            ? { id: patientId, displayName: 'Guest Demo', nickname: 'Guest', role: 'guest' }
            : FOCAL_PROFILE;

          if (!patientSnap.exists()) {
            try {
              await setDoc(patientRef, baseProfile);
              setUserData(baseProfile);
            } catch (error) {
              console.error('Error creating patient doc', error);
            }
          } else {
            const patientData = patientSnap.data();
            const mergedProfile = {
              ...baseProfile,
              ...patientData,
              ...(FOCAL_PROFILE.dateOfBirth ? { age: calculateAge(FOCAL_PROFILE.dateOfBirth) } : {}),
            };
            setUserData(mergedProfile);
          }
          setLoading(false);
        }, (error) => {
          console.error('Error listening to patient doc', error);
          setLoading(false);
        });
      } else {
        console.info('Firebase auth state changed: signed out');
        setUser(null);
        setUserData(null);
        setAccessProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribePatient) {
        unsubscribePatient();
      }
    };
  }, []);

  const signIn = async () => {
    try {
      setAuthError(null);
      await signInWithRedirect(auth, googleProvider);
    } catch (error: any) {
      console.error('Error signing in', error);
      setAuthError(error.message || 'Failed to sign in');
    }
  };

  const verifyAccessId = async (accessId: string) => {
    try {
      setAuthError(null);
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
      const profile = await loadAccessProfile(accessId);
      localStorage.setItem(APP_CONFIG.localStorageAccessKey, profile.id);
      setAccessProfile(profile);
    } catch (error: any) {
      console.error('Error verifying access ID', error);
      setAuthError(error.message || 'Access denied');
      setAccessProfile(null);
      localStorage.removeItem(APP_CONFIG.localStorageAccessKey);
    }
  };

  const logOut = async () => {
    try {
      const currentAccessProfile = accessProfile;
      const currentUser = auth.currentUser;

      if (currentAccessProfile?.role === 'guest' && currentUser) {
        const guestPatientId = getGuestPatientId(currentUser.uid);
        const vitalsSnapshot = await getDocs(collection(db, 'patients', guestPatientId, 'vitals'));
        await Promise.all(vitalsSnapshot.docs.map(vitalDoc => deleteDoc(vitalDoc.ref)));
        await deleteDoc(doc(db, 'patients', guestPatientId)).catch(() => {});
      }

      localStorage.removeItem(APP_CONFIG.localStorageAccessKey);
      setAccessProfile(null);
      await signOut(auth);
    } catch (error) {
      console.error('Error signing out', error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, userData, accessProfile, loading, authError, signIn, verifyAccessId, logOut }}>
      {children}
    </AuthContext.Provider>
  );
};
