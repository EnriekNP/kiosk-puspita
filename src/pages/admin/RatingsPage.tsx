import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Download, Filter } from 'lucide-react';
import { adminFetch } from '@/lib/api';

export default function RatingsPage() {
  const [ratings, setRatings] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [filters, setFilters] = useState({
    employeeId: '',
    startDate: '',
    endDate: ''
  });

  useEffect(() => {
    fetchEmployees();
    fetchRatings();
  }, []);

  useEffect(() => {
    fetchRatings();
  }, [filters]);

  const fetchEmployees = async () => {
    const res = await adminFetch('/api/admin/employees');
    const data = await res.json();
    setEmployees(data);
  };

  const fetchRatings = async () => {
    const params = new URLSearchParams();
    if (filters.employeeId) params.append('employeeId', filters.employeeId);
    if (filters.startDate) params.append('startDate', filters.startDate);
    if (filters.endDate) params.append('endDate', filters.endDate);

    const res = await adminFetch(`/api/admin/ratings?${params.toString()}`);
    const data = await res.json();
    setRatings(data);
  };

  const handleExport = () => {
    const headers = ['Date', 'Employee', 'Rating', 'Device ID', 'Invoice Number', 'Comment', 'WhatsApp'];
    const csvContent = [
      headers.join(','),
      ...ratings.map(r => [
        `"${format(new Date(r.rated_at), 'yyyy-MM-dd HH:mm:ss')}"`,
        `"${r.employee_name}"`,
        r.rating_value,
        `"${r.device_id}"`,
        `"${r.transaction_code || ''}"`,
        `"${r.comment || ''}"`,
        `"${r.whatsapp || ''}"`
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `ratings_export_${format(new Date(), 'yyyyMMdd')}.csv`;
    link.click();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <h1 className="text-3xl font-bold text-brand-navy">Log Penilaian</h1>
        <button 
          onClick={handleExport}
          className="bg-green-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-green-700"
        >
          <Download size={20} />
          Ekspor CSV
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-sm font-medium text-gray-700 mb-1">Karyawan</label>
          <select 
            className="w-full p-2 border rounded-lg"
            value={filters.employeeId}
            onChange={e => setFilters({...filters, employeeId: e.target.value})}
          >
            <option value="">Semua Karyawan</option>
            {employees.map(emp => (
              <option key={emp.id} value={emp.id}>{emp.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tanggal Mulai</label>
          <input 
            type="date" 
            className="p-2 border rounded-lg"
            value={filters.startDate}
            onChange={e => setFilters({...filters, startDate: e.target.value})}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tanggal Selesai</label>
          <input 
            type="date" 
            className="p-2 border rounded-lg"
            value={filters.endDate}
            onChange={e => setFilters({...filters, endDate: e.target.value})}
          />
        </div>
        <button 
          onClick={() => setFilters({ employeeId: '', startDate: '', endDate: '' })}
          className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg"
        >
          Reset
        </button>
      </div>
      
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-700 uppercase text-xs">
            <tr>
              <th className="px-6 py-4">Tanggal</th>
              <th className="px-6 py-4">Karyawan</th>
              <th className="px-6 py-4">Rating</th>
              <th className="px-6 py-4">Invoice</th>
              <th className="px-6 py-4">Komentar</th>
              <th className="px-6 py-4">WhatsApp</th>
              <th className="px-6 py-4">Perangkat</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {ratings.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-8 text-center text-gray-500">
                  Tidak ada penilaian ditemukan
                </td>
              </tr>
            ) : (
              ratings.map((rating) => (
                <tr key={rating.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-gray-500">
                    {format(new Date(rating.rated_at), 'dd MMM yyyy HH:mm')}
                  </td>
                  <td className="px-6 py-4 font-medium text-gray-900">{rating.employee_name}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-brand-navy">{rating.rating_value}</span>
                      <span className="material-symbols-outlined text-gold-primary text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-gray-500 font-mono text-xs">{rating.transaction_code}</td>
                  <td className="px-6 py-4 text-gray-500 max-w-[200px] truncate" title={rating.comment}>
                    {rating.comment || '-'}
                  </td>
                  <td className="px-6 py-4 text-gray-500">{rating.whatsapp || '-'}</td>
                  <td className="px-6 py-4 text-gray-500">{rating.device_id}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
