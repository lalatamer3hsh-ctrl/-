import { Minus, Plus, Search, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import { useMemo, useState } from 'react';
import { GRILL_SIZES, MENU_CATEGORIES } from '../data/initialMenu.ts';
import type { BranchId, BranchInfo, GrillSize, MenuCategory, MenuItem } from '../types.ts';

interface MenuSectionProps {
  menu: MenuItem[];
  branches: BranchInfo[];
  selectedBranch: BranchId;
  onSelectBranch: (id: BranchId) => void;
  onAddToCart: (item: MenuItem, quantity: number, size?: GrillSize) => void;
}

function DishCard({
  item,
  onAddToCart,
}: {
  item: MenuItem;
  onAddToCart: (item: MenuItem, quantity: number, size?: GrillSize) => void;
}) {
  const hasSizes = Boolean(item.sizePrices);
  const [selectedSize, setSelectedSize] = useState<GrillSize>('ربع');
  const [quantity, setQuantity] = useState<number>(1);
  const [imgError, setImgError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const activePrice = hasSizes && item.sizePrices
    ? item.sizePrices[selectedSize]
    : (item.price ?? 0);

  const handleAdd = () => {
    if (!item.available) return;
    onAddToCart(item, quantity, hasSizes ? selectedSize : undefined);
    setJustAdded(true);
    setQuantity(1);
    window.setTimeout(() => setJustAdded(false), 900);
  };

  return (
    <article
      className={`bg-white rounded-2xl border border-[#E7DDD2] overflow-hidden flex flex-col justify-between transition-transform duration-150 ${
        item.available
          ? 'hover:-translate-y-0.5 hover:shadow-md'
          : 'opacity-75 bg-[#F5F0EB]'
      }`}
    >
      <div>
        {/* Dish Image (4:3) with CSS/SVG fallback */}
        <div className="relative aspect-[4/3] bg-[#2D080D] overflow-hidden">
          {!imgError && item.image ? (
            <img
              src={item.image}
              alt={item.name}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              style={{
                objectPosition: item.imagePosition || '50% 50%',
                transform: item.imageScale ? `scale(${item.imageScale})` : undefined,
                transformOrigin: item.imagePosition || '50% 50%',
              }}
              className="w-full h-full object-cover transition-transform duration-200"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#5A0A14] to-[#2B0408] text-yellow-300 p-4 text-center">
              <UtensilsCrossed className="w-10 h-10 mb-2 opacity-80" />
              <span className="font-bold text-sm">{item.name}</span>
            </div>
          )}

          {!item.available && (
            <div className="absolute inset-0 bg-black/65 flex items-center justify-center p-4">
              <span className="bg-red-700 text-white font-extrabold text-sm px-4 py-2 rounded-lg border border-yellow-400/50">
                غير متاح حالياً
              </span>
            </div>
          )}
        </div>

        {/* Dish Title, Exact Details, and Dynamic Price */}
        <div className="p-4 sm:p-5 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-base sm:text-lg font-extrabold text-[#161110] leading-snug">
              {item.name}
            </h3>
            <span className="text-base sm:text-lg font-extrabold text-[#991B1B] whitespace-nowrap shrink-0 tabular-nums">
              {activePrice} ج
            </span>
          </div>

          {item.description ? (
            <p className="text-xs sm:text-sm text-[#4A3F3A] leading-relaxed">
              {item.description}
            </p>
          ) : null}

          {/* Size Selector for Grills (ربع / ثلث / نص / كيلو) */}
          {hasSizes && item.sizePrices && (
            <div className="pt-1.5">
              <span className="block text-xs font-bold text-[#5C4E47] mb-1.5">
                اختر الوزن:
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {GRILL_SIZES.map((size) => {
                  const isActive = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      disabled={!item.available}
                      onClick={() => setSelectedSize(size)}
                      className={`py-2 px-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer flex flex-col items-center justify-center min-h-[44px] ${
                        isActive
                          ? 'bg-[#991B1B] text-yellow-300 border-[#991B1B]'
                          : 'bg-[#FAF7F2] text-[#161110] border-[#DFD4C8] hover:border-[#991B1B]'
                      }`}
                    >
                      <span>{size}</span>
                      <span className="tabular-nums text-[11px] opacity-90">
                        {item.sizePrices?.[size]}ج
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quantity Stepper + Add to Cart CTA */}
      <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-[#F0E8DF] flex items-center gap-2.5">
        <div className="flex items-center border border-[#DFD4C8] rounded-xl bg-[#FAF7F2] shrink-0">
          <button
            type="button"
            disabled={!item.available}
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label="تقليل الكمية"
            className="w-10 h-10 flex items-center justify-center text-[#161110] hover:text-[#991B1B] disabled:opacity-40 cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <span className="w-8 text-center font-extrabold text-sm tabular-nums">
            {quantity}
          </span>
          <button
            type="button"
            disabled={!item.available}
            onClick={() => setQuantity((q) => Math.min(50, q + 1))}
            aria-label="زيادة الكمية"
            className="w-10 h-10 flex items-center justify-center text-[#161110] hover:text-[#991B1B] disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={!item.available}
          onClick={handleAdd}
          className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl font-extrabold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            !item.available
              ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
              : justAdded
              ? 'bg-emerald-700 text-white'
              : 'bg-[#991B1B] hover:bg-[#7A0C18] text-yellow-300'
          }`}
        >
          <ShoppingBag className="w-4 h-4 shrink-0" />
          <span>
            {!item.available
              ? 'غير متاح'
              : justAdded
              ? 'تمت الإضافة'
              : `أضف (${activePrice * quantity}ج)`}
          </span>
        </button>
      </div>
    </article>
  );
}

export function MenuSection({
  menu,
  branches,
  selectedBranch,
  onSelectBranch,
  onAddToCart,
}: MenuSectionProps) {
  const [activeCategory, setActiveCategory] = useState<MenuCategory>('الصواني');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return menu.filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      );
    }
    return menu.filter((item) => item.category === activeCategory);
  }, [menu, activeCategory, searchQuery]);

  const currentBranch = branches.find((b) => b.id === selectedBranch) || branches[0];

  return (
    <section id="menu" className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Top Bar of Menu: Title + Active Branch Switch + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#E5D9CC]">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#161110]">
            منيو واحة علاء الدين
          </h2>
          <p className="text-sm text-[#5C4E47] mt-1">
            الطلب الحالي لفرع:{' '}
            <strong className="text-[#991B1B]">{currentBranch?.name}</strong>
            {' · '}
            <button
              type="button"
              onClick={() =>
                onSelectBranch(
                  selectedBranch === 'kafr_el_sheikh' ? 'el_mahalla' : 'kafr_el_sheikh'
                )
              }
              className="text-[#991B1B] underline underline-offset-4 font-bold cursor-pointer hover:text-[#7A0C18]"
            >
              تغيير الفرع
            </button>
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#73645C] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن أكلة في المنيو..."
            className="w-full bg-white border border-[#DFD4C8] rounded-xl pr-10 pl-4 py-2.5 text-sm text-[#161110] placeholder:text-[#8A7B73] focus:outline-none focus:border-[#991B1B]"
          />
        </div>
      </div>

      {/* Category Filter Buttons (Exact 11 Categories) */}
      <div className="py-5">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {MENU_CATEGORIES.map((category) => {
            const isActive = !searchQuery.trim() && activeCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory(category);
                }}
                className={`px-4 py-2.5 rounded-xl text-sm font-extrabold whitespace-nowrap shrink-0 border transition-colors cursor-pointer min-h-[42px] ${
                  isActive
                    ? 'bg-[#991B1B] text-yellow-300 border-[#991B1B] shadow-sm'
                    : 'bg-white text-[#161110] border-[#E2D6C9] hover:border-[#991B1B] hover:text-[#991B1B]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Category Header */}
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-xl sm:text-2xl font-extrabold text-[#991B1B]">
          {searchQuery.trim() ? `نتائج البحث: "${searchQuery.trim()}"` : activeCategory}
        </h3>
        <span className="text-xs sm:text-sm font-bold text-[#6E5F57] tabular-nums">
          {filteredItems.length} صنف
        </span>
      </div>

      {/* Dish Cards Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E7DDD2] p-10 text-center">
          <p className="text-base font-bold text-[#4A3F3A]">
            لا توجد أصناف مطابقة لبحثك في المنيو.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map((item) => (
            <DishCard key={item.id} item={item} onAddToCart={onAddToCart} />
          ))}
        </div>
      )}
    </section>
  );
}
