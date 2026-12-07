import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  ArrowRight,
  Check,
  Cloud,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  PackageCheck,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_WHATSAPP_NUMBER,
  DISH_IMAGE_PRESETS,
  GRILL_SIZES,
  MENU_CATEGORIES,
  RESTAURANT_LOGO_PATH,
} from '../data/initialMenu.ts';
import { auth, googleProvider } from '../firebase.ts';
import {
  deleteMenuItemFromFirestore,
  fetchBranchWhatsAppFromFirestore,
  fetchOrdersFromFirestore,
  fetchPublicMenuFromFirestore,
  saveBranchWhatsAppToFirestore,
  saveMenuItemToFirestore,
  seedFirestoreIfEmpty,
  updateOrderStatusInFirestore,
} from '../services/firestoreStore.ts';
import type {
  BranchWhatsAppMap,
  MenuCategory,
  MenuItem,
  OrderRecord,
  OrderStatus,
  OrderType,
  SizePrices,
} from '../types.ts';

interface AdminDashboardProps {
  onBackToStore: () => void;
  onStoreDataChanged: () => void;
}

type AdminTab = 'menu' | 'orders' | 'settings';

const PRESET_IMAGE_OPTIONS = [
  { label: 'صورة صواني ومندي', url: DISH_IMAGE_PRESETS.tray },
  { label: 'صورة مشويات على الفحم', url: DISH_IMAGE_PRESETS.grill },
  { label: 'صورة ريش ضاني وطرب وكفتة', url: DISH_IMAGE_PRESETS.chopsKofta },
  { label: 'صورة فراخ مشوية وشيش طاووق', url: DISH_IMAGE_PRESETS.chickenMeal },
  { label: 'صورة مندي وأرز بسمتي', url: DISH_IMAGE_PRESETS.mandi },
  { label: 'صورة فتة ضاني', url: DISH_IMAGE_PRESETS.fatta },
  { label: 'صورة حمام محشي ومحاشي', url: DISH_IMAGE_PRESETS.pigeonMahashi },
  { label: 'صورة سندوتشات وحواوشي', url: DISH_IMAGE_PRESETS.sandwiches },
  { label: 'صورة مكرونة بشاميل وطاجن مكرونة', url: DISH_IMAGE_PRESETS.macarona },
  { label: 'صورة طواجن لحمة وبامية', url: DISH_IMAGE_PRESETS.tagineSoup },
  { label: 'صورة شوربة عكاوي ولسان عصفور', url: DISH_IMAGE_PRESETS.soups },
];

function formatOrderTypeLabel(orderType?: OrderType, tableNumber?: string): string {
  if (orderType === 'pickup') return 'استلام من الفرع';
  if (orderType === 'table') {
    return tableNumber ? `ترابيزة (${tableNumber})` : 'أكل في المطعم';
  }
  return 'دليفري (توصيل)';
}

