import { LayoutDashboard, PlusCircle, History, Activity, Settings, HelpCircle, Shield } from 'lucide-react';
import { ViewState } from '../App';
import { useAuth } from '../firebase';
import { APP_CONFIG } from '../config/appConfig';

interface SidebarProps {
  currentView: ViewState;
  onViewChange: (view: ViewState) => void;
}

export default function Sidebar({ currentView, onViewChange }: SidebarProps) {
  const { accessProfile } = useAuth();
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'add', label: 'Add Reading', icon: PlusCircle },
    { id: 'history', label: 'Vital History', icon: History },
    { id: 'trends', label: 'Trends', icon: Activity },
    ...(accessProfile?.role === 'admin' ? [{ id: 'admin' as const, label: 'Admin', icon: Shield }] : []),
  ] as const;

  return (
    <aside className="h-screen w-72 fixed left-0 top-0 bg-[#f7f9fd] dark:bg-slate-900 flex-col py-4 z-50 hidden md:flex border-r border-surface-container-high">
      <div className="text-2xl font-bold text-[#006284] dark:text-sky-400 px-6 py-8">
        {APP_CONFIG.appName}
        <p className="text-sm font-normal text-on-surface-variant opacity-70">Vitals Monitor</p>
      </div>
      
      <nav className="flex-1 space-y-1 px-4">
        {navItems.map((item) => {
          const isActive = currentView === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onViewChange(item.id)}
              className={`w-full flex items-center gap-4 px-6 py-4 rounded-xl transition-all ${
                isActive 
                  ? 'text-[#006284] dark:text-sky-300 font-bold bg-[#f2f4f7] dark:bg-slate-800' 
                  : 'text-[#181c1e] dark:text-slate-400 hover:bg-[#e6e8eb] dark:hover:bg-slate-800/80'
              }`}
            >
              <Icon className={isActive ? 'text-[#006284] dark:text-sky-300' : ''} size={24} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-surface-container-high pt-4 space-y-1 px-4 mt-auto">
        <button className="w-full flex items-center gap-4 px-6 py-4 text-[#181c1e] dark:text-slate-400 hover:bg-[#e6e8eb] dark:hover:bg-slate-800/80 transition-colors rounded-xl">
          <Settings size={24} />
          <span>Settings</span>
        </button>
        <button className="w-full flex items-center gap-4 px-6 py-4 text-[#181c1e] dark:text-slate-400 hover:bg-[#e6e8eb] dark:hover:bg-slate-800/80 transition-colors rounded-xl">
          <HelpCircle size={24} />
          <span>Support</span>
        </button>
      </div>
    </aside>
  );
}
