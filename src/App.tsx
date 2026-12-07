import { CheckCircle2, ShoppingBag, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { BranchesFooter } from './components/BranchesFooter.tsx';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer.tsx';
import { Header } from './components/Header.tsx';
import { Hero } from './components/Hero.tsx';
import { MenuSection } from './components/MenuSection.tsx';
import { QrCodeModal } from './components/QrCodeModal.tsx';
import {
  BRANCHES,
  DEFAULT_WHATSAPP_NUMBER,
  INITIAL_MENU,
} from './data/initialMenu.ts';
import { useOnlineStatus } from './hooks/useOnlineStatus.ts';
import {
  fetchBranchWhatsAppFromFirestore,
  fetchPublicMenuFromFirestore,
  submitOrderToFirestore,
} from './services/firestoreStore.ts';
import type {
  BranchId,
  BranchInfo,
  BranchWhatsAppMap,
  CartItem,
  GrillSize,
  MenuItem,
  OrderRecord,
  StorePublicData,
} from './types.ts';
import {
  loadCachedStore,
  loadOfflineOutbox,
  loadSavedBranch,
  loadSavedCart,
  saveCachedStore,
  saveCart,
  saveOfflineOutbox,
  saveSelectedBranch,
} from './utils/offlineStorage.ts';

export default function App() {
  const isOnline = useOnlineStatus();
  const [menu, setMenu] = useState<MenuItem[]>(() => {
    const cached = loadCachedStore();
    return cached?.menu || INITIAL_MENU;
  });
  const [branches, setBranches] = useState<BranchInfo[]>(() => {
    const cached = loadCachedStore();
    return cached && cached.branches.length > 0 ? cached.branches : BRANCHES;
  });
  const [branchWhatsApp, setBranchWhatsApp] = useState<BranchWhatsAppMap>(() => {
    const cached = loadCachedStore();
    return (
      cached?.branchWhatsApp || {
        kafr_el_sheikh: DEFAULT_WHATSAPP_NUMBER,
        el_mahalla: DEFAULT_WHATSAPP_NUMBER,
      }
    );
  });

  const [selectedBranch, setSelectedBranch] = useState<BranchId>(() =>
    loadSavedBranch()
  );
  const [cart, setCart] = useState<CartItem[]>(() => loadSavedCart());
  const [cartOpen, setCartOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [activeView, setActiveView] = useState<'store' | 'admin'>('store');
  const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(
    () => loadOfflineOutbox().length
  );
  const [syncedBannerCount, setSyncedBannerCount] = useState<number>(0);
  const syncingRef = useRef(false);

  useEffect(() => {
    saveCart(cart);
  }, [cart]);

  useEffect(() => {
    saveSelectedBranch(selectedBranch);
  }, [selectedBranch]);

  const fetchStoreData = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      let nextMenu: MenuItem[] | null = null;
      let nextWA: BranchWhatsAppMap | null = null;
      let nextBranches: BranchInfo[] = BRANCHES;

      // 1. Check permanent Firestore storage first
      const [cloudMenu, cloudWA] = await Promise.all([
        fetchPublicMenuFromFirestore().catch(() => null),
        fetchBranchWhatsAppFromFirestore().catch(() => null),
      ]);

      if (cloudMenu && cloudMenu.length > 0) {
        nextMenu = cloudMenu;
        setMenu(cloudMenu);
      }
      if (cloudWA) {
        nextWA = cloudWA;
        setBranchWhatsApp(cloudWA);
      }

      // 2. Fallback to Express API if Firestore hasn't been seeded yet
      if (!cloudMenu || cloudMenu.length === 0 || !cloudWA) {
        const res = await fetch('/api/store');
        if (res.ok) {
          const data = (await res.json()) as StorePublicData;
          if ((!cloudMenu || cloudMenu.length === 0) && Array.isArray(data.menu)) {
            nextMenu = data.menu;
            setMenu(data.menu);
          }
          if (Array.isArray(data.branches) && data.branches.length > 0) {
            nextBranches = data.branches;
            setBranches(data.branches);
          }
          if (!cloudWA && data.branchWhatsApp) {
            nextWA = data.branchWhatsApp;
            setBranchWhatsApp(data.branchWhatsApp);
          }
        }
      }

      if (nextMenu || nextWA) {
        saveCachedStore({
          menu: nextMenu || INITIAL_MENU,
          branchWhatsApp: nextWA || {
            kafr_el_sheikh: DEFAULT_WHATSAPP_NUMBER,
            el_mahalla: DEFAULT_WHATSAPP_NUMBER,
          },
          branches: nextBranches,
        });
      }
    } catch {
      // Fallback to cached/initialMenu state if requests are interrupted
    }
  }, []);

  const syncOfflineOrders = useCallback(async () => {
    if (!navigator.onLine || syncingRef.current) return;
    const queued = loadOfflineOutbox();
    if (queued.length === 0) {
      setPendingOfflineCount(0);
      return;
    }

    syncingRef.current = true;
    const remaining: OrderRecord[] = [];
    let syncedCount = 0;

    try {
      for (const order of queued) {
        try {
          const res = await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              customerName: order.customerName,
              phone: order.phone,
              orderType: order.orderType,
              address: order.address,
              tableNumber: order.tableNumber,
              branchId: order.branchId,
              notes: order.notes,
              items: order.items.map((it) => ({
                itemId: it.itemId,
                quantity: it.quantity,
                ...(it.size ? { size: it.size } : {}),
              })),
            }),
          });

          if (res.ok) {
            const data = (await res.json()) as { order?: OrderRecord };
            const record = data.order || order;
            try {
              await submitOrderToFirestore(record);
            } catch {
              // Server copy already succeeded
            }
            syncedCount += 1;
          } else if (res.status >= 500) {
            remaining.push(order);
          }
        } catch {
          remaining.push(order);
        }
      }

      saveOfflineOutbox(remaining);
      setPendingOfflineCount(remaining.length);
      if (syncedCount > 0) {
        setSyncedBannerCount(syncedCount);
        window.setTimeout(() => setSyncedBannerCount(0), 6000);
      }
    } finally {
      syncingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (isOnline) {
      void fetchStoreData();
      void syncOfflineOrders();
    }
  }, [isOnline, fetchStoreData, syncOfflineOrders]);

  const handleAddToCart = (item: MenuItem, quantity: number, size?: GrillSize) => {
    const unitPrice =
      size && item.sizePrices ? item.sizePrices[size] : (item.price ?? 0);
    if (unitPrice <= 0) return;

    const cartKey = size ? `${item.id}::${size}` : item.id;
    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === cartKey);
      if (existing) {
        return prev.map((c) =>
          c.cartKey === cartKey
            ? { ...c, quantity: Math.min(50, c.quantity + quantity) }
            : c
        );
      }
      return [
        ...prev,
        {
          cartKey,
          itemId: item.id,
          name: item.name,
          category: item.category,
          ...(size ? { size } : {}),
          unitPrice,
          quantity,
          image: item.image,
        },
      ];
    });
  };

  const handleUpdateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.cartKey === cartKey ? { ...c, quantity: c.quantity + delta } : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const handleRemoveItem = (cartKey: string) => {
    setCart((prev) => prev.filter((c) => c.cartKey !== cartKey));
  };

  const handleClearCart = () => setCart([]);

  const scrollToMenu = () => {
    setActiveView('store');
    window.setTimeout(() => {
      const el = document.getElementById('menu');
      el?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  const handleOrderNow = () => {
    if (cart.length > 0) {
      setCartOpen(true);
    } else {
      scrollToMenu();
    }
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#161110]">
      <Header
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        onOpenQr={() => setQrOpen(true)}
        onOpenAdmin={() => {
          setActiveView('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        activeView={activeView}
        onBackToStore={() => setActiveView('store')}
      />

      {!isOnline && (
        <div
          role="status"
          className="bg-amber-100 border-b border-amber-300 text-amber-950 px-4 py-2.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 text-center no-print"
        >
          <WifiOff className="w-4 h-4 text-amber-800 shrink-0" />
          <span>
            وضع بدون إنترنت — المنيو والسلة متاحان بالكامل، ويمكنك إرسال الطلب
            عبر رسالة SMS أو الاتصال المباشر.
            {pendingOfflineCount > 0
              ? ` (طلبات محفوظة للمزامنة: ${pendingOfflineCount})`
              : ''}
          </span>
        </div>
      )}

      {isOnline && syncedBannerCount > 0 && (
        <div
          role="status"
          className="bg-emerald-100 border-b border-emerald-300 text-emerald-950 px-4 py-2 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 text-center no-print"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            تمت مزامنة {syncedBannerCount} طلب محفوظ مع إدارة المطعم بنجاح عند
            عودة الإنترنت.
          </span>
        </div>
      )}

      {activeView === 'admin' ? (
        <main className="flex-1">
          <AdminDashboard
            onBackToStore={() => setActiveView('store')}
            onStoreDataChanged={() => void fetchStoreData()}
          />
        </main>
      ) : (
        <main className="flex-1">
          <Hero
            branches={branches}
            selectedBranch={selectedBranch}
            onSelectBranch={setSelectedBranch}
            onOrderNow={handleOrderNow}
            onViewMenu={scrollToMenu}
          />

          <MenuSection
            menu={menu}
            branches={branches}
            selectedBranch={selectedBranch}
            onSelectBranch={setSelectedBranch}
            onAddToCart={handleAddToCart}
          />
        </main>
      )}

      <BranchesFooter
        branches={branches}
        branchWhatsApp={branchWhatsApp}
        onOpenQr={() => setQrOpen(true)}
        onOpenAdmin={() => {
          setActiveView('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Compact Mobile Floating Cart Summary */}
      {activeView === 'store' && cartCount > 0 && !cartOpen && (
        <div className="md:hidden fixed bottom-3 inset-x-4 z-30 no-print">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full h-12 bg-yellow-400 hover:bg-yellow-300 text-[#161110] font-extrabold rounded-xl px-4 shadow-xl border border-[#5A0A14]/20 flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-2 text-sm">
              <ShoppingBag className="w-4 h-4" />
              <span className="tabular-nums">عرض السلة ({cartCount})</span>
            </span>
            <span className="text-sm font-extrabold text-[#5A0A14] tabular-nums">
              {cartTotal} ج
            </span>
          </button>
        </div>
      )}

      <CartCheckoutDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        branches={branches}
        branchWhatsApp={branchWhatsApp}
        selectedBranch={selectedBranch}
        onSelectBranch={setSelectedBranch}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        isOnline={isOnline}
        onOfflineQueued={(count) => setPendingOfflineCount(count)}
      />

      <QrCodeModal isOpen={qrOpen} onClose={() => setQrOpen(false)} />
    </div>
  );
}
