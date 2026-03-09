import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeScannerState } from 'html5-qrcode';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useSettings } from '@/context/SettingsContext';

export default function ScanPage() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [error, setError] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let isUnmounted = false;
    const scanner = new Html5Qrcode('reader');
    scannerRef.current = scanner;

    const stopScanner = async () => {
      if (!scannerRef.current) return;

      const state = scannerRef.current.getState();
      if (state === Html5QrcodeScannerState.SCANNING || state === Html5QrcodeScannerState.PAUSED) {
        try {
          await scannerRef.current.stop();
        } catch (err) {
          console.error('Failed to stop scanner', err);
        }
      }

      try {
        scannerRef.current.clear();
      } catch (err) {
        console.error('Failed to clear scanner', err);
      }
    };

    const startScanner = async () => {
      try {
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            aspectRatio: 1.0
          },
          (decodedText) => {
            validateToken(decodedText);
            stopScanner();
          },
          () => {
            // Intentionally ignore per-frame decode errors.
          }
        );
      } catch (err) {
        if (isUnmounted) return;
        console.error('Auto camera start failed', err);
        showError('Izin kamera ditolak / tidak tersedia. Gunakan pilih gambar QR.');
      }
    };

    startScanner();

    return () => {
      isUnmounted = true;
      stopScanner();
      scannerRef.current = null;
    };
  }, []);

  // Hardware Scanner Listener
  useEffect(() => {
    let buffer = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e: KeyboardEvent) => {
      const currentTime = Date.now();
      
      // If too much time passed between keystrokes, reset buffer (manual typing vs scanner)
      if (currentTime - lastKeyTime > 100) {
        buffer = '';
      }
      lastKeyTime = currentTime;

      if (e.key === 'Enter') {
        if (buffer.length > 3) { // Minimum length check
          validateToken(buffer);
        }
        buffer = '';
      } else if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const validateToken = async (token: string) => {
    try {
      const response = await fetch('/api/validate-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });
      
      const data = await response.json();

      if (data.valid) {
        navigate('/rate', { state: { transactionId: data.transactionId, employee: data.employee } });
      } else {
        showError(data.message || 'Kode tidak valid');
        // Re-init scanner if needed, but for now we just show error and user might need to refresh or we auto-dismiss
        setTimeout(() => window.location.reload(), 2000);
      }
    } catch (err) {
      showError('Terjadi kesalahan koneksi');
    }
  };

  const showError = (msg: string) => {
    setError(msg);
    setTimeout(() => setError(null), 3000);
  };

  const handlePickImage = () => {
    fileInputRef.current?.click();
  };

  const handleImageSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !scannerRef.current) return;

    setIsProcessingImage(true);
    try {
      const state = scannerRef.current.getState();
      if (state === Html5QrcodeScannerState.SCANNING || state === Html5QrcodeScannerState.PAUSED) {
        await scannerRef.current.stop();
      }

      const decodedText = await scannerRef.current.scanFile(file, true);
      await validateToken(decodedText);
    } catch (err) {
      console.error('Image scan failed', err);
      showError('QR pada gambar tidak terbaca');
    } finally {
      setIsProcessingImage(false);
    }
  };

  return (
    <div className="w-full h-full flex items-center justify-center p-8">
      <div className="w-full max-w-6xl grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
        
        {/* Left Text */}
        <div className="space-y-10 pl-8">
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-6xl lg:text-7xl font-bold text-brand-navy leading-[1.1] tracking-tight"
          >
            {settings.kiosk_welcome_text}
          </motion.h1>
          
          <div className="space-y-8">
            <p className="text-3xl md:text-4xl font-medium text-brand-navy/90 leading-snug">
              {settings.kiosk_instruction_text}
            </p>
            
            <div className="inline-flex items-center gap-4 bg-gold-primary/10 text-brand-navy px-8 py-4 rounded-full w-fit">
              <span className="material-symbols-outlined !text-[32px] text-gold-primary">timer</span>
              <span className="text-xl md:text-2xl font-normal">Hanya membutuhkan waktu 5 detik</span>
            </div>
          </div>
        </div>

        {/* Right Scanner */}
        <div className="flex flex-col items-center pr-8 space-y-8">
          {/* Logo Container above Scanner */}
          <div className="w-full max-w-[400px] flex justify-center">
            <img 
              src={settings.app_logo_url} 
              alt={settings.app_name} 
              className="h-24 md:h-32 object-contain drop-shadow-lg"
            />
          </div>

          <div className="relative w-full max-w-[500px] aspect-square bg-white rounded-[2.5rem] shadow-2xl overflow-hidden border-4 border-white">
            <div id="reader" className="w-full h-full object-cover"></div>
            
            {/* Overlay Frames for styling */}
            <div className="absolute inset-0 pointer-events-none border-[3px] border-gold-primary/30 rounded-[2.5rem] z-10"></div>
            
            {/* Corner Accents */}
            <div className="absolute top-0 left-0 w-24 h-24 border-t-[12px] border-l-[12px] border-gold-primary rounded-tl-[2rem] -mt-1 -ml-1 z-20"></div>
            <div className="absolute top-0 right-0 w-24 h-24 border-t-[12px] border-r-[12px] border-gold-primary rounded-tr-[2rem] -mt-1 -mr-1 z-20"></div>
            <div className="absolute bottom-0 left-0 w-24 h-24 border-b-[12px] border-l-[12px] border-gold-primary rounded-bl-[2rem] -mb-1 -ml-1 z-20"></div>
            <div className="absolute bottom-0 right-0 w-24 h-24 border-b-[12px] border-r-[12px] border-gold-primary rounded-br-[2rem] -mb-1 -mr-1 z-20"></div>
          </div>

          <div className="w-full max-w-[500px] flex justify-center">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageSelected}
            />
            <button
              type="button"
              onClick={handlePickImage}
              disabled={isProcessingImage}
              className="px-6 py-3 rounded-full bg-brand-navy text-white text-lg disabled:opacity-60"
            >
              {isProcessingImage ? 'Memproses gambar...' : 'Pilih Gambar QR'}
            </button>
          </div>
        </div>
      </div>

      {/* Error Popup */}
      {error && (
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="absolute bottom-10 left-1/2 -translate-x-1/2 bg-red-600 text-white px-8 py-4 rounded-xl shadow-lg text-2xl font-medium z-50"
        >
          {error}
        </motion.div>
      )}
    </div>
  );
}
