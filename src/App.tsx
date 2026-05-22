import { FormEvent, useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import Dashboard from './views/Dashboard';
import AddReading from './views/AddReading';
import VitalHistory from './views/VitalHistory';
import Trends from './views/Trends';
import Admin from './views/Admin';
import MobileNav from './components/MobileNav';
import { collection, addDoc, getDocs, doc, setDoc, Timestamp } from 'firebase/firestore';
import { db, getActivePatientId, useAuth } from './firebase';
import { APP_CONFIG } from './config/appConfig';

export type ViewState = 'dashboard' | 'add' | 'history' | 'trends' | 'admin';

export default function App() {
  const [currentView, setCurrentView] = useState<ViewState>('dashboard');
  const [accessId, setAccessId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const { user, userData, accessProfile, loading, authError, verifyAccessId } = useAuth();
  const [guestSeeded, setGuestSeeded] = useState(false);

  const getTitle = () => {
    switch (currentView) {
      case 'dashboard': return 'Dashboard';
      case 'add': return 'New Reading Entry';
      case 'history': return 'Vital History';
      case 'trends': return 'Health Analytics';
      case 'admin': return 'Admin';
    }
  };

  useEffect(() => {
    if (!accessProfile) {
      setCurrentView('dashboard');
      setGuestSeeded(false);
    }
  }, [accessProfile]);

  useEffect(() => {
    const seedGuestReadings = async () => {
      if (!user || accessProfile?.role !== 'guest' || guestSeeded) return;
      const patientId = getActivePatientId(accessProfile, user);
      const vitalsRef = collection(db, 'patients', patientId, 'vitals');
      const existing = await getDocs(vitalsRef);
      if (!existing.empty) {
        setGuestSeeded(true);
        return;
      }

      await setDoc(doc(db, 'patients', patientId), {
        id: patientId,
        displayName: 'Guest Demo',
        role: 'guest'
      }, { merge: true });

      const today = new Date();
      const seedPromises = Array.from({ length: 30 }, (_, index) => {
        const day = new Date(today);
        day.setDate(today.getDate() - (29 - index));
        const systolic = 116 + (index % 6);
        const diastolic = 72 + (index % 5);
        const pulse = 68 + (index % 8);
        const readingDate = new Date(`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}T08:${String((index * 7) % 60).padStart(2, '0')}:00+05:00`);
        const pulsePressure = systolic - diastolic;
        return addDoc(vitalsRef, {
          patientId,
          enteredBy: 'guest-seed',
          timestamp: Timestamp.fromDate(readingDate),
          recordedAt: new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).format(readingDate),
          recordedDate: new Intl.DateTimeFormat('en-PK', { timeZone: 'Asia/Karachi', year: 'numeric', month: 'long', day: 'numeric' }).format(readingDate),
          recordedTimezone: 'Asia/Karachi GMT+5',
          systolic,
          diastolic,
          pulse,
          spO2: 97 + (index % 2),
          pulsePressure,
          map: Number((diastolic + (pulsePressure / 3)).toFixed(2)),
          notes: 'Demo guest reading',
          source: 'guest-seed'
        });
      });

      await Promise.all(seedPromises);
      setGuestSeeded(true);
    };

    seedGuestReadings().catch((error) => console.error('Failed to seed guest readings', error));
  }, [user, accessProfile?.role, guestSeeded]);

  const handleAccessSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await verifyAccessId(accessId);
    setCurrentView('dashboard');
  };

  const handleGuestLogin = async () => {
    await verifyAccessId('guest');
    setCurrentView('dashboard');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div >
      </div >
    );
  }

  if (!accessProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-4">
        <div className="bg-surface-container-lowest p-8 rounded-2xl shadow-lg max-w-md w-full text-center">
          <h1 className="text-3xl font-bold text-primary mb-2">{APP_CONFIG.appName}</h1>
          <p className="text-on-surface-variant mb-8">
            Enter your private family access ID to view or add readings for {APP_CONFIG.focalPerson.nickname}, or use guest mode for a safe demo workspace.
          </p>
          
          {authError && (
            <div className="bg-error-container text-error p-4 rounded-xl mb-6 text-sm text-left">
              {authError}
            </div>
          )}

          <form onSubmit={handleAccessSubmit} className="space-y-4">
            <input
              value={accessId}
              onChange={(event) => setAccessId(event.target.value)}
              className="w-full h-14 px-5 bg-surface-container-high border-none rounded-full text-on-surface focus:ring-2 focus:ring-surface-tint outline-none text-center font-semibold"
              placeholder="Access ID"
              autoCapitalize="none"
              autoCorrect="off"
            />
            <button 
              type="submit"
              className="w-full bg-primary text-on-primary py-3 rounded-full font-bold hover:bg-primary-hover transition-colors shadow-md"
            >
              Enter App
            </button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px bg-surface-container-high flex-1"></div>
            <span className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">or</span>
            <div className="h-px bg-surface-container-high flex-1"></div>
          </div>

          <button
            type="button"
            onClick={handleGuestLogin}
            className="w-full bg-surface-container-high text-primary py-3 rounded-full font-bold hover:bg-surface-container-highest transition-colors"
          >
            Continue as Guest Demo
          </button>
          <p className="text-xs text-on-surface-variant mt-3">Guest demo data is separate from your focal person’s data and disappears when you log out.</p>

        </div >
      </div >
    );
  }

  return (
    <div className="bg-surface text-on-surface min-h-screen font-body overflow-x-hidden">
      <Sidebar currentView={currentView} onViewChange={setCurrentView} />
      <Topbar title={getTitle()} searchQuery={searchQuery} onSearchChange={setSearchQuery} />
      <main className="md:ml-72 pt-24 min-h-screen pb-20">
        {currentView === 'dashboard' && <Dashboard onViewChange={setCurrentView} searchQuery={searchQuery} />}
        {currentView === 'add' && <AddReading onViewChange={setCurrentView} />}
        {currentView === 'history' && <VitalHistory searchQuery={searchQuery} />}
        {currentView === 'trends' && <Trends />}
        {currentView === 'admin' && <Admin />}
      </main>
      <MobileNav currentView={currentView} onViewChange={setCurrentView} accessProfile={accessProfile} />
    </div >
  );
}
