import { Printer, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { RESTAURANT_LOGO_PATH } from '../data/initialMenu.ts';

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function QrCodeModal({ isOpen, onClose }: QrCodeModalProps) {
  if (!isOpen) return null;

  const siteUrl = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="QR Code للطاولات"
    >
      <div
        className="fixed inset-0 no-print"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl overflow-hidden shadow-2xl border-2 border-[#991B1B]">
        {/* Top Modal Controls (hidden on print) */}
        <div className="no-print bg-[#5A0A14] text-white px-5 py-3.5 flex items-center justify-between">
          <h2 className="font-extrabold text-base text-yellow-300">
            كود QR للطاولات
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 rounded-lg hover:bg-white/10 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Table Card */}
        <div
          id="qr-printable-card"
          className="p-6 sm:p-8 flex flex-col items-center text-center bg-white space-y-4"
        >
          <div className="flex items-center gap-3">
            <img
              src={RESTAURANT_LOGO_PATH}
              alt="شعار واحة علاء الدين"
              className="w-16 h-16 rounded-xl object-cover border-2 border-[#991B1B]"
            />
            <div className="text-right">
              <h3 className="text-xl font-extrabold text-[#991B1B]">
                واحة علاء الدين
              </h3>
              <p className="text-xs font-bold text-[#161110]">
                للمأكولات البدوية والمشويات
              </p>
            </div>
          </div>

          <div className="p-4 bg-[#FAF7F2] rounded-2xl border-2 border-yellow-500">
            <QRCodeSVG
              value={siteUrl || 'https://wahat-alaa-eldin.local'}
              size={210}
              bgColor="#FAF7F2"
              fgColor="#5A0A14"
              level="M"
            />
          </div>

          <div className="space-y-1">
            <p className="text-base font-extrabold text-[#161110]">
              امسح الكود بكاميرا الموبايل
            </p>
            <p className="text-sm font-semibold text-[#5C4E47]">
              لمشاهدة المنيو الكامل والطلب مباشرة
            </p>
          </div>

          <div className="pt-2 border-t border-[#E7DDD2] w-full text-xs text-[#6E5F57] space-y-0.5">
            <p>فرع كفر الشيخ: 01000441667 - 01060071304</p>
            <p>فرع المحلة: 01044705430 - 01044705860</p>
          </div>
        </div>

        {/* Print Button */}
        <div className="no-print px-6 pb-6">
          <button
            type="button"
            onClick={() => window.print()}
            className="w-full min-h-[46px] bg-[#991B1B] hover:bg-[#7A0C18] text-yellow-300 font-extrabold rounded-xl px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Printer className="w-5 h-5" />
            <span>طباعة كود QR للطاولات</span>
          </button>
        </div>
      </div>
    </div>
  );
}
