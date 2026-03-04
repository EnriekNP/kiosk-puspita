import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { LayoutDashboard, Users, Star, LogOut, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function AdminLayout() {
  const { logout, user } = useAuth();
  const { settings } = useSettings();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  const navItems = [
    { path: '/admin', icon: LayoutDashboard, label: 'Dashboard', roles: ['admin', 'user'] },
    { path: '/admin/employees', icon: Users, label: 'Karyawan', roles: ['admin', 'user'] },
    { path: '/admin/ratings', icon: Star, label: 'Log Penilaian', roles: ['admin'] },
    { path: '/admin/settings', icon: Settings, label: 'Pengaturan', roles: ['admin'] },
  ];

  const filteredNavItems = navItems.filter(item => item.roles.includes(user?.role || 'user'));

  return (
    <div className="flex h-screen bg-gray-100 font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-brand-navy text-white flex flex-col">
        <div className="p-6 border-b border-brand-navy-dark flex flex-col items-center text-center">
          <img src={settings.app_logo_url} alt="Logo" className="w-40 h-auto mb-4" />
          <h1 className="text-xl font-bold text-gold-primary">
            {user?.role === 'admin' ? 'Panel Admin' : 'Panel Karyawan'}
          </h1>
          <p className="text-xs text-slate-300 mt-1">{settings.app_name}</p>
        </div>
        
        <nav className="flex-1 p-4 space-y-2">
          {filteredNavItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "flex items-center gap-3 px-4 py-3 rounded-lg transition-colors",
                location.pathname === item.path 
                  ? "bg-gold-primary text-brand-navy font-medium" 
                  : "text-slate-300 hover:bg-brand-navy-dark hover:text-white"
              )}
            >
              <item.icon size={20} />
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="p-4 border-t border-brand-navy-dark">
          <button 
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-3 w-full text-slate-300 hover:text-white hover:bg-brand-navy-dark rounded-lg transition-colors"
          >
            <LogOut size={20} />
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <div className="p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}