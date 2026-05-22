import { LayoutDashboard, PlusCircle, Activity, UserCircle, Shield } from 'lucide-react';
import { ViewState } from '../App';

interface MobileNavProps {
  currentView: ViewState;
  onViewChange: (view: ViewState) => void;
  accessProfile: any;
}

export default function MobileNav({ currentView, onViewChange, accessProfile }: MobileNavProps) {
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 h-20 bg-[#ffffff]/85 dark:bg-slate-900/85 backdrop-blur-md flex items-center justify-around px-4 z-50 border-t border-surface-container-high">
      <button 
        onClick={() => onViewChange('dashboard')}
        className={`flex flex-col items-center gap-1 ${currentView === 'dashboard' ? 'text-[#006284] dark:text-sky-400' : 'text-outline'}`}
      >
        <LayoutDashboard size={24} />
        <span className="text-xs font-bold">Dashboard</span>
      </button>
      <button 
        onClick={() => onViewChange('add')}
        className={`flex flex-col items-center gap-1 ${currentView === 'add' ? 'text-[#006284] dark:text-sky-400' : 'text-outline'}`}
      >
        <PlusCircle size={24} />
        <span className="text-xs font-medium">Add</span>
      </button>
      <button 
        onClick={() => onViewChange('trends')}
        className={`flex flex-col items-center gap-1 ${currentView === 'trends' ? 'text-[#006284] dark:text-sky-400' : 'text-outline'}`}
      >
        <Activity size={24} />
        <span className="text-xs font-medium">Trends</span>
      </button>
      {accessProfile?.role === 'admin' && (
        <button 
          onClick={() => onViewChange('admin')}
          className={`flex flex-col items-center gap-1 ${currentView === 'admin' ? 'text-[#006284] dark:text-sky-400' : 'text-outline'}`}
        >
          <Shield size={24} />
          <span className="text-xs font-medium">Admin</span>
        </button>
      )}
      <button 
        className="flex flex-col items-center gap-1 text-outline"
      >
        <UserCircle size={24} />
        <span className="text-xs font-medium">Profile</span>
      </button>
    </nav>
  );
}
