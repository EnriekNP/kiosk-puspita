import { useState, useEffect } from 'react';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import { Save, RefreshCw, Plus, Trash2, Shield, Key } from 'lucide-react';
import { adminFetch } from '@/lib/api';

export default function SettingsPage() {
  const { settings, updateSettings } = useSettings();
  const { user } = useAuth();
  const [formData, setFormData] = useState({
    app_name: '',
    app_logo_url: '',
    kiosk_welcome_text: '',
    kiosk_instruction_text: ''
  });
  
  // User Management State
  const [users, setUsers] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [showUserModal, setShowUserModal] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'user', employeeId: '' });
  
  // Change Password State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordData, setPasswordData] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });

  useEffect(() => {
    if (settings) {
      setFormData({
        app_name: settings.app_name || '',
        app_logo_url: settings.app_logo_url || '',
        kiosk_welcome_text: settings.kiosk_welcome_text || '',
        kiosk_instruction_text: settings.kiosk_instruction_text || ''
      });
    }
    if (user?.role === 'admin') {
      fetchUsers();
      fetchEmployees();
    }
  }, [settings, user]);

  const fetchUsers = async () => {
    try {
      const res = await adminFetch('/api/admin/users');
      const data = await res.json();
      setUsers(data);
    } catch (error) {
      console.error('Failed to fetch users');
    }
  };

  const fetchEmployees = async () => {
    try {
      const res = await adminFetch('/api/admin/employees');
      const data = await res.json();
      setEmployees(data);
    } catch (error) {
      console.error('Failed to fetch employees');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (user?.role !== 'admin') return;
    await updateSettings(formData);
    alert('Pengaturan berhasil disimpan!');
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (user?.role !== 'admin') return;
    try {
      const res = await adminFetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newUser)
      });
      if (res.ok) {
        setShowUserModal(false);
        setNewUser({ username: '', password: '', role: 'user', employeeId: '' });
        fetchUsers();
        alert('User berhasil ditambahkan');
      } else {
        alert('Gagal menambahkan user');
      }
    } catch (error) {
      alert('Error adding user');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      alert('Password tidak cocok');
      return;
    }
    
    try {
      const res = await adminFetch('/api/admin/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: passwordData.currentPassword,
          newPassword: passwordData.newPassword
        })
      });
      
      if (res.ok) {
        setShowPasswordModal(false);
        setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
        alert('Password berhasil diubah');
      } else {
        const data = await res.json();
        alert(data.message || 'Gagal mengubah password');
      }
    } catch (error) {
      alert('Error changing password');
    }
  };

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-brand-navy">Pengaturan</h1>

      {/* App Settings (Admin Only) */}
      {user?.role === 'admin' && (
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-xl font-bold mb-6 text-gray-800">Tampilan Aplikasi</h2>
          <form onSubmit={handleSaveSettings} className="space-y-4 max-w-2xl">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nama Aplikasi</label>
              <input 
                className="w-full p-2 border rounded-lg"
                value={formData.app_name}
                onChange={e => setFormData({...formData, app_name: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">URL Logo</label>
              <input 
                className="w-full p-2 border rounded-lg"
                value={formData.app_logo_url}
                onChange={e => setFormData({...formData, app_logo_url: e.target.value})}
              />
              {formData.app_logo_url && (
                <img src={formData.app_logo_url} alt="Preview" className="mt-2 h-12 object-contain" />
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Teks Sambutan Kiosk</label>
              <input 
                className="w-full p-2 border rounded-lg"
                value={formData.kiosk_welcome_text}
                onChange={e => setFormData({...formData, kiosk_welcome_text: e.target.value})}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Teks Instruksi Kiosk</label>
              <input 
                className="w-full p-2 border rounded-lg"
                value={formData.kiosk_instruction_text}
                onChange={e => setFormData({...formData, kiosk_instruction_text: e.target.value})}
              />
            </div>
            <button 
              type="submit"
              className="bg-brand-navy text-white px-6 py-2 rounded-lg flex items-center gap-2 hover:bg-brand-navy-dark"
            >
              <Save size={20} />
              Simpan Perubahan
            </button>
          </form>
        </div>
      )}

      {/* Account Settings */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
        <h2 className="text-xl font-bold mb-6 text-gray-800">Akun Saya</h2>
        <div className="flex items-center justify-between max-w-2xl">
          <div>
            <p className="font-medium text-gray-900">Username: {user?.username}</p>
            <p className="text-sm text-gray-500">Role: {user?.role}</p>
          </div>
          <button 
            onClick={() => setShowPasswordModal(true)}
            className="text-brand-navy hover:underline flex items-center gap-2"
          >
            <Key size={16} />
            Ubah Password
          </button>
        </div>
      </div>

      {/* User Management (Admin Only) */}
      {user?.role === 'admin' && (
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-bold text-gray-800">Manajemen User Dashboard</h2>
            <button 
              onClick={() => setShowUserModal(true)}
              className="bg-green-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-green-700 text-sm"
            >
              <Plus size={16} />
              Tambah User
            </button>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-700 uppercase text-xs">
                <tr>
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Dibuat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-medium">{u.username}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs ${u.role === 'admin' ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-800'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {new Date(u.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showUserModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-xl w-full max-w-sm">
            <h3 className="text-lg font-bold mb-4">Tambah User Baru</h3>
            <form onSubmit={handleAddUser} className="space-y-4">
              <input 
                placeholder="Username" 
                className="w-full p-2 border rounded"
                value={newUser.username}
                onChange={e => setNewUser({...newUser, username: e.target.value})}
                required
              />
              <input 
                type="password"
                placeholder="Password" 
                className="w-full p-2 border rounded"
                value={newUser.password}
                onChange={e => setNewUser({...newUser, password: e.target.value})}
                required
              />
              <select 
                className="w-full p-2 border rounded"
                value={newUser.role}
                onChange={e => setNewUser({...newUser, role: e.target.value as any})}
              >
                <option value="user">User (Karyawan)</option>
                <option value="admin">Admin (Full Access)</option>
              </select>
              {newUser.role === 'user' && (
                <select 
                  className="w-full p-2 border rounded"
                  value={newUser.employeeId}
                  onChange={e => setNewUser({...newUser, employeeId: e.target.value})}
                  required
                >
                  <option value="">Pilih Profil Karyawan</option>
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>{emp.name} ({emp.employee_id})</option>
                  ))}
                </select>
              )}
              <div className="flex justify-end gap-2 mt-4">
                <button type="button" onClick={() => setShowUserModal(false)} className="px-4 py-2 text-gray-600">Batal</button>
                <button type="submit" className="px-4 py-2 bg-brand-navy text-white rounded">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-xl w-full max-w-sm">
            <h3 className="text-lg font-bold mb-4">Ubah Password</h3>
            <form onSubmit={handleChangePassword} className="space-y-4">
              <input 
                type="password"
                placeholder="Password Saat Ini"
                className="w-full p-2 border rounded"
                value={passwordData.currentPassword}
                onChange={e => setPasswordData({...passwordData, currentPassword: e.target.value})}
                required
              />
              <input 
                type="password"
                placeholder="Password Baru" 
                className="w-full p-2 border rounded"
                value={passwordData.newPassword}
                onChange={e => setPasswordData({...passwordData, newPassword: e.target.value})}
                required
              />
              <input 
                type="password"
                placeholder="Konfirmasi Password" 
                className="w-full p-2 border rounded"
                value={passwordData.confirmPassword}
                onChange={e => setPasswordData({...passwordData, confirmPassword: e.target.value})}
                required
              />
              <div className="flex justify-end gap-2 mt-4">
                <button type="button" onClick={() => setShowPasswordModal(false)} className="px-4 py-2 text-gray-600">Batal</button>
                <button type="submit" className="px-4 py-2 bg-brand-navy text-white rounded">Ubah</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
