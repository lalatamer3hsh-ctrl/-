import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Home,
  MessageCircle,
  MessageSquareText,
  Minus,
  PhoneCall,
  Plus,
  ShoppingBag,
  Store,
  Trash2,
  Utensils,
  WifiOff,
  X,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import { submitOrderToFirestore } from '../services/firestoreStore.ts';
import type {
  BranchId,
  BranchInfo,
  BranchWhatsAppMap,
  CartItem,
  OrderRecord,
  OrderType,
} from '../types.ts';
import { enqueueOfflineOrder } from '../utils/offlineStorage.ts';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  branches: BranchInfo[];
  branchWhatsApp: BranchWhatsAppMap;
  selectedBranch: BranchId;
  onSelectBranch: (id: BranchId) => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onClearCart: () => void;
  isOnline: boolean;
  onOfflineQueued?: (pendingCount: number) => void;
}

function getOrderTypeLabel(orderType: OrderType): string {
  if (orderType === 'pickup') return 'استلام من الفرع';
  if (orderType === 'table') return 'أكل في المطعم (ترابيزة)';
  return 'دليفري (توصيل للمنزل)';
}

function buildWhatsAppMessage(order: OrderRecord): string {
  const lines: string[] = [
    `*طلب جديد - واحة علاء الدين*`,
    `رقم الطلب: #${order.id}`,
    `الفرع: ${order.branchName}`,
    `نوع الطلب: ${getOrderTypeLabel(order.orderType)}`,
    `----------------`,
    `الاسم: ${order.customerName}`,
    `التليفون: ${order.phone}`,
  ];
  if (order.orderType === 'delivery' && order.address) {
    lines.push(`العنوان: ${order.address}`);
  } else if (order.orderType === 'table' && order.tableNumber) {
    lines.push(`رقم الترابيزة: ${order.tableNumber}`);
  }
  if (order.notes) {
    lines.push(`ملاحظات: ${order.notes}`);
  }
  lines.push(`----------------`);
  lines.push(`*تفاصيل الطلب:*`);
  for (const item of order.items) {
    const sizeText = item.size ? ` (${item.size})` : '';
    lines.push(
      `- ${item.name}${sizeText} × ${item.quantity} = ${item.lineTotal} ج`
    );
  }
  lines.push(`----------------`);
  lines.push(`*الإجمالي: ${order.total} ج*`);
  return lines.join('\n');
}

function buildPlainSmsMessage(order: OrderRecord): string {
  return buildWhatsAppMessage(order).replace(/\*/g, '');
}

function buildWhatsAppUrl(whatsappNumber: string, message: string): string {
  const digits = whatsappNumber.replace(/\D/g, '');
  const intl = digits.startsWith('0') ? `2${digits}` : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}

function buildSmsUrl(phoneNumber: string, message: string): string {
  const digits = phoneNumber.replace(/\D/g, '');
  return `sms:${digits}?body=${encodeURIComponent(message)}`;
}

function buildTelUrl(phoneNumber: string): string {
  const digits = phoneNumber.replace(/\D/g, '');
  return `tel:${digits}`;
}

