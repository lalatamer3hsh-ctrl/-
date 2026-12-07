import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_WHATSAPP_NUMBER, MENU_CATEGORIES } from '../data/initialMenu.ts';
import { db, handleFirestoreError, OperationType } from '../firebase.ts';
import type {
  BranchWhatsAppMap,
  MenuItem,
  OrderRecord,
  OrderStatus,
} from '../types.ts';

function normalizeTimestamp(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val) {
    return val;
  }
  return new Date().toISOString();
}

export async function fetchPublicMenuFromFirestore(): Promise<MenuItem[] | null> {
  const path = 'menu';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    if (snap.empty) return null;

    const items = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        category: data.category as MenuItem['category'],
        name: String(data.name || ''),
        description: String(data.description || ''),
        price: typeof data.price === 'number' ? data.price : null,
        ...(data.sizePrices && typeof data.sizePrices === 'object'
          ? { sizePrices: data.sizePrices as MenuItem['sizePrices'] }
          : {}),
        image: String(data.image || ''),
        ...(typeof data.imagePosition === 'string'
          ? { imagePosition: data.imagePosition }
          : {}),
        ...(typeof data.imageScale === 'number'
          ? { imageScale: data.imageScale }
          : {}),
        available: Boolean(data.available),
      } satisfies MenuItem;
    });

    // Preserve canonical category ordering
    const orderMap = new Map(MENU_CATEGORIES.map((c, i) => [c, i]));
    items.sort((a, b) => {
      const ca = orderMap.get(a.category) ?? 99;
      const cb = orderMap.get(b.category) ?? 99;
      if (ca !== cb) return ca - cb;
      return a.id.localeCompare(b.id);
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchBranchWhatsAppFromFirestore(): Promise<BranchWhatsAppMap | null> {
  const path = 'settings/store';
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      kafr_el_sheikh:
        typeof data.whatsappKafrElSheikh === 'string'
          ? data.whatsappKafrElSheikh
          : DEFAULT_WHATSAPP_NUMBER,
      el_mahalla:
        typeof data.whatsappElMahalla === 'string'
          ? data.whatsappElMahalla
          : DEFAULT_WHATSAPP_NUMBER,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function submitOrderToFirestore(order: OrderRecord): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    const payload = {
      id: order.id,
      branchId: order.branchId,
      branchName: order.branchName.slice(0, 60),
      orderType: order.orderType,
      customerName: order.customerName.slice(0, 120),
      phone: order.phone.slice(0, 20),
      address: (order.address || '').slice(0, 300),
      tableNumber: (order.tableNumber || '').slice(0, 30),
      notes: (order.notes || '').slice(0, 500),
      items: order.items.slice(0, 40).map((it) => ({
        itemId: it.itemId,
        name: it.name,
        ...(it.size ? { size: it.size } : {}),
        unitPrice: it.unitPrice,
        quantity: it.quantity,
        lineTotal: it.lineTotal,
      })),
      total: order.total,
      status: 'جديد' as const,
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'orders', order.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedFirestoreIfEmpty(
  menu: MenuItem[],
  branchWhatsApp: BranchWhatsAppMap
): Promise<boolean> {
  const path = 'menu';
  try {
    const existingMenu = await getDocs(query(collection(db, path), limit(1)));
    const existingSettings = await getDoc(doc(db, 'settings', 'store'));

    let seededSomething = false;
    if (existingMenu.empty && menu.length > 0) {
      const batch = writeBatch(db);
      for (const item of menu) {
        const ref = doc(db, 'menu', item.id);
        batch.set(ref, {
          id: item.id,
          category: item.category,
          name: item.name.slice(0, 120),
          description: (item.description || '').slice(0, 500),
          price: item.price ?? null,
          ...(item.sizePrices ? { sizePrices: item.sizePrices } : {}),
          image: item.image.slice(0, 1000),
          ...(item.imagePosition ? { imagePosition: item.imagePosition } : {}),
          ...(typeof item.imageScale === 'number'
            ? { imageScale: item.imageScale }
            : {}),
          available: item.available,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      seededSomething = true;
    }

    if (!existingSettings.exists()) {
      await setDoc(doc(db, 'settings', 'store'), {
        whatsappKafrElSheikh: branchWhatsApp.kafr_el_sheikh,
        whatsappElMahalla: branchWhatsApp.el_mahalla,
        updatedAt: serverTimestamp(),
      });
      seededSomething = true;
    }
    return seededSomething;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMenuItemToFirestore(item: MenuItem): Promise<void> {
  const path = `menu/${item.id}`;
  try {
    await setDoc(doc(db, 'menu', item.id), {
      id: item.id,
      category: item.category,
      name: item.name.slice(0, 120),
      description: (item.description || '').slice(0, 500),
      price: item.price ?? null,
      ...(item.sizePrices ? { sizePrices: item.sizePrices } : {}),
      image: item.image.slice(0, 1000),
      ...(item.imagePosition ? { imagePosition: item.imagePosition } : {}),
      ...(typeof item.imageScale === 'number'
        ? { imageScale: item.imageScale }
        : {}),
      available: item.available,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMenuItemFromFirestore(id: string): Promise<void> {
  const path = `menu/${id}`;
  try {
    await deleteDoc(doc(db, 'menu', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveBranchWhatsAppToFirestore(
  branchWhatsApp: BranchWhatsAppMap
): Promise<void> {
  const path = 'settings/store';
  try {
    await setDoc(doc(db, 'settings', 'store'), {
      whatsappKafrElSheikh: branchWhatsApp.kafr_el_sheikh,
      whatsappElMahalla: branchWhatsApp.el_mahalla,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchOrdersFromFirestore(): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        createdAt: normalizeTimestamp(data.createdAt),
        branchId: data.branchId as OrderRecord['branchId'],
        branchName: String(data.branchName || ''),
        orderType: (data.orderType as OrderRecord['orderType']) || 'delivery',
        customerName: String(data.customerName || ''),
        phone: String(data.phone || ''),
        address: String(data.address || ''),
        tableNumber: String(data.tableNumber || ''),
        notes: String(data.notes || ''),
        items: Array.isArray(data.items)
          ? (data.items as OrderRecord['items'])
          : [],
        total: typeof data.total === 'number' ? data.total : 0,
        status: (data.status as OrderStatus) || 'جديد',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderStatusInFirestore(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
