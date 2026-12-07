import { MapPin, MessageCircle, Phone, QrCode, ShieldCheck } from 'lucide-react';
import { RESTAURANT_LOGO_PATH } from '../data/initialMenu.ts';
import type { BranchInfo, BranchWhatsAppMap } from '../types.ts';

interface BranchesFooterProps {
  branches: BranchInfo[];
  branchWhatsApp: BranchWhatsAppMap;
  onOpenQr: () => void;
  onOpenAdmin: () => void;
}

export function BranchesFooter({
  branches,
  branchWhatsApp,
  onOpenQr,
  onOpenAdmin,
}: BranchesFooterProps) {
  return (
    <footer
      id="branches"
      className="bg-[#5A0A14] text-white border-t-4 border-yellow-400 mt-12"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={RESTAURANT_LOGO_PATH}
                alt="شعار واحة علاء الدين"
                className="w-14 h-14 rounded-xl object-cover border border-yellow-400/60"
              />
              <div>
                <h2 className="text-xl font-extrabold text-white">واحة علاء الدين</h2>
                <p className="text-sm font-semibold text-yellow-300">
                  للمأكولات البدوية والمشويات
                </p>
              </div>
            </div>
          </div>

          {/* Verbatim Branches + Per-Branch WhatsApp */}
          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-5">
            {branches.map((branch) => {
              const waNum = branchWhatsApp[branch.id];
              return (
                <div
                  key={branch.id}
                  className="bg-[#46070F] border border-yellow-400/30 rounded-2xl p-5 space-y-3"
                >
                  <h3 className="text-lg font-extrabold text-yellow-300 flex items-center gap-2">
                    <MapPin className="w-5 h-5 shrink-0" />
                    <span>{branch.name}</span>
                  </h3>
                  <p className="text-sm text-white/90 leading-relaxed">
                    {branch.address}
                  </p>
                  <div className="pt-1 space-y-2">
                    <span className="block text-xs font-bold text-yellow-300/90">
                      أرقام التوصيل:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {branch.phones.map((phone) => (
                        <a
                          key={phone}
                          href={`tel:${phone}`}
                          className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-yellow-400 hover:text-[#161110] text-white font-bold text-xs sm:text-sm px-3 py-1.5 rounded-lg transition-colors tabular-nums"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>{phone}</span>
                        </a>
                      ))}
                    </div>

                    <div className="pt-1">
                      <a
                        href={`https://wa.me/2${waNum.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 bg-yellow-400 hover:bg-yellow-300 text-[#161110] font-extrabold text-xs px-3.5 py-2 rounded-lg transition-colors tabular-nums"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>واتساب الفرع: {waNum}</span>
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-yellow-400/20 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/75">
          <p>© {new Date().getFullYear()} واحة علاء الدين للمأكولات البدوية والمشويات</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onOpenQr}
              className="inline-flex items-center gap-1.5 hover:text-yellow-300 transition-colors cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              <span>طباعة QR الطاولات</span>
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 hover:text-yellow-300 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>لوحة تحكم المطعم</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