export function CartCheckoutDrawer({
  isOpen,
  onClose,
  cart,
  branches,
  branchWhatsApp,
  selectedBranch,
  onSelectBranch,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  isOnline,
  onOfflineQueued,
}: CartCheckoutDrawerProps) {
  const [orderType, setOrderType] = useState<OrderType>('delivery');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<{
    order: OrderRecord;
    whatsappNumber: string;
    callNumber: string;
    whatsappUrl: string;
    smsUrl: string;
    telUrl: string;
    message: string;
    offlineSaved: boolean;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const activeBranchInfo =
    branches.find((b) => b.id === selectedBranch) || branches[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (cart.length === 0) {
      setError('السلة فارغة. أضف أصنافاً من المنيو أولاً.');
      return;
    }

    const trimmedName = customerName.trim();
    const trimmedPhone = phone.trim();
    const trimmedAddress = address.trim();
    const trimmedTable = tableNumber.trim();
    const trimmedNotes = notes.trim();

    if (trimmedName.length < 2 || trimmedName.length > 120) {
      setError('يرجى إدخال الاسم بشكل صحيح.');
      return;
    }
    if (!/^[0-9+\-\s]{7,20}$/.test(trimmedPhone)) {
      setError('يرجى إدخال رقم تليفون صحيح.');
      return;
    }
    if (
      orderType === 'delivery' &&
      (trimmedAddress.length < 3 || trimmedAddress.length > 300)
    ) {
      setError('يرجى إدخال العنوان بالتفصيل.');
      return;
    }
    if (orderType === 'table' && (!trimmedTable || trimmedTable.length > 30)) {
      setError('يرجى إدخال رقم الترابيزة.');
      return;
    }

    const localOrder: OrderRecord = {
      id: `ORD-${Date.now().toString().slice(-6)}`,
      createdAt: new Date().toISOString(),
      branchId: selectedBranch,
      branchName: activeBranchInfo?.name || '',
      orderType,
      customerName: trimmedName,
      phone: trimmedPhone,
      address: orderType === 'delivery' ? trimmedAddress : '',
      tableNumber: orderType === 'table' ? trimmedTable : '',
      notes: trimmedNotes,
      items: cart.map((c) => ({
        itemId: c.itemId,
        name: c.name,
        ...(c.size ? { size: c.size } : {}),
        unitPrice: c.unitPrice,
        quantity: c.quantity,
        lineTotal: c.unitPrice * c.quantity,
      })),
      total: subtotal,
      status: 'جديد',
    };

    const targetWhatsapp = branchWhatsApp[selectedBranch] || '01000441667';
    const callNumber = activeBranchInfo?.phones[0] || targetWhatsapp;

    setSubmitting(true);
    try {
      let savedOrder: OrderRecord = localOrder;
      let offlineSaved = !navigator.onLine;
      let resolvedWhatsapp = targetWhatsapp;

      if (navigator.onLine) {
        try {
          const res = await fetch('/api/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              customerName: trimmedName,
              phone: trimmedPhone,
              orderType,
              address: orderType === 'delivery' ? trimmedAddress : '',
              tableNumber: orderType === 'table' ? trimmedTable : '',
              branchId: selectedBranch,
              notes: trimmedNotes,
              items: cart.map((c) => ({
                itemId: c.itemId,
                quantity: c.quantity,
                ...(c.size ? { size: c.size } : {}),
              })),
            }),
          });
          const data = (await res.json()) as {
            error?: string;
            order?: OrderRecord;
            whatsappNumber?: string;
          };

          if (res.ok && data.order) {
            savedOrder = data.order;
            if (data.whatsappNumber) {
              resolvedWhatsapp = branchWhatsApp[selectedBranch] || data.whatsappNumber;
            }
            try {
              await submitOrderToFirestore(savedOrder);
            } catch {
              // Server recorded the order even if Firestore write fails
            }
          } else if (res.status === 400 && data.error) {
            setError(data.error);
            return;
          } else {
            offlineSaved = true;
          }
        } catch {
          offlineSaved = true;
        }
      }

      if (offlineSaved) {
        const queued = enqueueOfflineOrder(savedOrder);
        onOfflineQueued?.(queued.length);
      }

      const message = buildWhatsAppMessage(savedOrder);
      const plainSms = buildPlainSmsMessage(savedOrder);
      const whatsappUrl = buildWhatsAppUrl(resolvedWhatsapp, message);
      const smsUrl = buildSmsUrl(resolvedWhatsapp, plainSms);
      const telUrl = buildTelUrl(callNumber);

      setCompletedOrder({
        order: savedOrder,
        whatsappNumber: resolvedWhatsapp,
        callNumber,
        whatsappUrl,
        smsUrl,
        telUrl,
        message,
        offlineSaved,
      });
      onClearCart();
      setCustomerName('');
      setPhone('');
      setAddress('');
      setTableNumber('');
      setNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!completedOrder) return;
    try {
      await navigator.clipboard.writeText(completedOrder.message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleResetAndClose = () => {
    setCompletedOrder(null);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="سلة الطلبات وإتمام الطلب"
    >
      <div
        className="fixed inset-0"
        onClick={handleResetAndClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg bg-[#FAF7F2] h-full flex flex-col shadow-2xl border-r border-[#E2D6C9]">
        {/* Header */}
        <div className="bg-[#5A0A14] text-white px-5 py-4 flex items-center justify-between border-b-2 border-yellow-400">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-yellow-400" />
            <h2 className="text-lg font-extrabold">
              {completedOrder
                ? completedOrder.offlineSaved
                  ? 'تم حفظ الطلب محلياً (بدون إنترنت)'
                  : 'تم تسجيل طلبك بنجاح'
                : 'سلة الطلبات وإتمام الطلب'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="إغلاق السلة"
            className="p-2 rounded-lg hover:bg-white/10 text-yellow-300 cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {!isOnline && !completedOrder && (
            <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl p-3.5 flex items-start gap-2.5 text-xs sm:text-sm leading-relaxed">
              <WifiOff className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold">أنت تعمل بدون إنترنت الآن</p>
                <p className="text-amber-900 mt-0.5">
                  سيتم حفظ طلبك على جهازك، ويمكنك إرساله فوراً عبر رسالة نصية
                  (SMS) أو الاتصال المباشر بالفرع بدون الحاجة للإنترنت.
                </p>
              </div>
            </div>
          )}

          {completedOrder ? (
            <div className="bg-white rounded-2xl border border-[#DFD4C8] p-5 space-y-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-lg font-extrabold text-[#161110]">
                    طلب رقم #{completedOrder.order.id}
                  </h3>
                  {completedOrder.offlineSaved || !isOnline ? (
                    <p className="text-sm text-[#4A3F3A] mt-1 leading-relaxed">
                      تم حفظ الطلب في جهازك وسيُرفع تلقائياً لإدارة{' '}
                      <strong>{completedOrder.order.branchName}</strong> فور عودة
                      الإنترنت. لإرسال الطلب للمطعم الآن بدون إنترنت استخدم{' '}
                      <strong>الرسالة النصية (SMS)</strong> أو{' '}
                      <strong>الاتصال المباشر</strong>:
                    </p>
                  ) : (
                    <p className="text-sm text-[#4A3F3A] mt-0.5">
                      اضغط على زر واتساب لإرسال تفاصيل الطلب مباشرة إلى{' '}
                      <strong>{completedOrder.order.branchName}</strong> على رقم{' '}
                      <span className="font-bold tabular-nums">
                        {completedOrder.whatsappNumber}
                      </span>
                    </p>
                  )}
                </div>
              </div>

              <div className="bg-[#FAF7F2] border border-[#E7DDD2] rounded-xl p-4 text-xs sm:text-sm whitespace-pre-wrap leading-relaxed text-[#161110]">
                {completedOrder.message}
              </div>

              <div className="space-y-2.5">
                {completedOrder.offlineSaved || !isOnline ? (
                  <>
                    <a
                      href={completedOrder.smsUrl}
                      className="w-full min-h-[48px] bg-[#991B1B] hover:bg-[#7A0C18] text-yellow-300 font-extrabold rounded-xl px-5 py-3 flex items-center justify-center gap-2 transition-colors shadow-md"
                    >
                      <MessageSquareText className="w-5 h-5" />
                      <span>إرسال الطلب برسالة SMS (بدون نت)</span>
                    </a>

                    <a
                      href={completedOrder.telUrl}
                      className="w-full min-h-[48px] bg-yellow-400 hover:bg-yellow-300 text-[#161110] font-extrabold rounded-xl px-5 py-3 flex items-center justify-center gap-2 transition-colors shadow-sm"
                    >
                      <PhoneCall className="w-5 h-5" />
                      <span className="tabular-nums">
                        اتصال مباشر بالفرع ({completedOrder.callNumber})
                      </span>
                    </a>

                    <a
                      href={completedOrder.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[44px] bg-[#16A34A]/15 hover:bg-[#16A34A]/25 text-[#14532D] border border-[#16A34A]/30 font-bold rounded-xl px-4 py-2.5 text-sm flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>فتح في واتساب (يتطلب إنترنت)</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </>
                ) : (
                  <>
                    <a
                      href={completedOrder.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[48px] bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold rounded-xl px-5 py-3 flex items-center justify-center gap-2 transition-colors shadow-md"
                    >
                      <MessageCircle className="w-5 h-5" />
                      <span>إرسال الطلب على واتساب الآن</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>

                    <div className="grid grid-cols-2 gap-2.5">
                      <a
                        href={completedOrder.smsUrl}
                        className="min-h-[44px] bg-[#FAF7F2] hover:bg-[#F3ECE4] border border-[#DFD4C8] text-[#161110] font-bold rounded-xl px-3 py-2 text-xs sm:text-sm flex items-center justify-center gap-1.5"
                      >
                        <MessageSquareText className="w-4 h-4 text-[#991B1B]" />
                        <span>إرسال SMS</span>
                      </a>
                      <a
                        href={completedOrder.telUrl}
                        className="min-h-[44px] bg-[#FAF7F2] hover:bg-[#F3ECE4] border border-[#DFD4C8] text-[#161110] font-bold rounded-xl px-3 py-2 text-xs sm:text-sm flex items-center justify-center gap-1.5"
                      >
                        <PhoneCall className="w-4 h-4 text-[#991B1B]" />
                        <span>اتصال بالفرع</span>
                      </a>
                    </div>
                  </>
                )}

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="flex-1 min-h-[44px] bg-white hover:bg-[#F3ECE4] border border-[#DFD4C8] text-[#161110] font-bold rounded-xl px-4 py-2 text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                    <span>{copied ? 'تم النسخ' : 'نسخ نص الطلب'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetAndClose}
                    className="flex-1 min-h-[44px] bg-[#991B1B] hover:bg-[#7A0C18] text-yellow-300 font-bold rounded-xl px-4 py-2 text-sm cursor-pointer"
                  >
                    العودة للمنيو
                  </button>
                </div>
              </div>
            </div>
          ) : cart.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E7DDD2] p-8 text-center space-y-4">
              <ShoppingBag className="w-12 h-12 mx-auto text-[#991B1B]/60" />
              <div>
                <p className="text-base font-extrabold text-[#161110]">
                  سلة الطلبات فارغة
                </p>
                <p className="text-sm text-[#5C4E47] mt-1">
                  اختر أكلاتك المفضلة من منيو واحة علاء الدين وأضفها للسلة.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetAndClose}
                className="bg-[#991B1B] hover:bg-[#7A0C18] text-yellow-300 font-extrabold text-sm px-6 py-2.5 rounded-xl cursor-pointer"
              >
                تصفح المنيو
              </button>
            </div>
          ) : (
            <>
              {/* Cart Items List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-[#161110]">
                    الأصناف المختارة ({cart.reduce((s, i) => s + i.quantity, 0)})
                  </h3>
                  <button
                    type="button"
                    onClick={onClearCart}
                    className="text-xs font-bold text-red-700 hover:underline cursor-pointer"
                  >
                    تفريغ السلة
                  </button>
                </div>

                {cart.map((item) => (
                  <div
                    key={item.cartKey}
                    className="bg-white rounded-xl border border-[#E7DDD2] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-extrabold text-sm text-[#161110] truncate">
                        {item.name}
                        {item.size ? ` (${item.size})` : ''}
                      </p>
                      <p className="text-xs text-[#6E5F57] tabular-nums mt-0.5">
                        {item.unitPrice} ج × {item.quantity} ={' '}
                        <strong className="text-[#991B1B]">
                          {item.unitPrice * item.quantity} ج
                        </strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="flex items-center border border-[#DFD4C8] rounded-lg bg-[#FAF7F2]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.cartKey, -1)}
                          aria-label="إنقاص الكمية"
                          className="w-8 h-8 flex items-center justify-center text-[#161110] hover:text-[#991B1B] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-extrabold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.cartKey, 1)}
                          aria-label="زيادة الكمية"
                          className="w-8 h-8 flex items-center justify-center text-[#161110] hover:text-[#991B1B] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.cartKey)}
                        aria-label={`حذف ${item.name}`}
                        className="p-2 text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                {/* Total Summary */}
                <div className="bg-[#5A0A14] text-white rounded-xl p-4 flex items-center justify-between">
                  <span className="font-bold text-sm">إجمالي الطلب</span>
                  <span className="text-xl font-extrabold text-yellow-300 tabular-nums">
                    {subtotal} ج
                  </span>
                </div>
              </div>

              {/* Checkout Form */}
              <form
                onSubmit={handleSubmit}
                className="bg-white rounded-2xl border border-[#E7DDD2] p-4 sm:p-5 space-y-4"
              >
                <h3 className="text-base font-extrabold text-[#161110] border-b border-[#F0E8DF] pb-2.5">
                  بيانات الطلب
                </h3>

                {error && (
                  <div
                    role="alert"
                    className="bg-red-50 border border-red-300 text-red-900 text-xs sm:text-sm font-bold rounded-xl p-3"
                  >
                    {error}
                  </div>
                )}

                {/* Branch */}
                <div>
                  <label className="block text-xs font-extrabold text-[#161110] mb-1.5">
                    الفرع المطلوب *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {branches.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onSelectBranch(b.id)}
                        className={`py-2.5 px-3 rounded-xl text-sm font-extrabold border transition-colors cursor-pointer ${
                          selectedBranch === b.id
                            ? 'bg-[#991B1B] text-yellow-300 border-[#991B1B]'
                            : 'bg-[#FAF7F2] text-[#161110] border-[#DFD4C8]'
                        }`}
                      >
                        {b.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Order Type (Delivery / Pickup / Table) */}
                <div>
                  <label className="block text-xs font-extrabold text-[#161110] mb-1.5">
                    طريقة الطلب *
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setOrderType('delivery')}
                      className={`py-2.5 px-2 rounded-xl text-xs font-extrabold border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        orderType === 'delivery'
                          ? 'bg-[#991B1B] text-yellow-300 border-[#991B1B]'
                          : 'bg-[#FAF7F2] text-[#161110] border-[#DFD4C8]'
                      }`}
                    >
                      <Home className="w-4 h-4" />
                      <span>دليفري</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderType('pickup')}
                      className={`py-2.5 px-2 rounded-xl text-xs font-extrabold border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        orderType === 'pickup'
                          ? 'bg-[#991B1B] text-yellow-300 border-[#991B1B]'
                          : 'bg-[#FAF7F2] text-[#161110] border-[#DFD4C8]'
                      }`}
                    >
                      <Store className="w-4 h-4" />
                      <span>استلام من الفرع</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderType('table')}
                      className={`py-2.5 px-2 rounded-xl text-xs font-extrabold border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        orderType === 'table'
                          ? 'bg-[#991B1B] text-yellow-300 border-[#991B1B]'
                          : 'bg-[#FAF7F2] text-[#161110] border-[#DFD4C8]'
                      }`}
                    >
                      <Utensils className="w-4 h-4" />
                      <span>على الترابيزة</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="checkout-name"
                    className="block text-xs font-extrabold text-[#161110] mb-1.5"
                  >
                    الاسم *
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="اكتب اسمك بالكامل"
                    className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#991B1B]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-phone"
                    className="block text-xs font-extrabold text-[#161110] mb-1.5"
                  >
                    رقم التليفون *
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01xxxxxxxxx"
                    className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#991B1B]"
                  />
                </div>

                {orderType === 'delivery' && (
                  <div>
                    <label
                      htmlFor="checkout-address"
                      className="block text-xs font-extrabold text-[#161110] mb-1.5"
                    >
                      العنوان بالتفصيل *
                    </label>
                    <input
                      id="checkout-address"
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="الشارع، رقم العمارة، الدور، علامة مميزة"
                      className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#991B1B]"
                    />
                  </div>
                )}

                {orderType === 'pickup' && activeBranchInfo && (
                  <div className="bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl p-3 text-xs text-[#4A3F3A] space-y-1">
                    <p className="font-extrabold text-[#991B1B]">
                      الاستلام من {activeBranchInfo.name}:
                    </p>
                    <p>{activeBranchInfo.address}</p>
                  </div>
                )}

                {orderType === 'table' && (
                  <div>
                    <label
                      htmlFor="checkout-table"
                      className="block text-xs font-extrabold text-[#161110] mb-1.5"
                    >
                      رقم الترابيزة *
                    </label>
                    <input
                      id="checkout-table"
                      type="text"
                      required
                      value={tableNumber}
                      onChange={(e) => setTableNumber(e.target.value)}
                      placeholder="مثال: ترابيزة 5"
                      className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#991B1B]"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="checkout-notes"
                    className="block text-xs font-extrabold text-[#161110] mb-1.5"
                  >
                    ملاحظات (اختياري)
                  </label>
                  <textarea
                    id="checkout-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="أي ملاحظات على التسوية أو الإضافات"
                    className="w-full bg-[#FAF7F2] border border-[#DFD4C8] rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-[#991B1B]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] bg-yellow-400 hover:bg-yellow-300 disabled:opacity-60 text-[#161110] font-extrabold text-base rounded-xl px-5 py-3 flex items-center justify-center gap-2 transition-colors shadow-md cursor-pointer"
                >
                  {isOnline ? (
                    <MessageCircle className="w-5 h-5" />
                  ) : (
                    <MessageSquareText className="w-5 h-5" />
                  )}
                  <span>
                    {submitting
                      ? 'جاري تسجيل الطلب...'
                      : isOnline
                        ? 'إتمام الطلب على واتساب'
                        : 'تجهيز الطلب (SMS / اتصال بدون نت)'}
                  </span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
