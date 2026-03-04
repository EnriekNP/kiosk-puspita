import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';

interface Employee {
  id: string;
  name: string;
  employeeId: string;
  jobTitle: string;
  photoUrl: string;
}

export default function RatingPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { transactionId, employee } = location.state as { transactionId: string, employee: Employee } || {};
  const [submitting, setSubmitting] = useState(false);

  if (!transactionId || !employee) {
    // Redirect back if no state (e.g. refresh)
    setTimeout(() => navigate('/'), 0);
    return null;
  }

  const handleRate = async (rating: number) => {
    if (submitting) return;

    // If rating is 1 or 2, redirect to feedback page instead of submitting immediately
    if (rating <= 2) {
      navigate('/feedback', { 
        state: { 
          transactionId, 
          employeeId: employee.id,
          rating 
        } 
      });
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch('/api/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionId,
          employeeId: employee.id,
          rating,
          deviceId: 'kiosk-01'
        })
      });

      if (response.ok) {
        navigate('/thank-you');
      } else {
        alert('Gagal mengirim penilaian. Silakan coba lagi.');
        setSubmitting(false);
      }
    } catch (error) {
      console.error(error);
      setSubmitting(false);
    }
  };

  const ratings = [
    { value: 5, label: 'Sangat Baik', stars: 5 },
    { value: 4, label: 'Baik', stars: 4 },
    { value: 3, label: 'Cukup', stars: 3 },
    { value: 2, label: 'Buruk', stars: 2 },
    { value: 1, label: 'Sangat Buruk', stars: 1 },
  ];

  return (
    <div className="w-full h-full grid grid-cols-1 lg:grid-cols-2 gap-0 overflow-auto lg:overflow-hidden">
      {/* Left: Employee Info */}
      <div className="relative min-h-[50vh] lg:h-full flex flex-col items-center justify-center p-8 lg:p-12 bg-white border-b lg:border-b-0 lg:border-r border-slate-100 shadow-[20px_0_40px_-10px_rgba(0,0,0,0.05)] z-10">
        <div className="flex flex-col items-center space-y-6 lg:space-y-8 w-full max-w-md">
          <motion.div 
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="relative group"
          >
            <div className="absolute -inset-1 bg-gradient-to-br from-brand-navy to-gold-accent rounded-full blur opacity-25"></div>
            <div className="w-56 h-56 lg:w-72 lg:h-72 xl:w-80 xl:h-80 rounded-full overflow-hidden border-[6px] border-white shadow-2xl relative z-10 ring-4 ring-brand-navy/10">
              <img 
                src={employee.photoUrl} 
                alt={employee.name} 
                className="w-full h-full object-cover"
              />
            </div>
          </motion.div>

          <div className="text-center space-y-1">
            <h2 className="text-4xl lg:text-5xl font-bold text-brand-navy tracking-tight">{employee.name}</h2>
            <div className="h-1 w-24 bg-gold-accent mx-auto my-3 rounded-full"></div>
            <p className="text-2xl font-semibold text-brand-navy/80">ID: {employee.employeeId}</p>
            <p className="text-xl text-slate-500 font-medium uppercase tracking-wide pt-1">{employee.jobTitle}</p>
          </div>
        </div>
      </div>

      {/* Right: Rating Buttons */}
      <div className="h-full flex flex-col justify-center bg-slate-50/50 p-6 lg:p-10 xl:p-16">
        <div className="w-full max-w-2xl mx-auto flex flex-col h-full justify-center">
          <div className="mb-6 lg:mb-10 text-center">
            <h1 className="text-3xl lg:text-4xl xl:text-5xl font-bold text-brand-navy leading-tight mb-2">
              Bagaimana Pengalaman Anda?
            </h1>
            <p className="text-lg lg:text-xl text-slate-500">Pilih penilaian Anda untuk layanan hari ini</p>
          </div>

          <div className="flex flex-col gap-3 lg:gap-4 w-full flex-grow justify-center max-h-[600px]">
            {ratings.map((item, index) => (
              <motion.button
                key={item.value}
                initial={{ x: 50, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: index * 0.1 }}
                onClick={() => handleRate(item.value)}
                disabled={submitting}
                className="group w-full bg-brand-navy hover:bg-brand-navy-dark text-white p-5 lg:p-6 rounded-xl lg:rounded-2xl shadow-md hover:shadow-xl transition-all duration-300 active:scale-[0.98] flex items-center justify-between border-2 border-transparent hover:border-gold-accent/50 relative overflow-hidden"
              >
                <div className="absolute top-0 left-0 w-1 h-full bg-gold-accent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                
                <div className="flex items-center gap-3 lg:gap-5 z-10">
                  <span className={`text-2xl font-bold bg-white/10 px-3 py-1 rounded-lg ${
                    item.value === 5 ? 'text-gold-accent' : 'text-gold-accent/80'
                  }`}>
                    {item.value}
                  </span>
                  <span className="text-lg lg:text-2xl font-semibold text-white">{item.label}</span>
                </div>

                <div className="flex gap-0.5 lg:gap-1 z-10">
                  {[...Array(5)].map((_, i) => (
                    <span 
                      key={i} 
                      className={`material-symbols-outlined text-3xl lg:text-4xl ${
                        i < item.stars ? 'text-gold-accent fill-1' : 'text-slate-400'
                      }`}
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      star
                    </span>
                  ))}
                </div>
              </motion.button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
