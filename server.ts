import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  BRANCHES,
  DEFAULT_WHATSAPP_NUMBER,
  INITIAL_MENU,
  MENU_CATEGORIES,
} from './src/data/initialMenu.ts';
import type {
  BranchId,
  BranchWhatsAppMap,
  GrillSize,
  MenuCategory,
  MenuItem,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  OrderType,
  SizePrices,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const DB_PATH = path.resolve(DATA_DIR, 'db.json');
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'public', 'uploads');

const ADMIN_PHONE = '01000441667';
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface AdminAuthRecord {
  phone: string;
  salt: string;
  passwordHash: string;
}

interface DatabaseSchema {
  menu: MenuItem[];
  whatsappNumber: string;
  branchWhatsApp?: BranchWhatsAppMap;
  orders: OrderRecord[];
  adminAuth: AdminAuthRecord;
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function createAuthToken(phone: string): string {
  const exp = Date.now() + 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ phone, exp })).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${signature}`;
}

function verifyAuthToken(token: string): { phone: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      phone: string;
      exp: number;
    };
    if (!parsed.phone || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return { phone: parsed.phone };
  } catch {
    return null;
  }
}

function ensureStorage(): DatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const initialPass = process.env.ADMIN_INITIAL_PASSWORD || ADMIN_PHONE;
    const { salt, hash } = hashPassword(initialPass);
    const seed: DatabaseSchema = {
      menu: INITIAL_MENU,
      whatsappNumber: DEFAULT_WHATSAPP_NUMBER,
      branchWhatsApp: {
        kafr_el_sheikh: DEFAULT_WHATSAPP_NUMBER,
        el_mahalla: DEFAULT_WHATSAPP_NUMBER,
      },
      orders: [],
      adminAuth: {
        phone: ADMIN_PHONE,
        salt,
        passwordHash: hash,
      },
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  const parsed = JSON.parse(raw) as DatabaseSchema;
  let migrated = false;
  const initialMap = new Map(INITIAL_MENU.map((m) => [m.id, m]));
  parsed.menu = parsed.menu.map((item) => {
    const def = initialMap.get(item.id);
    if (!def) return item;
    const isCustomUpload = item.image.startsWith('/uploads/');
    if (!isCustomUpload && (item.image !== def.image || item.imagePosition !== def.imagePosition || item.imageScale !== def.imageScale)) {
      migrated = true;
      return {
        ...item,
        image: def.image,
        ...(def.imagePosition ? { imagePosition: def.imagePosition } : { imagePosition: undefined }),
        ...(def.imageScale ? { imageScale: def.imageScale } : { imageScale: undefined }),
      };
    }
    return item;
  });
  if (migrated) {
    writeDb(parsed);
  }
  return parsed;
}

function readDb(): DatabaseSchema {
  return ensureStorage();
}

function writeDb(db: DatabaseSchema): void {
  const tempPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_PATH);
}

function sanitizeImageUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

function isValidCategory(cat: unknown): cat is MenuCategory {
  return typeof cat === 'string' && MENU_CATEGORIES.includes(cat as MenuCategory);
}

function isValidSizePrices(sp: unknown): sp is SizePrices {
  if (!sp || typeof sp !== 'object') return false;
  const obj = sp as Record<string, unknown>;
  const sizes: GrillSize[] = ['ربع', 'ثلث', 'نص', 'كيلو'];
  return sizes.every(
    (s) => typeof obj[s] === 'number' && Number.isFinite(obj[s] as number) && (obj[s] as number) > 0
  );
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'غير مصرح بالدخول. يرجى تسجيل الدخول أولاً.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const session = verifyAuthToken(token);
  if (!session) {
    res.status(401).json({ error: 'انتهت جلسة الدخول. يرجى تسجيل الدخول مرة أخرى.' });
    return;
  }
  next();
}

async function startServer() {
  ensureStorage();

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Public Store Data
  app.get('/api/store', (_req, res) => {
    const db = readDb();
    const branchWhatsApp: BranchWhatsAppMap = db.branchWhatsApp || {
      kafr_el_sheikh: db.whatsappNumber || DEFAULT_WHATSAPP_NUMBER,
      el_mahalla: db.whatsappNumber || DEFAULT_WHATSAPP_NUMBER,
    };
    res.json({
      menu: db.menu,
      whatsappNumber: branchWhatsApp.kafr_el_sheikh,
      branchWhatsApp,
      branches: BRANCHES,
    });
  });

  // Public Order Creation (recalculates prices from server menu)
  app.post('/api/orders', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const customerName =
      typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const orderTypeRaw = typeof body.orderType === 'string' ? body.orderType : 'delivery';
    const orderType: OrderType =
      orderTypeRaw === 'pickup' || orderTypeRaw === 'table' ? orderTypeRaw : 'delivery';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const tableNumber =
      typeof body.tableNumber === 'string' ? body.tableNumber.trim() : '';
    const branchId = body.branchId as BranchId;
    const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!customerName || customerName.length < 2 || customerName.length > 120) {
      res.status(400).json({ error: 'يرجى إدخال الاسم بشكل صحيح.' });
      return;
    }
    if (!/^[0-9+\-\s]{7,20}$/.test(phone)) {
      res.status(400).json({ error: 'يرجى إدخال رقم تليفون صحيح.' });
      return;
    }
    if (orderType === 'delivery' && (!address || address.length < 3 || address.length > 300)) {
      res.status(400).json({ error: 'يرجى إدخال العنوان بالتفصيل.' });
      return;
    }
    if (orderType === 'table' && (!tableNumber || tableNumber.length > 30)) {
      res.status(400).json({ error: 'يرجى إدخال رقم الترابيزة.' });
      return;
    }
    const branch = BRANCHES.find((b) => b.id === branchId);
    if (!branch) {
      res.status(400).json({ error: 'يرجى اختيار الفرع (كفر الشيخ أو المحلة).' });
      return;
    }
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'السلة فارغة. أضف أصنافاً قبل إتمام الطلب.' });
      return;
    }

    const db = readDb();
    const verifiedItems: OrderItemRecord[] = [];
    let total = 0;

    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object') {
        res.status(400).json({ error: 'بيانات الأصناف غير صالحة.' });
        return;
      }
      const itemObj = rawItem as Record<string, unknown>;
      const itemId = typeof itemObj.itemId === 'string' ? itemObj.itemId : '';
      const quantity =
        typeof itemObj.quantity === 'number' ? Math.floor(itemObj.quantity) : 0;
      const size = typeof itemObj.size === 'string' ? (itemObj.size as GrillSize) : undefined;

      const menuItem = db.menu.find((m) => m.id === itemId);
      if (!menuItem) {
        res.status(400).json({ error: 'أحد الأصناف غير موجود في المنيو.' });
        return;
      }
      if (!menuItem.available) {
        res.status(400).json({ error: `الصنف "${menuItem.name}" غير متاح حالياً.` });
        return;
      }
      if (quantity < 1 || quantity > 50) {
        res.status(400).json({ error: 'الكمية غير صالحة.' });
        return;
      }

      let unitPrice: number | null = null;
      if (menuItem.sizePrices) {
        if (!size || !(size in menuItem.sizePrices)) {
          res.status(400).json({ error: `يرجى اختيار الحجم للصنف "${menuItem.name}".` });
          return;
        }
        unitPrice = menuItem.sizePrices[size];
      } else {
        unitPrice = menuItem.price;
      }

      if (unitPrice === null || unitPrice <= 0) {
        res.status(400).json({ error: 'سعر الصنف غير صالح.' });
        return;
      }

      const lineTotal = unitPrice * quantity;
      total += lineTotal;
      verifiedItems.push({
        itemId: menuItem.id,
        name: menuItem.name,
        ...(size ? { size } : {}),
        unitPrice,
        quantity,
        lineTotal,
      });
    }

    const newOrder: OrderRecord = {
      id: `ORD-${Date.now().toString().slice(-6)}`,
      createdAt: new Date().toISOString(),
      branchId: branch.id,
      branchName: branch.name,
      orderType,
      customerName,
      phone,
      address: orderType === 'delivery' ? address : '',
      tableNumber: orderType === 'table' ? tableNumber : '',
      notes: notes.slice(0, 500),
      items: verifiedItems,
      total,
      status: 'جديد',
    };

    db.orders.unshift(newOrder);
    writeDb(db);

    const branchWhatsApp: BranchWhatsAppMap = db.branchWhatsApp || {
      kafr_el_sheikh: db.whatsappNumber || DEFAULT_WHATSAPP_NUMBER,
      el_mahalla: db.whatsappNumber || DEFAULT_WHATSAPP_NUMBER,
    };

    res.status(201).json({
      order: newOrder,
      whatsappNumber: branchWhatsApp[branch.id],
    });
  });

  // Admin Login
  app.post('/api/admin/login', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const db = readDb();
    if (
      phone !== db.adminAuth.phone ||
      !verifyPassword(password, db.adminAuth.salt, db.adminAuth.passwordHash)
    ) {
      res.status(401).json({ error: 'رقم التليفون أو كلمة المرور غير صحيحة.' });
      return;
    }

    const token = createAuthToken(db.adminAuth.phone);
    res.json({ token, phone: db.adminAuth.phone });
  });

  // Admin Dashboard Snapshot
  app.get('/api/admin/dashboard', requireAdminAuth, (_req, res) => {
    const db = readDb();
    const branchWhatsApp: BranchWhatsAppMap = db.branchWhatsApp || {
      kafr_el_sheikh: db.whatsappNumber || DEFAULT_WHATSAPP_NUMBER,
      el_mahalla: db.whatsappNumber || DEFAULT_WHATSAPP_NUMBER,
    };
    res.json({
      menu: db.menu,
      whatsappNumber: branchWhatsApp.kafr_el_sheikh,
      branchWhatsApp,
      orders: db.orders,
    });
  });

  // Admin Change Password
  app.post('/api/admin/password', requireAdminAuth, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const oldPassword = typeof body.oldPassword === 'string' ? body.oldPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const confirmPassword =
      typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

    const db = readDb();
    if (!verifyPassword(oldPassword, db.adminAuth.salt, db.adminAuth.passwordHash)) {
      res.status(400).json({ error: 'كلمة المرور القديمة غير صحيحة.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 100) {
      res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'كلمة المرور الجديدة وتأكيدها غير متطابقين.' });
      return;
    }

    const { salt, hash } = hashPassword(newPassword);
    db.adminAuth.salt = salt;
    db.adminAuth.passwordHash = hash;
    writeDb(db);

    res.json({ ok: true, message: 'تم تغيير كلمة المرور بنجاح.' });
  });

  // Admin Update Branch WhatsApp Numbers
  app.put('/api/admin/whatsapp', requireAdminAuth, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const kafr =
      typeof body.kafr_el_sheikh === 'string'
        ? body.kafr_el_sheikh.replace(/\s+/g, '')
        : typeof body.whatsappNumber === 'string'
        ? body.whatsappNumber.replace(/\s+/g, '')
        : '';
    const mahalla =
      typeof body.el_mahalla === 'string'
        ? body.el_mahalla.replace(/\s+/g, '')
        : kafr;

    const validPhone = (num: string) =>
      /^01[0-9]{9}$/.test(num) || /^[0-9]{8,15}$/.test(num);

    if (!validPhone(kafr) || !validPhone(mahalla)) {
      res.status(400).json({ error: 'يرجى إدخال أرقام واتساب صحيحة لكلا الفرعين.' });
      return;
    }

    const db = readDb();
    db.whatsappNumber = kafr;
    db.branchWhatsApp = {
      kafr_el_sheikh: kafr,
      el_mahalla: mahalla,
    };
    writeDb(db);

    res.json({
      whatsappNumber: kafr,
      branchWhatsApp: db.branchWhatsApp,
    });
  });

  // Admin Upload Dish Image
  app.post('/api/admin/upload', requireAdminAuth, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
    const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WEBP.' });
      return;
    }
    const ext = match[1] === 'jpg' ? 'jpeg' : match[1];
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 3 * 1024 * 1024) {
      res.status(400).json({ error: 'حجم الصورة يجب ألا يتجاوز 3 ميجابايت.' });
      return;
    }

    const filename = `dish_${crypto.randomUUID()}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'مسار الملف غير صالح.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.json({ imageUrl: `/uploads/${filename}` });
  });

  // Admin Add Dish
  app.post('/api/admin/menu', requireAdminAuth, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const category = body.category;
    const description =
      typeof body.description === 'string' ? body.description.trim() : '';
    const image = sanitizeImageUrl(body.image);
    const hasSizes = Boolean(body.hasSizes);

    if (!name || name.length < 2 || name.length > 120) {
      res.status(400).json({ error: 'يرجى إدخال اسم الصنف.' });
      return;
    }
    if (!isValidCategory(category)) {
      res.status(400).json({ error: 'يرجى اختيار قسم صحيح.' });
      return;
    }
    if (!image) {
      res.status(400).json({ error: 'يرجى اختيار أو رفع صورة صالحة للصنف.' });
      return;
    }

    let price: number | null = null;
    let sizePrices: SizePrices | undefined;
    if (hasSizes) {
      if (!isValidSizePrices(body.sizePrices)) {
        res.status(400).json({ error: 'يرجى إدخال أسعار صحيحة لجميع الأحجام (ربع/ثلث/نص/كيلو).' });
        return;
      }
      sizePrices = body.sizePrices;
    } else {
      if (typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price <= 0) {
        res.status(400).json({ error: 'يرجى إدخال سعر صحيح أكبر من صفر.' });
        return;
      }
      price = Math.round(body.price);
    }

    const newItem: MenuItem = {
      id: `custom-${crypto.randomUUID().slice(0, 8)}`,
      category,
      name,
      description,
      price,
      ...(sizePrices ? { sizePrices } : {}),
      image,
      available: true,
    };

    const db = readDb();
    db.menu.push(newItem);
    writeDb(db);

    res.status(201).json({ item: newItem });
  });

  // Admin Edit Dish
  app.put('/api/admin/menu/:id', requireAdminAuth, (req, res) => {
    const id = req.params.id;
    const body = req.body as Record<string, unknown>;

    const db = readDb();
    const index = db.menu.findIndex((m) => m.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'الصنف غير موجود.' });
      return;
    }

    const existing = db.menu[index];
    const updated: MenuItem = { ...existing };

    if (typeof body.name === 'string') {
      const trimmed = body.name.trim();
      if (!trimmed) {
        res.status(400).json({ error: 'اسم الصنف لا يمكن أن يكون فارغاً.' });
        return;
      }
      updated.name = trimmed;
    }
    if (body.category !== undefined) {
      if (!isValidCategory(body.category)) {
        res.status(400).json({ error: 'القسم غير صالح.' });
        return;
      }
      updated.category = body.category;
    }
    if (typeof body.description === 'string') {
      updated.description = body.description.trim();
    }
    if (typeof body.available === 'boolean') {
      updated.available = body.available;
    }
    if (body.image !== undefined) {
      const cleanImg = sanitizeImageUrl(body.image);
      if (!cleanImg) {
        res.status(400).json({ error: 'رابط الصورة غير صالح.' });
        return;
      }
      if (cleanImg !== existing.image) {
        delete updated.imagePosition;
        delete updated.imageScale;
      }
      updated.image = cleanImg;
    }
    if (body.sizePrices !== undefined) {
      if (body.sizePrices === null) {
        delete updated.sizePrices;
      } else if (isValidSizePrices(body.sizePrices)) {
        updated.sizePrices = body.sizePrices;
        updated.price = null;
      } else {
        res.status(400).json({ error: 'أسعار الأحجام غير صالحة.' });
        return;
      }
    }
    if (body.price !== undefined && body.price !== null) {
      if (typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price <= 0) {
        res.status(400).json({ error: 'السعر يجب أن يكون رقماً أكبر من صفر.' });
        return;
      }
      updated.price = Math.round(body.price);
      delete updated.sizePrices;
    }

    db.menu[index] = updated;
    writeDb(db);
    res.json({ item: updated });
  });

  // Admin Delete Dish
  app.delete('/api/admin/menu/:id', requireAdminAuth, (req, res) => {
    const id = req.params.id;
    const db = readDb();
    const index = db.menu.findIndex((m) => m.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'الصنف غير موجود.' });
      return;
    }
    db.menu.splice(index, 1);
    writeDb(db);
    res.json({ ok: true });
  });

  // Admin Update Order Status
  app.patch('/api/admin/orders/:id', requireAdminAuth, (req, res) => {
    const id = req.params.id;
    const body = req.body as Record<string, unknown>;
    const status = body.status as OrderStatus;
    const allowedStatuses: OrderStatus[] = ['جديد', 'قيد التحضير', 'تم التسليم'];
    if (!allowedStatuses.includes(status)) {
      res.status(400).json({ error: 'حالة الطلب غير صالحة.' });
      return;
    }

    const db = readDb();
    const order = db.orders.find((o) => o.id === id);
    if (!order) {
      res.status(404).json({ error: 'الطلب غير موجود.' });
      return;
    }
    order.status = status;
    writeDb(db);
    res.json({ order });
  });

  // Vite integration in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
