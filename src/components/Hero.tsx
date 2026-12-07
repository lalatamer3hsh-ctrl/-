import { ArrowDown, MapPin, Phone, ShoppingBag } from 'lucide-react';
import {
  HERO_BANNER_IMAGE,
  RESTAURANT_LOGO_PATH,
} from '../data/initialMenu.ts';
import type { BranchId, BranchInfo } from '../types.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface HeroProps {
  branches: BranchInfo[];
  selectedBranch: BranchId;
  onSelectBranch: (branchId: BranchId) => void;
  onOrderNow: () => void;
  onViewMenu: () => void;
}

export function Hero({
  branches,
  selectedBranch,
  onSelectBranch,
  onOrderNow,
  onViewMenu,
}: HeroProps) {
  return (
    <section
      id="hero"
      className="bg-[#5A0A14] text-white border-b-4 border-yellow-400"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Right Column (in RTL): Exact Logo, Name, Tagline & CTAs */}
          <div className="lg:col-span-6 flex flex-col justify-center items-center lg:items-start text-center lg:text-right gap-5">
            <div className="p-2 rounded-2xl border-2 border-yellow-400/70 bg-[#46070F] shadow-xl">
              <img
                src={RESTAURANT_LOGO_PATH}
                alt="شعار واحة علاء الدين للمأكولات البدوية والمشويات"
                className="w-44 h-44 sm:w-52 sm:h-52 object-cover rounded-xl"
              />
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight [text-wrap:balance]">
                واحة علاء الدين
              </h1>
              <p className="text-lg sm:text-2xl font-bold text-yellow-300">
                للمأكولات البدوية والمشويات
              </p>
            </div>

            {/* Two Primary Buttons + In-App PWA Install */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1 w-full sm:w-auto">
              <button
                type="button"
                onClick={onOrderNow}
                className="inline-flex items-center justify-center gap-2 bg-yellow-400 hover:bg-yellow-300 text-[#161110] font-extrabold px-7 py-3.5 rounded-xl text-base sm:text-lg transition-colors shadow-lg cursor-pointer min-h-[48px] whitespace-nowrap"
              >
                <ShoppingBag className="w-5 h-5" />
                <span>اطلب دلوقتي</span>
              </button>
              <button
                type="button"
                onClick={onViewMenu}
                className="inline-flex items-center justify-center gap-2 bg-transparent hover:bg-white/10 text-white border-2 border-yellow-400 font-bold px-7 py-3.5 rounded-xl text-base sm:text-lg transition-colors cursor-pointer min-h-[48px] whitespace-nowrap"
              >
                <span>شوف المنيو</span>
                <ArrowDown className="w-5 h-5 text-yellow-300" />
              </button>
              <PWAInstallButton />
            </div>
          </div>

          {/* Left Column (in RTL): Authentic Feast Photography */}
          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-yellow-400/40 min-h-[260px] sm:min-h-[340px] lg:min-h-full bg-[#3A060D]">
            <img
              src={HERO_BANNER_IMAGE}
              alt="وليمة واحة علاء الدين للمشويات والمندي"
              referrerPolicy="no-referrer"
              className="w-full h-full lg:h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end p-5">
              <div className="flex items-center gap-2 text-sm text-yellow-300 font-bold">
                <span>كفر الشيخ</span>
                <span aria-hidden="true">·</span>
                <span>المحلة</span>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Branch Selector Row */}
        <div className="mt-8 pt-6 border-t border-yellow-400/25">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-yellow-300">
                اختر الفرع قبل الطلب
              </h2>
              <p className="text-xs sm:text-sm text-white/80">
                حدد الفرع الأقرب ليك لتصفح المنيو وإرسال الطلب
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-auto sm:min-w-[500px]">
              {branches.map((branch) => {
                const isSelected = selectedBranch === branch.id;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => onSelectBranch(branch.id)}
                    className={`text-right p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col gap-1 ${
                      isSelected
                        ? 'bg-yellow-400 text-[#161110] border-yellow-300 shadow-md'
                        : 'bg-[#46070F] text-white border-yellow-400/30 hover:border-yellow-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-sm sm:text-base flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 shrink-0" />
                        <span>{branch.name}</span>
                      </span>
                      {isSelected && (
                        <span className="text-xs font-extrabold bg-[#5A0A14] text-yellow-300 px-2 py-0.5 rounded">
                          مختار
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs leading-relaxed ${
                        isSelected ? 'text-[#2D1815]' : 'text-white/75'
                      }`}
                    >
                      {branch.address}
                    </p>
                    <div
                      className={`text-xs font-bold flex items-center gap-1 pt-0.5 tabular-nums ${
                        isSelected ? 'text-[#5A0A14]' : 'text-yellow-300'
                      }`}
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>{branch.phones.join(' - ')}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
