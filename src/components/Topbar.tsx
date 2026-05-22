import { Search, LogOut } from 'lucide-react';
import { UserCircle } from 'lucide-react';
import { useAuth } from '../firebase';
import { APP_CONFIG } from '../config/appConfig';

export default function Topbar({ title, searchQuery, onSearchChange }: { title: string; searchQuery: string; onSearchChange: (value: string) => void }) {
  const { logOut, user, accessProfile } = useAuth();

  return (
    <header className="fixed top-0 right-0 left-0 md:left-72 h-20 bg-[#ffffff]/85 dark:bg-slate-900/85 backdrop-blur-md flex items-center justify-between px-4 sm:px-8 z-40 shadow-sm dark:shadow-none">
      <div className="hidden md:block text-xl font-bold text-[#181c1e] dark:text-slate-100">{title}</div>
      <div className="md:hidden text-xl font-bold text-[#006284] dark:text-sky-400">{APP_CONFIG.appName}</div>
      
      <div className="flex items-center gap-4 sm:gap-6">
        <div className="relative hidden sm:block">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-outline" size={20} />
          <input 
            className="pl-12 pr-6 py-2 bg-surface-container-high border-none rounded-full w-64 focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all outline-none" 
            placeholder="Search notes..." 
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>
        
        <div className="flex items-center gap-3 pl-3 sm:pl-4 border-l border-surface-container-high">
          <span className="text-on-surface font-medium hidden lg:block">{accessProfile?.name || user?.displayName || 'User'}</span>
          <div className="w-10 h-10 rounded-full overflow-hidden bg-surface-container-highest ring-2 ring-primary-fixed cursor-pointer flex items-center justify-center text-primary">
            {user?.photoURL ? (
              <img className="w-full h-full object-cover" alt="User profile" src={user.photoURL} />
            ) : (
              <UserCircle size={28} aria-label="User profile" />
            )}
          </div>
          <button 
            onClick={logOut}
            className="ml-1 sm:ml-2 hover:bg-[#f2f4f7] dark:hover:bg-slate-800 rounded-full p-2 transition-all text-on-surface-variant"
            title="Sign out"
          >
            <LogOut size={20} />
          </button>
        </div>
      </div>
    </header>
  );
}
