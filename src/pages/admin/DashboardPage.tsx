import { useEffect, useState } from 'react';
import { 
  Users, 
  Star, 
  Activity, 
  Filter,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Cell
} from 'recharts';
import { adminFetch } from '@/lib/api';

interface DashboardStats {
  totalRatings: number;
  averageRating: number;
  activeEmployees: number;
  distribution: { rating_value: number; count: number }[];
  employeeStats: { name: string; count: number; avg: number }[];
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  
  // Filter State
  const [sortConfig, setSortConfig] = useState<{ key: 'name' | 'count' | 'avg', direction: 'asc' | 'desc' }>({
    key: 'avg',
    direction: 'desc'
  });

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await adminFetch('/api/admin/stats');
      const data = await response.json();
      setStats(data);
    } catch (error) {
      console.error('Failed to fetch stats', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (key: 'name' | 'count' | 'avg') => {
    setSortConfig(current => ({
      key,
      direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc'
    }));
  };

  const getSortedPerformance = () => {
    if (!stats?.employeeStats) return [];
    
    return [...stats.employeeStats].sort((a, b) => {
      const aValue = a[sortConfig.key];
      const bValue = b[sortConfig.key];
      
      if (typeof aValue === 'string' && typeof bValue === 'string') {
        return sortConfig.direction === 'asc' 
          ? aValue.localeCompare(bValue) 
          : bValue.localeCompare(aValue);
      }
      
      if (typeof aValue === 'number' && typeof bValue === 'number') {
        return sortConfig.direction === 'asc' 
          ? aValue - bValue 
          : bValue - aValue;
      }
      
      return 0;
    });
  };

  if (loading) return <div className="p-8">Memuat data...</div>;
  if (!stats) return <div className="p-8">Gagal memuat data</div>;

  const sortedPerformance = getSortedPerformance();

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-brand-navy">Ikhtisar Dashboard</h1>
      </div>
      
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
            <Activity size={24} />
          </div>
          <div>
            <p className="text-sm text-gray-500">Total Penilaian</p>
            <p className="text-2xl font-bold text-gray-900">{stats.totalRatings}</p>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-yellow-50 text-yellow-600 rounded-lg">
            <Star size={24} />
          </div>
          <div>
            <p className="text-sm text-gray-500">Rata-rata Rating</p>
            <p className="text-2xl font-bold text-gray-900">{Number(stats.averageRating).toFixed(1)}</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4">
          <div className="p-3 bg-green-50 text-green-600 rounded-lg">
            <Users size={24} />
          </div>
          <div>
            <p className="text-sm text-gray-500">Karyawan Aktif</p>
            <p className="text-2xl font-bold text-gray-900">{stats.employeeStats?.length || 0}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Rating Distribution Chart */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-lg font-bold text-gray-800 mb-6">Distribusi Rating</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.distribution}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="rating_value" />
                <YAxis allowDecimals={false} />
                <Tooltip 
                  cursor={{ fill: 'transparent' }}
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {stats.distribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.rating_value >= 4 ? '#E6B325' : '#1B2A4A'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Employee Performance Table */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-lg font-bold text-gray-800">Performa Karyawan</h2>
            <div className="text-xs text-gray-500 flex items-center gap-1">
              <Filter size={12} />
              Klik header untuk mengurutkan
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-700 uppercase text-xs">
                <tr>
                  <th 
                    className="px-4 py-3 cursor-pointer hover:bg-gray-100 transition-colors group"
                    onClick={() => handleSort('name')}
                  >
                    <div className="flex items-center gap-1">
                      NAMA
                      {sortConfig.key === 'name' && (
                        sortConfig.direction === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-4 py-3 text-center cursor-pointer hover:bg-gray-100 transition-colors group"
                    onClick={() => handleSort('count')}
                  >
                    <div className="flex items-center justify-center gap-1">
                      TOTAL REVIEW
                      {sortConfig.key === 'count' && (
                        sortConfig.direction === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-4 py-3 text-right cursor-pointer hover:bg-gray-100 transition-colors group"
                    onClick={() => handleSort('avg')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      SKOR RATA-RATA
                      {sortConfig.key === 'avg' && (
                        sortConfig.direction === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                      )}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sortedPerformance.map((emp, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{emp.name}</td>
                    <td className="px-4 py-3 text-center text-gray-600 font-mono">
                      {emp.count}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                        emp.avg >= 4.5 ? 'bg-green-100 text-green-800' :
                        emp.avg >= 3.0 ? 'bg-yellow-100 text-yellow-800' :
                        'bg-red-100 text-red-800'
                      }`}>
                        {Number(emp.avg).toFixed(1)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
