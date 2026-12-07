import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-yellow-300 border border-yellow-400/50 font-bold px-5 py-3.5 rounded-xl text-sm sm:text-base transition-colors cursor-pointer min-h-[48px] whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>تثبيت التطبيق (بدون نت)</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-yellow-300 border border-yellow-400/50 font-bold px-5 py-3.5 rounded-xl text-sm sm:text-base transition-colors cursor-pointer min-h-[48px] whitespace-nowrap"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>تثبيت على الآيفون</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm bg-white text-[#161110] rounded-2xl border-2 border-[#991B1B] p-6 space-y-4 shadow-2xl text-right">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[#991B1B]">
                  تثبيت تطبيق واحة علاء الدين
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق"
                  className="p-1 text-[#5C4E47] hover:text-[#161110] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="text-sm text-[#4A3F3A] space-y-2 leading-relaxed">
                <li className="flex items-center gap-2">
                  <span>١. اضغط على زر المشاركة</span>
                  <Share className="w-4 h-4 text-[#991B1B] inline shrink-0" />
                  <span>في شريط Safari.</span>
                </li>
                <li>
                  ٢. اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
                </li>
                <li>٣. سيفتح التطبيق ويعمل معك حتى بدون إنترنت.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full bg-[#991B1B] text-yellow-300 font-extrabold py-2.5 rounded-xl text-sm cursor-pointer"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
