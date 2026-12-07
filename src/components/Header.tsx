import { QrCode, ShieldCheck, ShoppingBag, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { RESTAURANT_LOGO_PATH } from '../data/initialMenu.ts';

interface HeaderProps {
  cartCount: number;
  onOpenCart: () => void;
  onOpenQr: () => void;
  onOpenAdmin: () => void;
  activeView: 'store' | 'admin';
  onBackToStore: () => void;
}

export function Header({
  cartCount,
  onOpenCart,
  onOpenQr,
  onOpenAdmin,
  activeView,
  onBackToStore,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-[#5A0A14] text-white border-b border-yellow-500/30 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Lockup */}
        <button
          type="button"
          onClick={onBackToStore}
          className="flex items-center gap-3 text-right shrink-0 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-yellow-400 rounded-md"
        >
          <img
            src={RESTAURANT_LOGO_PATH}
            alt="شعار واحة علاء الدين"
            className="w-10 h-10 rounded-md object-cover border border-yellow-400/50 shrink-0"
          />
          <span className="text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap">
            واحة علاء الدين
          </span>
        </button>

        {/* Zone 2: Concise Navigation Links (Desktop) */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-6 text-sm font-semibold text-white/90"
        >
          <a
            href="#hero"
            onClick={() => onBackToStore()}
            className="hover:text-yellow-300 transition-colors whitespace-nowrap shrink-0"
          >
            الرئيسية
          </a>
          <a
            href="#menu"
            onClick={() => onBackToStore()}
            className="hover:text-yellow-300 transition-colors whitespace-nowrap shrink-0"
          >
            المنيو
          </a>
          <a
            href="#branches"
            onClick={() => onBackToStore()}
            className="hover:text-yellow-300 transition-colors whitespace-nowrap shrink-0"
          >
            الفروع والأرقام
          </a>
          <button
            type="button"
            onClick={onOpenQr}
            className="inline-flex items-center gap-1.5 hover:text-yellow-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4 text-yellow-400" />
            <span>QR الطاولات</span>
          </button>
          <button
            type="button"
            onClick={onOpenAdmin}
            className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'admin'
                ? 'text-yellow-300 underline underline-offset-4'
                : 'hover:text-yellow-300'
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-yellow-400" />
            <span>لوحة التحكم</span>
          </button>
        </nav>

        {/* Zone 3: Primary Action (Cart + Mobile Toggle) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            aria-label="فتح سلة الطلبات"
            className="inline-flex items-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-[#161110] font-bold px-3.5 sm:px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>السلة</span>
            <span className="tabular-nums bg-[#5A0A14] text-yellow-300 text-xs font-extrabold px-1.5 py-0.5 rounded">
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            className="md:hidden p-2 rounded-lg text-yellow-300 hover:bg-white/10 min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#46070F] border-t border-yellow-500/20 px-4 py-3 flex flex-col gap-2 text-sm font-semibold">
          <a
            href="#hero"
            onClick={() => {
              onBackToStore();
              setMobileMenuOpen(false);
            }}
            className="py-2.5 px-3 rounded-lg hover:bg-white/10 text-white"
          >
            الرئيسية
          </a>
          <a
            href="#menu"
            onClick={() => {
              onBackToStore();
              setMobileMenuOpen(false);
            }}
            className="py-2.5 px-3 rounded-lg hover:bg-white/10 text-white"
          >
            المنيو
          </a>
          <a
            href="#branches"
            onClick={() => {
              onBackToStore();
              setMobileMenuOpen(false);
            }}
            className="py-2.5 px-3 rounded-lg hover:bg-white/10 text-white"
          >
            الفروع والأرقام
          </a>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenQr();
            }}
            className="py-2.5 px-3 rounded-lg hover:bg-white/10 text-right text-yellow-300 flex items-center gap-2"
          >
            <QrCode className="w-4 h-4" />
            <span>QR الطاولات</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenAdmin();
            }}
            className="py-2.5 px-3 rounded-lg hover:bg-white/10 text-right text-yellow-300 flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>لوحة التحكم</span>
          </button>
        </div>
      )}
    </header>
  );
}
