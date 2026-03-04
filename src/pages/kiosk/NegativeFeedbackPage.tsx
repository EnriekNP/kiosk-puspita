import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { MessageSquare, Phone, Send } from 'lucide-react';

export default function NegativeFeedbackPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { transactionId, employeeId, rating } = location.state as { transactionId: string, employeeId: string, rating: number } || {};
  
  const [comment, setComment] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!transactionId || !employeeId) {
    setTimeout(() => navigate('/'), 0);
    return null;
  }

  const handleWhatsappChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, ''); // Remove all non-digits
    setWhatsapp(value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);

    try {
      const response = await fetch('/api/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionId,
          employeeId,
          rating,
          comment,
          whatsapp,
          deviceId: 'kiosk-01'
        })
      });

      if (response.ok) {
        navigate('/thank-you');
      } else {
        alert('Gagal mengirim masukan. Silakan coba lagi.');
        setSubmitting(false);
      }
    } catch (error) {
      console.error(error);
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full h-full flex items-center justify-center bg-slate-50 p-6">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100"
      >
        <div className="bg-brand-navy p-8 text-white text-center">
          <h1 className="text-3xl font-bold mb-2">Kami Mohon Maaf Atas Pengalaman Anda</h1>
          <p className="text-slate-300">Masukan Anda sangat berharga bagi kami untuk terus memperbaiki layanan Toko Mas Puspita.</p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-lg font-semibold text-brand-navy">
              <MessageSquare size={20} className="text-gold-accent" />
              Apa yang bisa kami tingkatkan?
            </label>
            <textarea
              required
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Ceritakan pengalaman Anda secara detail..."
              className="w-full h-40 p-4 rounded-2xl border-2 border-slate-100 focus:border-gold-accent focus:ring-0 outline-none transition-all resize-none text-lg"
            />
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-lg font-semibold text-brand-navy">
              <Phone size={20} className="text-gold-accent" />
              Nomor WhatsApp (Hanya Angka)
            </label>
            <p className="text-sm text-slate-500 mb-2">Tinggalkan nomor Anda agar tim kami dapat menghubungi Anda untuk memberikan kompensasi atau permohonan maaf secara personal.</p>
            <input
              type="tel"
              value={whatsapp}
              onChange={handleWhatsappChange}
              placeholder="Contoh: 08123456789"
              className="w-full p-4 rounded-2xl border-2 border-slate-100 focus:border-gold-accent focus:ring-0 outline-none transition-all text-lg"
            />
          </div>

          <div className="pt-4 flex gap-4">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex-1 py-4 px-6 rounded-2xl border-2 border-slate-100 text-slate-600 font-bold text-xl hover:bg-slate-50 transition-all"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-[2] py-4 px-6 rounded-2xl bg-brand-navy text-white font-bold text-xl hover:bg-brand-navy-dark shadow-lg hover:shadow-brand-navy/30 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting ? 'Mengirim...' : (
                <>
                  Kirim Masukan
                  <Send size={20} />
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
