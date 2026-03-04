import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';

export default function ThankYouPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => {
      navigate('/');
    }, 3000);

    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <div className="w-full h-full flex items-center justify-center bg-white">
      <div className="flex flex-col items-center justify-center text-center max-w-4xl mx-auto space-y-6">
        <motion.div 
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
          className="mb-4"
        >
          <span className="material-symbols-outlined !text-[150px] text-gold-primary drop-shadow-md" style={{ fontVariationSettings: "'FILL' 1, 'wght' 400" }}>
            check_circle
          </span>
        </motion.div>
        
        <motion.h1 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-5xl lg:text-6xl font-bold text-brand-navy leading-tight tracking-tight"
        >
          Terima Kasih atas Masukan Anda
        </motion.h1>
        
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="space-y-2 pt-2"
        >
          <p className="text-2xl text-brand-navy font-medium opacity-90">
            Kami Menghargai Kunjungan Anda
          </p>
          <p className="text-xl text-brand-navy font-normal opacity-80">
            Anda sekarang dapat meninggalkan toko
          </p>
        </motion.div>
      </div>
    </div>
  );
}