export function AdminDashboard({
  onBackToStore,
  onStoreDataChanged,
}: AdminDashboardProps) {
  // Token kept strictly in React memory
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Firebase Auth state for permanent cloud sync
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [connectingCloud, setConnectingCloud] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('menu');
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [branchWhatsApp, setBranchWhatsApp] = useState<BranchWhatsAppMap>({
    kafr_el_sheikh: DEFAULT_WHATSAPP_NUMBER,
    el_mahalla: DEFAULT_WHATSAPP_NUMBER,
  });
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Printing receipt state
  const [printingOrder, setPrintingOrder] = useState<OrderRecord | null>(null);

  // Menu filters
  const [categoryFilter, setCategoryFilter] = useState<'الكل' | MenuCategory>('الكل');
  const [searchMenu, setSearchMenu] = useState('');

  // Add / Edit Dish Modal state
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState<MenuItem | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState<MenuCategory>('الصواني');
  const [dishDescription, setDishDescription] = useState('');
  const [dishHasSizes, setDishHasSizes] = useState(false);
  const [dishPrice, setDishPrice] = useState('');
  const [dishSizePrices, setDishSizePrices] = useState<SizePrices>({
    ربع: 0,
    ثلث: 0,
    نص: 0,
    كيلو: 0,
  });
  const [dishImage, setDishImage] = useState<string>(DISH_IMAGE_PRESETS.tray);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingDish, setSavingDish] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Settings forms
  const [kafrWhatsappInput, setKafrWhatsappInput] = useState(DEFAULT_WHATSAPP_NUMBER);
  const [mahallaWhatsappInput, setMahallaWhatsappInput] = useState(
    DEFAULT_WHATSAPP_NUMBER
  );
  const [savingWhatsapp, setSavingWhatsapp] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
    });
    return unsubscribe;
  }, []);

  const fetchDashboard = useCallback(
    async (token: string) => {
      setLoadingDashboard(true);
      try {
        const res = await fetch('/api/admin/dashboard', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          setAuthToken(null);
          return;
        }
        const data = (await res.json()) as {
          menu: MenuItem[];
          orders: OrderRecord[];
          whatsappNumber: string;
          branchWhatsApp?: BranchWhatsAppMap;
        };

        let resolvedMenu = data.menu || [];
        let resolvedOrders = data.orders || [];
        let resolvedBranchWA: BranchWhatsAppMap = data.branchWhatsApp || {
          kafr_el_sheikh: data.whatsappNumber || DEFAULT_WHATSAPP_NUMBER,
          el_mahalla: data.whatsappNumber || DEFAULT_WHATSAPP_NUMBER,
        };

        // If Firebase admin is signed in, sync with permanent Firestore storage
        if (auth.currentUser) {
          try {
            await seedFirestoreIfEmpty(resolvedMenu, resolvedBranchWA);
            const [cloudMenu, cloudWA, cloudOrders] = await Promise.all([
              fetchPublicMenuFromFirestore(),
              fetchBranchWhatsAppFromFirestore(),
              fetchOrdersFromFirestore(),
            ]);
            if (cloudMenu && cloudMenu.length > 0) {
              resolvedMenu = cloudMenu;
            }
            if (cloudWA) {
              resolvedBranchWA = cloudWA;
            }
            // Merge cloud & local orders without duplicates
            const orderMap = new Map<string, OrderRecord>();
            for (const o of cloudOrders) orderMap.set(o.id, o);
            for (const o of resolvedOrders) {
              if (!orderMap.has(o.id)) orderMap.set(o.id, o);
            }
            resolvedOrders = Array.from(orderMap.values()).sort(
              (a, b) =>
                new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          } catch {
            // Surface warning if cloud sync fails permission check
          }
        }

        setMenu(resolvedMenu);
        setOrders(resolvedOrders);
        setBranchWhatsApp(resolvedBranchWA);
        setKafrWhatsappInput(resolvedBranchWA.kafr_el_sheikh);
        setMahallaWhatsappInput(resolvedBranchWA.el_mahalla);
      } catch {
        showToast('error', 'تعذر تحميل بيانات لوحة التحكم.');
      } finally {
        setLoadingDashboard(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (authToken) {
      void fetchDashboard(authToken);
    }
  }, [authToken, firebaseUser, fetchDashboard]);

  const handleConnectFirebaseCloud = async () => {
    setConnectingCloud(true);
    try {
      await signInWithPopup(auth, googleProvider);
      if (authToken) {
        await fetchDashboard(authToken);
      }
      onStoreDataChanged();
      showToast('success', 'تم تفعيل الحفظ السحابي الدائم بنجاح.');
    } catch {
      showToast(
        'error',
        'تعذر تسجيل الدخول السحابي. تأكد من السماح بالنوافذ المنبثقة وحاول مرة أخرى.'
      );
    } finally {
      setConnectingCloud(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: loginPhone, password: loginPassword }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setLoginError(data.error || 'بيانات الدخول غير صحيحة.');
        return;
      }
      setAuthToken(data.token);
      setLoginPassword('');
    } catch {
      setLoginError('تعذر الاتصال بالخادم.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    setAuthToken(null);
    setLoginPhone('');
    setLoginPassword('');
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut failure
      }
    }
  };

  const openAddDishModal = () => {
    setEditingDish(null);
    setDishName('');
    setDishCategory('الصواني');
    setDishDescription('');
    setDishHasSizes(false);
    setDishPrice('');
    setDishSizePrices({ ربع: 0, ثلث: 0, نص: 0, كيلو: 0 });
    setDishImage(DISH_IMAGE_PRESETS.tray);
    setDishModalOpen(true);
  };

  const openEditDishModal = (item: MenuItem) => {
    setEditingDish(item);
    setDishName(item.name);
    setDishCategory(item.category);
    setDishDescription(item.description);
    if (item.sizePrices) {
      setDishHasSizes(true);
      setDishSizePrices({ ...item.sizePrices });
      setDishPrice('');
    } else {
      setDishHasSizes(false);
      setDishPrice(item.price !== null ? String(item.price) : '');
      setDishSizePrices({ ربع: 0, ثلث: 0, نص: 0, كيلو: 0 });
    }
    setDishImage(item.image);
    setDishModalOpen(true);
  };

  const handleImageFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !authToken) return;
    setUploadingImage(true);
    try {
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('read failed'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ dataUrl }),
      });
      const data = (await res.json()) as { imageUrl?: string; error?: string };
      if (!res.ok || !data.imageUrl) {
        showToast('error', data.error || 'فشل رفع الصورة.');
        return;
      }
      setDishImage(data.imageUrl);
      showToast('success', 'تم رفع الصورة بنجاح.');
    } catch {
      showToast('error', 'تعذر قراءة أو رفع ملف الصورة.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveDish = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setSavingDish(true);
    try {
      const payload = {
        name: dishName,
        category: dishCategory,
        description: dishDescription,
        image: dishImage,
        hasSizes: dishHasSizes,
        ...(dishHasSizes
          ? { sizePrices: dishSizePrices, price: null }
          : { price: Number(dishPrice), sizePrices: null }),
      };

      const url = editingDish
        ? `/api/admin/menu/${editingDish.id}`
        : '/api/admin/menu';
      const method = editingDish ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { item?: MenuItem; error?: string };
      if (!res.ok || !data.item) {
        showToast('error', data.error || 'تعذر حفظ بيانات الصنف.');
        return;
      }

      if (auth.currentUser) {
        await saveMenuItemToFirestore(data.item);
      }

      if (editingDish) {
        setMenu((prev) => prev.map((m) => (m.id === data.item!.id ? data.item! : m)));
        showToast('success', 'تم تحديث الصنف بنجاح.');
      } else {
        setMenu((prev) => [...prev, data.item!]);
        showToast('success', 'تمت إضافة الصنف الجديد بنجاح.');
      }
      setDishModalOpen(false);
      onStoreDataChanged();
    } catch {
      showToast('error', 'حدث خطأ أثناء حفظ الصنف.');
    } finally {
      setSavingDish(false);
    }
  };

  const handleToggleAvailability = async (item: MenuItem) => {
    if (!authToken) return;
    try {
      const nextAvailable = !item.available;
      const res = await fetch(`/api/admin/menu/${item.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ available: nextAvailable }),
      });
      const data = (await res.json()) as { item?: MenuItem; error?: string };
      const updatedItem: MenuItem = data.item || { ...item, available: nextAvailable };

      if (auth.currentUser) {
        await saveMenuItemToFirestore(updatedItem);
      }

      setMenu((prev) => prev.map((m) => (m.id === updatedItem.id ? updatedItem : m)));
      onStoreDataChanged();
      showToast(
        'success',
        updatedItem.available
          ? `تم فتح "${updatedItem.name}" للطلب.`
          : `تم قفل "${updatedItem.name}" مؤقتاً.`
      );
    } catch {
      showToast('error', 'تعذر تحديث الحالة.');
    }
  };

  const handleDeleteDish = async (id: string) => {
    if (!authToken) return;
    try {
      await fetch(`/api/admin/menu/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (auth.currentUser) {
        await deleteMenuItemFromFirestore(id);
      }
      setMenu((prev) => prev.filter((m) => m.id !== id));
      setConfirmDeleteId(null);
      onStoreDataChanged();
      showToast('success', 'تم حذف الصنف من المنيو.');
    } catch {
      showToast('error', 'حدث خطأ أثناء الحذف.');
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!authToken) return;
    try {
      await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ status }),
      });
      if (auth.currentUser) {
        await updateOrderStatusInFirestore(orderId, status);
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status } : o))
      );
      showToast('success', `تم تحديث حالة الطلب #${orderId} إلى "${status}".`);
    } catch {
      showToast('error', 'تعذر الاتصال بالخادم.');
    }
  };

  const handleSaveWhatsapp = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setSavingWhatsapp(true);
    try {
      const res = await fetch('/api/admin/whatsapp', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          kafr_el_sheikh: kafrWhatsappInput,
          el_mahalla: mahallaWhatsappInput,
        }),
      });
      const data = (await res.json()) as {
        branchWhatsApp?: BranchWhatsAppMap;
        error?: string;
      };
      if (!res.ok || !data.branchWhatsApp) {
        showToast('error', data.error || 'تعذر تحديث أرقام الواتساب.');
        return;
      }

      if (auth.currentUser) {
        await saveBranchWhatsAppToFirestore(data.branchWhatsApp);
      }

      setBranchWhatsApp(data.branchWhatsApp);
      setKafrWhatsappInput(data.branchWhatsApp.kafr_el_sheikh);
      setMahallaWhatsappInput(data.branchWhatsApp.el_mahalla);
      onStoreDataChanged();
      showToast('success', 'تم حفظ أرقام واتساب الفروع بنجاح.');
    } catch {
      showToast('error', 'حدث خطأ أثناء حفظ أرقام الواتساب.');
    } finally {
      setSavingWhatsapp(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setSavingPassword(true);
    try {
      const res = await fetch('/api/admin/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ oldPassword, newPassword, confirmPassword }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok) {
        showToast('error', data.error || 'تعذر تغيير كلمة المرور.');
        return;
      }
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('success', data.message || 'تم تغيير كلمة المرور بنجاح.');
    } catch {
      showToast('error', 'حدث خطأ أثناء تغيير كلمة المرور.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handlePrintOrder = (order: OrderRecord) => {
    setPrintingOrder(order);
    window.setTimeout(() => {
      window.print();
    }, 120);
  };

  const filteredMenu = useMemo(() => {
    return menu.filter((item) => {
      const catMatch = categoryFilter === 'الكل' || item.category === categoryFilter;
      const q = searchMenu.trim().toLowerCase();
      const textMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [menu, categoryFilter, searchMenu]);

  // Daily Sales Summary calculation
  const dailySummary = useMemo(() => {
    const todayStr = new Date().toDateString();
    const todaysOrders = orders.filter(
      (o) => new Date(o.createdAt).toDateString() === todayStr
    );
    const totalSales = todaysOrders.reduce((s, o) => s + o.total, 0);
    const kafrOrders = todaysOrders.filter((o) => o.branchId === 'kafr_el_sheikh');
    const mahallaOrders = todaysOrders.filter((o) => o.branchId === 'el_mahalla');

    const itemQtyMap = new Map<string, number>();
    for (const o of todaysOrders) {
      for (const it of o.items) {
        const label = it.size ? `${it.name} (${it.size})` : it.name;
        itemQtyMap.set(label, (itemQtyMap.get(label) || 0) + it.quantity);
      }
    }
    const topDishes = Array.from(itemQtyMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    return {
      count: todaysOrders.length,
      totalSales,
      kafrCount: kafrOrders.length,
      kafrSales: kafrOrders.reduce((s, o) => s + o.total, 0),
      mahallaCount: mahallaOrders.length,
      mahallaSales: mahallaOrders.reduce((s, o) => s + o.total, 0),
      topDishes,
    };
  }, [orders]);

  // Strict Authentication Gate: Nothing inside dashboard renders without authToken
  if (!authToken) {
    return (
      <section className="min-h-[calc(100vh-4rem)] bg-[#FAF7F2] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#DFD4C8] shadow-lg overflow-hidden">
          <div className="bg-[#5A0A14] text-white p-6 text-center space-y-3 border-b-4 border-yellow-400">
            <img
              src={RESTAURANT_LOGO_PATH}
              alt="شعار واحة علاء الدين"
              className="w-20 h-20 rounded-xl object-cover mx-auto border border-yellow-400/60"
            />
            <div>
              <h1 className="text-xl font-extrabold text-white">
                لوحة تحكم إدارة المطعم
              </h1>
              <p className="text-xs text-yellow-300 mt-1">
                خاصة بأصحاب مطعم واحة علاء الدين فقط
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="p-6 space-y-4">
            {loginError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-300 text-red-900 text-xs sm:text-sm font-bold rounded-xl p-3"
              >
                {loginError}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-phone"
                className="block text-xs font-extrabold text-[#161110] mb-1.5"
              >
                رقم التليفون
              </label>
              <input
                id="admin-phone"
                type="tel"
                required
                value={loginPhone}
                onChange={(e) => setLoginPhone(e.target.value)}
                placeholder="أدخل رقم تليفون الإدارة"
                className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-4 py-3 text-sm tabular-nums focus:outline-none focus:border-[#991B1B]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-extrabold text-[#161110] mb-1.5"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور"
                  className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-4 py-3 pl-11 text-sm focus:outline-none focus:border-[#991B1B]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-label={showLoginPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6E5F57] hover:text-[#161110] cursor-pointer"
                >
                  {showLoginPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full min-h-[48px] bg-[#991B1B] hover:bg-[#7A0C18] disabled:opacity-60 text-yellow-300 font-extrabold text-base rounded-xl px-5 py-3 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{loggingIn ? 'جاري التحقق...' : 'دخول لوحة التحكم'}</span>
            </button>

            <button
              type="button"
              onClick={onBackToStore}
              className="w-full py-2.5 text-sm font-bold text-[#5C4E47] hover:text-[#991B1B] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>العودة لموقع المطعم</span>
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Admin Header */}
      <div className="no-print bg-[#5A0A14] text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-4 border-yellow-400">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white">
            لوحة تحكم واحة علاء الدين
          </h1>
          <p className="text-xs sm:text-sm text-yellow-300 mt-0.5 tabular-nums">
            واتساب كفر الشيخ: {branchWhatsApp.kafr_el_sheikh} · واتساب المحلة:{' '}
            {branchWhatsApp.el_mahalla} · الأصناف: {menu.length}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToStore}
            className="bg-white/10 hover:bg-white/20 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>عرض الموقع</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="bg-yellow-400 hover:bg-yellow-300 text-[#161110] font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </div>

      {/* Firebase Cloud Sync Bar */}
      <div className="no-print bg-white rounded-2xl border border-[#DFD4C8] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <Cloud className="w-5 h-5 text-[#991B1B] shrink-0 mt-0.5 sm:mt-0" />
          <div className="text-xs sm:text-sm">
            {firebaseUser ? (
              <p className="font-bold text-emerald-800">
                الحفظ السحابي الدائم مفعل ({firebaseUser.email}) — جميع تعديلات المنيو والأوردرات محفوظة في السحابة.
              </p>
            ) : (
              <p className="font-bold text-[#4A3F3A]">
                فعّل الحفظ السحابي الدائم لحفظ تعديلات المنيو والأوردرات وأرقام الواتساب للأبد.
              </p>
            )}
          </div>
        </div>

        {!firebaseUser && (
          <button
            type="button"
            onClick={() => void handleConnectFirebaseCloud()}
            disabled={connectingCloud}
            className="bg-[#991B1B] hover:bg-[#7A0C18] text-yellow-300 font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
          >
            {connectingCloud
              ? 'جاري الربط...'
              : 'تفعيل الحفظ السحابي الدائم (Google)'}
          </button>
        )}
      </div>

      {/* Feedback Banner */}
      {statusMessage && (
        <div
          role="status"
          className={`no-print rounded-xl p-3.5 text-sm font-bold border ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-red-50 border-red-300 text-red-900'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Dashboard Tabs */}
      <div className="no-print flex flex-wrap items-center gap-2 border-b border-[#E2D6C9] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('menu')}
          className={`px-5 py-2.5 rounded-xl text-sm font-extrabold flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'menu'
              ? 'bg-[#991B1B] text-yellow-300'
              : 'bg-white text-[#161110] border border-[#DFD4C8] hover:border-[#991B1B]'
          }`}
        >
          <Utensils className="w-4 h-4" />
          <span>إدارة المنيو ({menu.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('orders');
            void fetchDashboard(authToken);
          }}
          className={`px-5 py-2.5 rounded-xl text-sm font-extrabold flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'orders'
              ? 'bg-[#991B1B] text-yellow-300'
              : 'bg-white text-[#161110] border border-[#DFD4C8] hover:border-[#991B1B]'
          }`}
        >
          <PackageCheck className="w-4 h-4" />
          <span>الأوردرات والمبيعات ({orders.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`px-5 py-2.5 rounded-xl text-sm font-extrabold flex items-center gap-2 cursor-pointer transition-colors ${
            activeTab === 'settings'
              ? 'bg-[#991B1B] text-yellow-300'
              : 'bg-white text-[#161110] border border-[#DFD4C8] hover:border-[#991B1B]'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          <span>واتساب الفروع وكلمة المرور</span>
        </button>
      </div>

      {/* Tab 1: Menu Management */}
      {activeTab === 'menu' && (
        <div className="no-print space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'الكل' | MenuCategory)
                }
                aria-label="تصفية حسب القسم"
                className="bg-white border border-[#DFD4C8] rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#161110]"
              >
                <option value="الكل">كل الأقسام</option>
                {MENU_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <input
                type="search"
                value={searchMenu}
                onChange={(e) => setSearchMenu(e.target.value)}
                placeholder="بحث بالاسم..."
                className="bg-white border border-[#DFD4C8] rounded-xl px-3.5 py-2.5 text-sm flex-1 min-w-[200px] max-w-xs"
              />
            </div>

            <button
              type="button"
              onClick={openAddDishModal}
              className="bg-yellow-400 hover:bg-yellow-300 text-[#161110] font-extrabold text-sm px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة أكلة جديدة</span>
            </button>
          </div>

          {loadingDashboard ? (
            <p className="text-center py-10 font-bold text-[#5C4E47]">
              جاري التحميل...
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMenu.map((item) => (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-[#DFD4C8] p-4 flex gap-4 items-start"
                >
                  <img
                    src={item.image}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-24 h-24 rounded-xl object-cover shrink-0 bg-[#FAF7F2] border border-[#E7DDD2]"
                  />

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-extrabold text-base text-[#161110]">
                          {item.name}
                        </h3>
                        <p className="text-xs text-[#6E5F57]">{item.category}</p>
                      </div>
                      <span
                        className={`text-xs font-extrabold px-2.5 py-1 rounded-lg ${
                          item.available
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-red-50 text-red-800 border border-red-200'
                        }`}
                      >
                        {item.available ? 'متاح' : 'مقفول (خلص)'}
                      </span>
                    </div>

                    {item.description && (
                      <p className="text-xs text-[#4A3F3A] line-clamp-2">
                        {item.description}
                      </p>
                    )}

                    <p className="text-xs sm:text-sm font-extrabold text-[#991B1B] tabular-nums">
                      {item.sizePrices
                        ? `ربع ${item.sizePrices.ربع}ج · ثلث ${item.sizePrices.ثلث}ج · نص ${item.sizePrices.نص}ج · كيلو ${item.sizePrices.كيلو}ج`
                        : `${item.price} ج`}
                    </p>

                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditDishModal(item)}
                        className="text-xs font-bold bg-[#FAF7F2] hover:bg-[#EFE6DC] border border-[#DFD4C8] text-[#161110] px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>تعديل</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleAvailability(item)}
                        className={`text-xs font-bold px-3 py-1.5 rounded-lg border cursor-pointer ${
                          item.available
                            ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                            : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-900'
                        }`}
                      >
                        {item.available ? 'قفل الصنف' : 'فتح الصنف'}
                      </button>

                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteDish(item.id)}
                            className="text-xs font-extrabold bg-red-700 text-white px-2.5 py-1.5 rounded-lg cursor-pointer"
                          >
                            تأكيد الحذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-xs font-bold bg-neutral-100 text-neutral-700 px-2.5 py-1.5 rounded-lg cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="text-xs font-bold text-red-700 hover:bg-red-50 px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Daily Sales Summary + Orders + Print Invoice */}
      {activeTab === 'orders' && (
        <div className="no-print space-y-6">
          {/* Daily Sales Summary Cards */}
          <div className="space-y-3">
            <h2 className="text-lg font-extrabold text-[#161110]">
              ملخص مبيعات اليوم
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white rounded-2xl border border-[#DFD4C8] p-4 space-y-1">
                <p className="text-xs font-bold text-[#6E5F57]">أوردرات اليوم</p>
                <p className="text-2xl font-extrabold text-[#161110] tabular-nums">
                  {dailySummary.count}
                </p>
              </div>
              <div className="bg-[#5A0A14] text-white rounded-2xl p-4 space-y-1">
                <p className="text-xs font-bold text-yellow-300">إجمالي مبيعات اليوم</p>
                <p className="text-2xl font-extrabold text-white tabular-nums">
                  {dailySummary.totalSales} ج
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#DFD4C8] p-4 space-y-1">
                <p className="text-xs font-bold text-[#6E5F57]">فرع كفر الشيخ اليوم</p>
                <p className="text-lg font-extrabold text-[#991B1B] tabular-nums">
                  {dailySummary.kafrSales} ج ({dailySummary.kafrCount} أوردر)
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#DFD4C8] p-4 space-y-1">
                <p className="text-xs font-bold text-[#6E5F57]">فرع المحلة اليوم</p>
                <p className="text-lg font-extrabold text-[#991B1B] tabular-nums">
                  {dailySummary.mahallaSales} ج ({dailySummary.mahallaCount} أوردر)
                </p>
              </div>
            </div>

            {dailySummary.topDishes.length > 0 && (
              <div className="bg-white rounded-xl border border-[#DFD4C8] px-4 py-3 text-xs sm:text-sm flex flex-wrap items-center gap-3">
                <strong className="text-[#991B1B]">الأكثر طلباً اليوم:</strong>
                {dailySummary.topDishes.map(([dish, qty], idx) => (
                  <span key={dish} className="font-bold text-[#161110] tabular-nums">
                    {idx > 0 ? '· ' : ''}
                    {dish} ({qty})
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Orders List Header */}
          <div className="flex items-center justify-between pt-2 border-t border-[#E2D6C9]">
            <h2 className="text-lg font-extrabold text-[#161110]">
              الأوردرات الواردة
            </h2>
            <button
              type="button"
              onClick={() => void fetchDashboard(authToken)}
              className="text-xs sm:text-sm font-bold bg-white border border-[#DFD4C8] px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 hover:border-[#991B1B] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>تحديث الأوردرات</span>
            </button>
          </div>

          {orders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#DFD4C8] p-10 text-center text-[#5C4E47] font-bold">
              لا توجد أوردرات مسجلة حتى الآن.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-[#DFD4C8] p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0E8DF] pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-base text-[#991B1B] tabular-nums">
                          #{order.id}
                        </span>
                        <span className="text-xs font-bold text-[#4A3F3A]">
                          {order.branchName} ·{' '}
                          {formatOrderTypeLabel(order.orderType, order.tableNumber)}
                        </span>
                      </div>
                      <p className="text-xs text-[#6E5F57] mt-0.5 tabular-nums">
                        {new Date(order.createdAt).toLocaleString('ar-EG')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handlePrintOrder(order)}
                        className="text-xs font-extrabold bg-yellow-400 hover:bg-yellow-300 text-[#161110] px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>طباعة الفاتورة</span>
                      </button>

                      {(['جديد', 'قيد التحضير', 'تم التسليم'] as OrderStatus[]).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => void handleUpdateOrderStatus(order.id, st)}
                            className={`text-xs font-bold px-3 py-1.5 rounded-lg border cursor-pointer ${
                              order.status === st
                                ? 'bg-[#991B1B] text-yellow-300 border-[#991B1B]'
                                : 'bg-[#FAF7F2] text-[#161110] border-[#DFD4C8]'
                            }`}
                          >
                            {st}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div className="space-y-1">
                      <p>
                        <strong>العميل:</strong> {order.customerName}
                      </p>
                      <p className="tabular-nums">
                        <strong>التليفون:</strong>{' '}
                        <a
                          href={`tel:${order.phone}`}
                          className="text-[#991B1B] font-bold underline"
                        >
                          {order.phone}
                        </a>
                      </p>
                      {order.orderType === 'delivery' && order.address && (
                        <p>
                          <strong>العنوان:</strong> {order.address}
                        </p>
                      )}
                      {order.orderType === 'table' && order.tableNumber && (
                        <p>
                          <strong>رقم الترابيزة:</strong> {order.tableNumber}
                        </p>
                      )}
                      {order.notes && (
                        <p>
                          <strong>ملاحظات:</strong> {order.notes}
                        </p>
                      )}
                    </div>

                    <div className="bg-[#FAF7F2] rounded-xl p-3.5 space-y-1.5">
                      {order.items.map((it, idx) => (
                        <div
                          key={`${it.itemId}-${idx}`}
                          className="flex items-center justify-between text-xs sm:text-sm"
                        >
                          <span>
                            {it.name}
                            {it.size ? ` (${it.size})` : ''} × {it.quantity}
                          </span>
                          <span className="font-bold tabular-nums">
                            {it.lineTotal} ج
                          </span>
                        </div>
                      ))}
                      <div className="pt-2 border-t border-[#E2D6C9] flex items-center justify-between font-extrabold text-[#991B1B] tabular-nums">
                        <span>الإجمالي</span>
                        <span>{order.total} ج</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Per-Branch WhatsApp & Password Settings */}
      {activeTab === 'settings' && (
        <div className="no-print grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Branch WhatsApp Numbers Form */}
          <form
            onSubmit={handleSaveWhatsapp}
            className="bg-white rounded-2xl border border-[#DFD4C8] p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-[#991B1B]">
              <MessageCircle className="w-5 h-5" />
              <h2 className="text-lg font-extrabold">أرقام واتساب الطلبات لكل فرع</h2>
            </div>
            <p className="text-xs sm:text-sm text-[#5C4E47]">
              حدد رقم الواتساب الخاص بكل فرع لاستلام طلبات الزبائن عليه مباشرة.
            </p>

            <div>
              <label
                htmlFor="settings-whatsapp-kafr"
                className="block text-xs font-extrabold text-[#161110] mb-1.5"
              >
                واتساب فرع كفر الشيخ
              </label>
              <input
                id="settings-whatsapp-kafr"
                type="tel"
                required
                value={kafrWhatsappInput}
                onChange={(e) => setKafrWhatsappInput(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-4 py-3 text-sm tabular-nums focus:outline-none focus:border-[#991B1B]"
              />
            </div>

            <div>
              <label
                htmlFor="settings-whatsapp-mahalla"
                className="block text-xs font-extrabold text-[#161110] mb-1.5"
              >
                واتساب فرع المحلة
              </label>
              <input
                id="settings-whatsapp-mahalla"
                type="tel"
                required
                value={mahallaWhatsappInput}
                onChange={(e) => setMahallaWhatsappInput(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-4 py-3 text-sm tabular-nums focus:outline-none focus:border-[#991B1B]"
              />
            </div>

            <button
              type="submit"
              disabled={savingWhatsapp}
              className="bg-[#991B1B] hover:bg-[#7A0C18] text-yellow-300 font-extrabold text-sm px-6 py-3 rounded-xl inline-flex items-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{savingWhatsapp ? 'جاري الحفظ...' : 'حفظ أرقام الواتساب'}</span>
            </button>
          </form>

          {/* Change Password Form */}
          <form
            onSubmit={handleChangePassword}
            className="bg-white rounded-2xl border border-[#DFD4C8] p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-[#991B1B]">
              <KeyRound className="w-5 h-5" />
              <h2 className="text-lg font-extrabold">تغيير كلمة مرور لوحة التحكم</h2>
            </div>

            <div>
              <label
                htmlFor="old-password"
                className="block text-xs font-extrabold text-[#161110] mb-1.5"
              >
                الباسورد القديم
              </label>
              <input
                id="old-password"
                type="password"
                required
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#991B1B]"
              />
            </div>

            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-extrabold text-[#161110] mb-1.5"
              >
                الباسورد الجديد
              </label>
              <input
                id="new-password"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#991B1B]"
              />
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-xs font-extrabold text-[#161110] mb-1.5"
              >
                تأكيد الباسورد الجديد
              </label>
              <input
                id="confirm-password"
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-[#991B1B]"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="bg-yellow-400 hover:bg-yellow-300 text-[#161110] font-extrabold text-sm px-6 py-3 rounded-xl inline-flex items-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{savingPassword ? 'جاري الحفظ...' : 'حفظ الباسورد الجديد'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Printable Order Invoice (visible strictly during @media print) */}
      {printingOrder && (
        <div
          id="order-receipt-printable"
          className="hidden print:block text-right text-sm space-y-3 border border-black p-4"
        >
          <div className="text-center border-b border-dashed border-black pb-3 space-y-1">
            <img
              src={RESTAURANT_LOGO_PATH}
              alt="شعار واحة علاء الدين"
              className="w-14 h-14 mx-auto rounded-lg object-cover"
            />
            <h2 className="text-lg font-extrabold">واحة علاء الدين</h2>
            <p className="text-xs">للمأكولات البدوية والمشويات</p>
            <p className="text-xs font-bold">{printingOrder.branchName}</p>
          </div>

          <div className="text-xs space-y-1 border-b border-dashed border-black pb-2">
            <p>
              <strong>رقم الفاتورة:</strong> #{printingOrder.id}
            </p>
            <p>
              <strong>التاريخ:</strong>{' '}
              {new Date(printingOrder.createdAt).toLocaleString('ar-EG')}
            </p>
            <p>
              <strong>نوع الطلب:</strong>{' '}
              {formatOrderTypeLabel(
                printingOrder.orderType,
                printingOrder.tableNumber
              )}
            </p>
            <p>
              <strong>العميل:</strong> {printingOrder.customerName}
            </p>
            <p>
              <strong>التليفون:</strong> {printingOrder.phone}
            </p>
            {printingOrder.address && (
              <p>
                <strong>العنوان:</strong> {printingOrder.address}
              </p>
            )}
            {printingOrder.notes && (
              <p>
                <strong>ملاحظات:</strong> {printingOrder.notes}
              </p>
            )}
          </div>

          <div className="space-y-1.5 border-b border-dashed border-black pb-2 text-xs">
            {printingOrder.items.map((it, idx) => (
              <div key={`${it.itemId}-${idx}`} className="flex justify-between">
                <span>
                  {it.name}
                  {it.size ? ` (${it.size})` : ''} × {it.quantity}
                </span>
                <span className="font-bold tabular-nums">{it.lineTotal} ج</span>
              </div>
            ))}
          </div>

          <div className="flex justify-between font-extrabold text-base pt-1 tabular-nums">
            <span>الإجمالي المطلوب</span>
            <span>{printingOrder.total} ج</span>
          </div>
        </div>
      )}

      {/* Add / Edit Dish Modal */}
      {dishModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-[#DFD4C8] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-[#5A0A14] text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-extrabold text-base text-yellow-300">
                {editingDish ? `تعديل: ${editingDish.name}` : 'إضافة أكلة جديدة للمنيو'}
              </h3>
              <button
                type="button"
                onClick={() => setDishModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveDish}
              className="p-5 overflow-y-auto space-y-4 text-sm"
            >
              <div>
                <label className="block text-xs font-extrabold mb-1">اسم الأكلة *</label>
                <input
                  type="text"
                  required
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3.5 py-2.5"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1">القسم *</label>
                <select
                  value={dishCategory}
                  onChange={(e) => setDishCategory(e.target.value as MenuCategory)}
                  className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3.5 py-2.5 font-bold"
                >
                  {MENU_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1">
                  التفاصيل تحت الأكلة (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={dishDescription}
                  onChange={(e) => setDishDescription(e.target.value)}
                  className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3.5 py-2"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="dish-has-sizes"
                  type="checkbox"
                  checked={dishHasSizes}
                  onChange={(e) => setDishHasSizes(e.target.checked)}
                />
                <label htmlFor="dish-has-sizes" className="text-xs font-extrabold">
                  الأكلة لها 4 أوزان (ربع / ثلث / نص / كيلو)
                </label>
              </div>

              {dishHasSizes ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {GRILL_SIZES.map((sz) => (
                    <div key={sz}>
                      <label className="block text-xs font-bold mb-1">
                        سعر {sz}
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={dishSizePrices[sz] || ''}
                        onChange={(e) =>
                          setDishSizePrices((prev) => ({
                            ...prev,
                            [sz]: Number(e.target.value),
                          }))
                        }
                        className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3 py-2 tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-extrabold mb-1">
                    السعر (جنيه) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={dishPrice}
                    onChange={(e) => setDishPrice(e.target.value)}
                    className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3.5 py-2.5 tabular-nums"
                  />
                </div>
              )}

              {/* Image Editor */}
              <div className="space-y-2 border-t border-[#F0E8DF] pt-3">
                <label className="block text-xs font-extrabold">صورة الأكلة</label>
                <div className="flex items-center gap-3">
                  <img
                    src={dishImage}
                    alt="معاينة الصورة"
                    className="w-16 h-16 rounded-xl object-cover border border-[#DFD4C8]"
                  />
                  <label className="bg-[#FAF7F2] hover:bg-[#EFE6DC] border border-[#DFD4C8] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{uploadingImage ? 'جاري الرفع...' : 'رفع صورة من الجهاز'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <select
                  value={
                    PRESET_IMAGE_OPTIONS.some((p) => p.url === dishImage)
                      ? dishImage
                      : ''
                  }
                  onChange={(e) => {
                    if (e.target.value) setDishImage(e.target.value);
                  }}
                  className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3.5 py-2 text-xs font-bold"
                >
                  <option value="">أو اختر من صور المطعم الجاهزة...</option>
                  {PRESET_IMAGE_OPTIONS.map((p) => (
                    <option key={p.url} value={p.url}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={savingDish}
                  className="flex-1 min-h-[44px] bg-[#991B1B] hover:bg-[#7A0C18] text-yellow-300 font-extrabold rounded-xl px-5 py-2.5 cursor-pointer"
                >
                  {savingDish ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
                <button
                  type="button"
                  onClick={() => setDishModalOpen(false)}
                  className="px-5 min-h-[44px] bg-[#FAF7F2] border border-[#DFD4C8] font-bold rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
