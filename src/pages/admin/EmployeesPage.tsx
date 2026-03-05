import { useEffect, useState, useRef } from 'react';
import { Plus, Search, QrCode, Printer, Trash2, FileUp } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useReactToPrint } from 'react-to-print';
import { useAuth } from '@/context/AuthContext';
import * as XLSX from 'xlsx';
import { adminFetch } from '@/lib/api';

export default function EmployeesPage() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<any>(null);
  const [generatedToken, setGeneratedToken] = useState<any>(null);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const componentRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isAdmin = user?.role === 'admin';

  const handlePrint = useReactToPrint({
    contentRef: componentRef,
  });
  
  // Form state
  const [formData, setFormData] = useState({
    name: '',
    employee_id: '',
    job_title: '',
    photo_url: '',
    join_date: ''
  });

  useEffect(() => {
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    const res = await adminFetch('/api/admin/employees');
    const data = await res.json();
    setEmployees(data);
  };

  const filteredEmployees = employees.filter(emp => 
    emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    emp.employee_id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleDeleteEmployee = async (id: string) => {
    if (!confirm('Apakah Anda yakin ingin menghapus karyawan ini? Data penilaian terkait mungkin akan hilang.')) return;
    
    try {
      const res = await adminFetch(`/api/admin/employees/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchEmployees();
      } else {
        alert('Gagal menghapus karyawan');
      }
    } catch (error) {
      alert('Error deleting employee');
    }
  };

  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('photo', file);

    try {
      const res = await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        setFormData(prev => ({ ...prev, photo_url: data.url }));
      } else {
        alert('Upload failed');
      }
    } catch (error) {
      console.error('Upload error:', error);
      alert('Upload error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setIsSaving(true);

    try {
      const res = selectedEmployee
        ? await adminFetch(`/api/admin/employees/${selectedEmployee.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...formData, is_active: selectedEmployee.is_active })
          })
        : await adminFetch('/api/admin/employees', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(formData)
          });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(payload.message || 'Gagal menyimpan data karyawan.');
        return;
      }

      setShowModal(false);
      setSelectedEmployee(null);
      setFormData({ name: '', employee_id: '', job_title: '', photo_url: '', join_date: '' });
      fetchEmployees();
    } catch {
      setFormError('Terjadi kesalahan koneksi.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (emp: any) => {
    setFormError('');
    setSelectedEmployee(emp);
    setFormData({
      name: emp.name,
      employee_id: emp.employee_id,
      job_title: emp.job_title,
      photo_url: emp.photo_url,
      join_date: emp.join_date || ''
    });
    setShowModal(true);
  };

  const handleToggleActive = async (emp: any) => {
    await adminFetch(`/api/admin/employees/${emp.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...emp, is_active: !emp.is_active })
    });
    fetchEmployees();
  };

  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary', cellDates: true });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];

        // Row 1: Info banner (ignore)
        // Row 2: Column headers (ignore)
        // Data starts from row 3 (index 2)
        const employeesToUpload = data.slice(2).map((row: any[]) => {
          let joinDate = row[3]; // Column D: Tanggal Bergabung
          
          // Handle Excel date objects or numbers
          if (joinDate instanceof Date) {
            const d = joinDate;
            const day = String(d.getDate()).padStart(2, '0');
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const year = d.getFullYear();
            joinDate = `${day}/${month}/${year}`;
          }

          return {
            name: row[1], // Column B: Nama Karyawan
            employee_id: row[2], // Column C: ID Karyawan
            join_date: joinDate ? String(joinDate) : null,
            job_title: 'Salesperson' // Default job title
          };
        }).filter(emp => emp.name && emp.employee_id);

        if (employeesToUpload.length === 0) {
          alert('Tidak ada data karyawan yang valid ditemukan di baris 3 ke bawah.');
          return;
        }

        const res = await adminFetch('/api/admin/employees/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ employees: employeesToUpload })
        });
        
        const result = await res.json();
        if (result.success) {
          alert(`Berhasil mengunggah ${result.count} data karyawan.`);
          fetchEmployees();
        } else {
          alert(result.error || 'Gagal mengunggah data.');
        }
      } catch (error) {
        console.error('Bulk upload error:', error);
        alert('Terjadi kesalahan saat memproses file Excel.');
      }
    };
    reader.readAsBinaryString(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerateToken = async (employeeId: string) => {
    // Reset state before showing modal
    setGeneratedToken(null);
    setInvoiceNumber('');
    setSelectedEmployee(employees.find(e => e.id === employeeId));
    setShowQRModal(true);
  };

  const submitGenerateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    
    try {
      const res = await adminFetch('/api/admin/generate-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          employeeId: selectedEmployee.id,
          invoiceNumber: invoiceNumber || undefined 
        })
      });
      
      const data = await res.json();
      
      if (data.error) {
        alert(data.error);
      } else {
        setGeneratedToken(data);
      }
    } catch (error) {
      alert('Gagal membuat token');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-brand-navy">Karyawan</h1>
        {isAdmin && (
          <div className="flex gap-2">
            <input 
              type="file"
              ref={fileInputRef}
              onChange={handleBulkUpload}
              accept=".xlsx, .xls"
              className="hidden"
            />
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="bg-white text-brand-navy border border-brand-navy px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-gray-50"
            >
              <FileUp size={20} />
              Bulk Upload
            </button>
            <button 
              onClick={() => setShowModal(true)}
              className="bg-brand-navy text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-brand-navy-dark"
            >
              <Plus size={20} />
              Tambah Karyawan
            </button>
          </div>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
        <input 
          type="text"
          placeholder="Cari nama atau ID karyawan..."
          className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-brand-navy focus:border-transparent outline-none"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
        />
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-700 uppercase text-xs">
            <tr>
              <th className="px-6 py-4">Karyawan</th>
              <th className="px-6 py-4">ID</th>
              <th className="px-6 py-4">Jabatan</th>
              <th className="px-6 py-4">Tgl Bergabung</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredEmployees.map((emp) => (
              <tr key={emp.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 flex items-center gap-3">
                  <img src={emp.photo_url} alt="" className="w-10 h-10 rounded-full object-cover" />
                  <span className="font-medium text-gray-900">{emp.name}</span>
                </td>
                <td className="px-6 py-4 text-gray-500">{emp.employee_id}</td>
                <td className="px-6 py-4 text-gray-500">{emp.job_title}</td>
                <td className="px-6 py-4 text-gray-500">{emp.join_date || '-'}</td>
                <td className="px-6 py-4">
                  {isAdmin ? (
                    <button 
                      onClick={() => handleToggleActive(emp)}
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        emp.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {emp.is_active ? 'Aktif' : 'Nonaktif'}
                    </button>
                  ) : (
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      emp.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                    }`}>
                      {emp.is_active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  )}
                </td>
                <td className="px-6 py-4 text-right flex items-center justify-end gap-3">
                  {isAdmin && (
                    <>
                      <button 
                        onClick={() => handleEdit(emp)}
                        className="text-gray-600 hover:text-brand-navy"
                      >
                        Ubah
                      </button>
                      <button 
                        onClick={() => handleDeleteEmployee(emp.id)}
                        className="text-red-500 hover:text-red-700"
                        title="Hapus Karyawan"
                      >
                        <Trash2 size={18} />
                      </button>
                    </>
                  )}
                  <button 
                    onClick={() => handleGenerateToken(emp.id)}
                    className="text-brand-navy hover:text-gold-primary font-medium text-sm flex items-center gap-1"
                  >
                    <QrCode size={16} />
                    QR
                  </button>
                </td>
              </tr>
            ))}
            {filteredEmployees.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                  Tidak ada karyawan ditemukan
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add Employee Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-8 rounded-xl w-full max-w-md">
            <h2 className="text-xl font-bold mb-6">{selectedEmployee ? 'Ubah Karyawan' : 'Tambah Karyawan Baru'}</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <input 
                placeholder="Nama Lengkap" 
                className="w-full p-2 border rounded"
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
                required
              />
              <input 
                placeholder="ID Karyawan (contoh: SP-8821)" 
                className="w-full p-2 border rounded"
                value={formData.employee_id}
                onChange={e => setFormData({...formData, employee_id: e.target.value})}
                required
              />
              <input 
                placeholder="Jabatan" 
                className="w-full p-2 border rounded"
                value={formData.job_title}
                onChange={e => setFormData({...formData, job_title: e.target.value})}
                required
              />
              <div className="space-y-1">
                <label className="text-xs font-medium text-gray-500">Tanggal Bergabung (DD/MM/YYYY)</label>
                <input 
                  placeholder="DD/MM/YYYY" 
                  className="w-full p-2 border rounded"
                  value={formData.join_date}
                  onChange={e => setFormData({...formData, join_date: e.target.value})}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Foto</label>
                <div className="flex items-center gap-4">
                  {formData.photo_url && (
                    <img src={formData.photo_url} alt="Preview" className="w-16 h-16 rounded-full object-cover border" />
                  )}
                  <div className="flex-1">
                    <input 
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-brand-navy/10 file:text-brand-navy hover:file:bg-brand-navy/20"
                    />
                    {uploading && <p className="text-xs text-blue-600 mt-1">Mengunggah...</p>}
                  </div>
                </div>
                <input 
                  type="hidden" 
                  value={formData.photo_url}
                  required
                />
              </div>
              <div className="flex justify-end gap-2 mt-6">
                <button 
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded"
                >
                  Batal
                </button>
                <button 
                  type="submit"
                  className="px-4 py-2 bg-brand-navy text-white rounded hover:bg-brand-navy-dark"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {showQRModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white p-8 rounded-xl w-full max-w-sm text-center">
            {!generatedToken ? (
              <form onSubmit={submitGenerateToken} className="space-y-4">
                <h2 className="text-xl font-bold mb-2">Buat QR Code</h2>
                <p className="text-sm text-gray-500 mb-4">
                  Masukkan Nomor Invoice untuk melacak transaksi. Kosongkan untuk membuat kode acak.
                </p>
                <input 
                  placeholder="Nomor Invoice (Opsional)" 
                  className="w-full p-3 border rounded-lg text-center font-mono uppercase"
                  value={invoiceNumber}
                  onChange={e => setInvoiceNumber(e.target.value)}
                  autoFocus
                />
                <div className="flex gap-3 mt-6">
                  <button 
                    type="button"
                    onClick={() => setShowQRModal(false)}
                    className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded hover:bg-gray-50"
                  >
                    Batal
                  </button>
                  <button 
                    type="submit"
                    disabled={isGenerating}
                    className="flex-1 px-4 py-2 bg-brand-navy text-white rounded hover:bg-brand-navy-dark disabled:opacity-50"
                  >
                    {isGenerating ? 'Memproses...' : 'Buat QR'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div ref={componentRef} className="p-4 bg-white">
                  <h2 className="text-xl font-bold mb-4">Pindai untuk Menilai</h2>
                  <div className="flex justify-center mb-4">
                    <QRCodeSVG 
                      value={generatedToken.token} 
                      size={200}
                      level="H"
                      includeMargin={true}
                    />
                  </div>
                  <div className="bg-gray-100 p-2 rounded-lg mb-2 break-all font-mono text-lg font-bold tracking-wider uppercase">
                    {generatedToken.token}
                  </div>
                  <p className="text-sm text-gray-500">
                    Kode ini kadaluarsa pada {new Date(generatedToken.expiresAt).toLocaleTimeString()}
                  </p>
                </div>
                
                <div className="flex gap-3 mt-6">
                  <button 
                    onClick={() => setShowQRModal(false)}
                    className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded hover:bg-gray-50"
                  >
                    Tutup
                  </button>
                  <button 
                    onClick={() => handlePrint()}
                    className="flex-1 px-4 py-2 bg-brand-navy text-white rounded hover:bg-brand-navy-dark flex items-center justify-center gap-2"
                  >
                    <Printer size={18} />
                    Cetak
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
