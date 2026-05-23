import { FormEvent, useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import Dashboard from './views/Dashboard';
import AddReading from './views/AddReading';
import VitalHistory from './views/VitalHistory';
import Trends from './views/Trends';
import Admin from './views/Admin';
import MobileNav from './components/MobileNav';
import { APP_CONFIG } from './config/appConfig';
import { useAuth } from './firebase';

export type ViewState = 'dashboard' | 'add' | 'history' | 'trends' | 'admin';

export default function App() {
  const [currentView, setCurrentView] = useState<ViewState>('dashboard');
  const [accessId, setAccessId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const { accessProfile, loading, authError, verifyAccessId } = useAuth();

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
    }
  }, [accessProfile]);

  const handleAccessSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await verifyAccessId(accessId);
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
            Enter your private family access ID to view or add readings for {APP_CONFIG.focalPerson.nickname}.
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
