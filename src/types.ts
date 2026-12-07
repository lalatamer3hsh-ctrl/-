export type BranchId = 'kafr_el_sheikh' | 'el_mahalla';

export type OrderType = 'delivery' | 'pickup' | 'table';

export type MenuCategory =
  | 'الصواني'
  | 'المشويات'
  | 'ركن الشواية'
  | 'المندي'
  | 'وجبات الواحة'
  | 'سندوتشات'
  | 'محاشي'
  | 'مكرونات'
  | 'طواجن'
  | 'الشوربة'
  | 'المأكولات البدوية';

export type GrillSize = 'ربع' | 'ثلث' | 'نص' | 'كيلو';

export interface SizePrices {
  ربع: number;
  ثلث: number;
  نص: number;
  كيلو: number;
}

export interface MenuItem {
  id: string;
  category: MenuCategory;
  name: string;
  description: string;
  price: number | null;
  sizePrices?: SizePrices;
  image: string;
  imagePosition?: string;
  imageScale?: number;
  available: boolean;
}

export interface BranchInfo {
  id: BranchId;
  name: string;
  shortName: string;
  address: string;
  phones: string[];
}

export interface BranchWhatsAppMap {
  kafr_el_sheikh: string;
  el_mahalla: string;
}

export interface CartItem {
  cartKey: string;
  itemId: string;
  name: string;
  category: MenuCategory;
  size?: GrillSize;
  unitPrice: number;
  quantity: number;
  image: string;
}

export type OrderStatus = 'جديد' | 'قيد التحضير' | 'تم التسليم';

export interface OrderItemRecord {
  itemId: string;
  name: string;
  size?: GrillSize;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderRecord {
  id: string;
  createdAt: string;
  branchId: BranchId;
  branchName: string;
  orderType: OrderType;
  customerName: string;
  phone: string;
  address: string;
  tableNumber: string;
  notes: string;
  items: OrderItemRecord[];
  total: number;
  status: OrderStatus;
}

export interface StorePublicData {
  menu: MenuItem[];
  whatsappNumber: string;
  branchWhatsApp: BranchWhatsAppMap;
  branches: BranchInfo[];
}
