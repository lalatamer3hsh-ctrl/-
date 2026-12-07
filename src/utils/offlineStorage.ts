import type {
  BranchId,
  BranchInfo,
  BranchWhatsAppMap,
  CartItem,
  MenuItem,
  OrderRecord,
} from '../types.ts';

const OFFLINE_STORE_CACHE_KEY = 'wahat_cached_store_v1';
const CART_STORAGE_KEY = 'wahat_cart_v1';
const BRANCH_STORAGE_KEY = 'wahat_branch_v1';
const OFFLINE_OUTBOX_KEY = 'wahat_offline_outbox_v1';

export interface CachedStorePayload {
  menu: MenuItem[];
  branchWhatsApp: BranchWhatsAppMap;
  branches: BranchInfo[];
  cachedAt: string;
}

export function loadCachedStore(): CachedStorePayload | null {
  try {
    const raw = window.localStorage.getItem(OFFLINE_STORE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedStorePayload>;
    if (!parsed || !Array.isArray(parsed.menu) || parsed.menu.length === 0) {
      return null;
    }
    return {
      menu: parsed.menu,
      branchWhatsApp: parsed.branchWhatsApp || {
        kafr_el_sheikh: '01000441667',
        el_mahalla: '01000441667',
      },
      branches: Array.isArray(parsed.branches) ? parsed.branches : [],
      cachedAt: typeof parsed.cachedAt === 'string' ? parsed.cachedAt : '',
    };
  } catch {
    return null;
  }
}

export function saveCachedStore(payload: {
  menu: MenuItem[];
  branchWhatsApp: BranchWhatsAppMap;
  branches: BranchInfo[];
}): void {
  try {
    const data: CachedStorePayload = {
      ...payload,
      cachedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(OFFLINE_STORE_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

export function saveCart(cart: CartItem[]): void {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedBranch(): BranchId {
  try {
    const raw = window.localStorage.getItem(BRANCH_STORAGE_KEY);
    if (raw === 'kafr_el_sheikh' || raw === 'el_mahalla') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'kafr_el_sheikh';
}

export function saveSelectedBranch(branchId: BranchId): void {
  try {
    window.localStorage.setItem(BRANCH_STORAGE_KEY, branchId);
  } catch {
    // Ignore storage errors
  }
}

export function loadOfflineOutbox(): OrderRecord[] {
  try {
    const raw = window.localStorage.getItem(OFFLINE_OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OrderRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineOutbox(orders: OrderRecord[]): void {
  try {
    window.localStorage.setItem(OFFLINE_OUTBOX_KEY, JSON.stringify(orders));
  } catch {
    // Ignore storage errors
  }
}

export function enqueueOfflineOrder(order: OrderRecord): OrderRecord[] {
  const existing = loadOfflineOutbox();
  const deduped = existing.filter((o) => o.id !== order.id);
  const next = [...deduped, order];
  saveOfflineOutbox(next);
  return next;
}

