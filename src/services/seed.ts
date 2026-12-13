import type { AppSettings, AppState, CashTransaction, Customer, Invoice, InvoiceItem, Item, Service, Supplier, WorkOrder } from '@/types/domain';
import { dateInput, nowIso } from '@/utils/date';
import { calculateInvoiceTotals } from '@/utils/money';

const at = (offset: number, hour = 10): string => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  date.setHours(hour, 20, 0, 0);
  return date.toISOString();
};
const customer = (id: string, code: string, name: string, phone: string, address: string, openingBalance = 0): Customer => ({ id, code, name, phone, address, notes: '', openingBalance, active: true, createdAt: at(-80), updatedAt: at(-2) });
const supplier = (id: string, code: string, name: string, phone: string, materials: string, openingBalance = 0): Supplier => ({ id, code, name, phone, address: 'القاهرة', materials, notes: '', openingBalance, active: true, createdAt: at(-90), updatedAt: at(-3) } as Supplier);
const item = (id: string, code: string, name: string, category: string, unit: string, purchasePrice: number, salePrice: number, stock: number, reorderLevel: number, favorite = false): Item => ({ id, code, barcode: `622${code.replace(/\D/g, '').padStart(9, '0')}`, name, category, unit, purchasePrice, salePrice, averageCost: purchasePrice, stock, reserved: 0, reorderLevel, notes: '', active: true, favorite, createdAt: at(-90), updatedAt: at(-1) });
const service = (id: string, code: string, name: string, category: string, unit: string, costPrice: number, salePrice: number, favorite = false): Service => ({ id, code, name, category, unit, costPrice, salePrice, active: true, favorite, notes: '' });
const line = (id: string, name: string, quantity: number, unit: string, unitPrice: number, costAtSale: number, itemId?: string, serviceId?: string): InvoiceItem => ({ id, itemId, serviceId, name, description: '', quantity, unit, unitPrice, discountType: 'fixed', discountValue: 0, costAtSale });
const invoice = (id: string, number: string, customerId: string, offset: number, dueOffset: number, status: Invoice['status'], items: InvoiceItem[], paid: number, notes = ''): Invoice => ({ id, number, customerId, date: at(offset, 11), dueDate: dateInput(dueOffset), status, items, discountType: 'fixed', discountValue: 0, paid, notes, attachments: [], inventoryPosted: status !== 'draft' && status !== 'quote' && status !== 'cancelled', paymentPosted: paid > 0, createdAt: at(offset, 11), updatedAt: at(offset, 12) });

export const defaultSettings: AppSettings = {
  businessName: 'الحمد برنت', shortName: 'الحمد', description: 'حلول الطباعة المتكاملة', phone: '0100 123 4567', whatsapp: '01001234567', address: 'القاهرة، مصر', email: '', taxNumber: '', currency: 'ج.م', currencyPosition: 'after', decimals: 2, theme: 'light', accent: '#138a78', fontScale: 100, compact: false, sidebarCollapsed: false, sidebarWidth: 252, quickAccessVisible: true, invoicePrefix: 'INV', invoiceFooter: 'شكرًا لتعاملكم معنا — البضاعة المباعة ترد وتستبدل خلال ٧ أيام بحالتها الأصلية.', invoiceShowPaid: true, invoiceShowWatermark: false, autoBackup: true, backupInterval: 30, notificationsEnabled: true, soundEnabled: false, soundVolume: 55, lowStockAlerts: true, dueDaysAlert: 2, portalEnabled: true, privacyMode: false, workerUrl: '', lastBackup: undefined,
};

export function createSeedState(): AppState {
  const customers = [
    customer('cus_1', 'C-001', 'مؤسسة الأفق للتجارة', '01012345678', 'مدينة نصر، القاهرة'),
    customer('cus_2', 'C-002', 'مطاعم زاد الخير', '01123456789', 'المعادي، القاهرة'),
    customer('cus_3', 'C-003', 'شركة روافد للتسويق', '01234567890', 'الدقي، الجيزة'),
    customer('cus_4', 'C-004', 'أكاديمية المستقبل', '01098765432', 'هليوبوليس، القاهرة'),
    customer('cus_5', 'C-005', 'عميل نقدي', '—', '—'),
    customer('cus_6', 'C-006', 'مكتبة النور', '01555512345', 'شبرا، القاهرة', 350),
  ];
  const suppliers = [
    supplier('sup_1', 'S-001', 'الشركة المتحدة للورق', '01011112222', 'ورق وكرتون'),
    supplier('sup_2', 'S-002', 'الدولية للأحبار', '01122223333', 'أحبار ومذيبات'),
    supplier('sup_3', 'S-003', 'المصرية للخامات', '01233334444', 'بنر وفلكس وفينيل'),
    supplier('sup_4', 'S-004', 'الدقي للتغليف', '01044445555', 'شنط وتعبئة'),
  ];
  const items = [
    item('itm_1', 'P-1001', 'ورق كوشيه 170 جم — 70×100', 'الورق والكرتون', 'فرخ', 8.5, 12, 420, 150, true),
    item('itm_2', 'P-1002', 'ورق أوفست 80 جم — A4', 'الورق والكرتون', 'رزمة', 185, 240, 18, 10, true),
    item('itm_3', 'P-1003', 'كرتون أبيض 300 جم', 'الورق والكرتون', 'فرخ', 14, 20, 86, 100),
    item('itm_4', 'I-2001', 'حبر أسود ديجيتال', 'الأحبار والمذيبات', 'عبوة', 420, 550, 7, 5, true),
    item('itm_5', 'I-2002', 'حبر ملون CMYK', 'الأحبار والمذيبات', 'طقم', 1250, 1600, 3, 4),
    item('itm_6', 'B-3001', 'بنر 13 أوت — عرض 3.20 م', 'خامات البنر والفلكس', 'متر', 32, 55, 180, 60),
    item('itm_7', 'B-3002', 'فينيل لاصق شفاف', 'خامات البنر والفلكس', 'متر', 48, 85, 42, 25),
    item('itm_8', 'G-4001', 'شنطة قماش — مقاس وسط', 'الشنط والتعبئة', 'قطعة', 6.5, 12, 260, 100, true),
    item('itm_9', 'S-5001', 'شبلونة تعريض 50×70', 'الشبلونات والزنك', 'قطعة', 180, 300, 12, 5),
    item('itm_10', 'P-1004', 'ظرف A4 أبيض', 'الشنط والتعبئة', 'قطعة', 1.25, 2.5, 1450, 500),
  ];
  const services = [
    service('srv_1', 'SV-01', 'تصميم هوية بصرية', 'تصميم', 'مشروع', 800, 1800, true),
    service('srv_2', 'SV-02', 'تصميم بوستر', 'تصميم', 'تصميم', 100, 300, true),
    service('srv_3', 'SV-03', 'طباعة أوفست لون', 'طباعة', 'ألف', 450, 850, true),
    service('srv_4', 'SV-04', 'تغليف حراري', 'تشطيب', 'قطعة', 0.5, 1.5),
    service('srv_5', 'SV-05', 'تقفيل وتجليد', 'تشطيب', 'نسخة', 8, 20),
    service('srv_6', 'SV-06', 'لحام وعراوي بنر', 'تشطيب', 'متر', 4, 10),
  ];
  const invoices = [
    invoice('inv_1', 'INV-00128', 'cus_1', 0, 2, 'processing', [line('ln_1', 'كروت شخصية — كوشيه 350 جم', 2000, 'كارت', 1.25, 0.48, 'itm_1'), line('ln_2', 'تصميم كارت شخصية', 1, 'تصميم', 250, 80, undefined, 'srv_2')], 1500),
    invoice('inv_2', 'INV-00127', 'cus_2', -1, 1, 'ready', [line('ln_3', 'منيو مطعم — 4 صفحات', 150, 'نسخة', 42, 18, 'itm_2'), line('ln_4', 'تغليف حراري', 150, 'نسخة', 3, 0.5, undefined, 'srv_4')], 6750),
    invoice('inv_3', 'INV-00126', 'cus_3', -2, -1, 'processing', [line('ln_5', 'بنر إعلاني 3×2 م', 6, 'متر', 85, 38, 'itm_6'), line('ln_6', 'لحام وعراوي', 6, 'متر', 15, 4, undefined, 'srv_6')], 200),
    invoice('inv_4', 'INV-00125', 'cus_4', -3, 5, 'delivered', [line('ln_7', 'كتيب تدريبي — 24 صفحة', 80, 'نسخة', 95, 42, 'itm_2'), line('ln_8', 'تقفيل وتجليد', 80, 'نسخة', 20, 8, undefined, 'srv_5')], 9200),
    invoice('inv_5', 'INV-00124', 'cus_6', -4, 0, 'ready', [line('ln_9', 'ظروف مطبوعة — لون واحد', 1000, 'ظرف', 3.5, 1.5, 'itm_10')], 1000),
    invoice('inv_6', 'INV-00123', 'cus_1', -6, -2, 'delivered', [line('ln_10', 'شنط قماش بطباعة شبلونة', 300, 'شنطة', 28, 13, 'itm_8'), line('ln_11', 'شبلونة تعريض', 2, 'شبلونة', 300, 180, 'itm_9')], 9000),
    invoice('inv_7', 'INV-00122', 'cus_5', -7, -7, 'delivered', [line('ln_12', 'فلاير A5 — وجهين', 1000, 'قطعة', 2.75, 1.1, 'itm_1')], 2750),
    invoice('inv_8', 'INV-00121', 'cus_2', -9, -5, 'delivered', [line('ln_13', 'ستاند رول أب 85×200', 2, 'ستاند', 950, 520)], 1900),
  ];
  const workOrders: WorkOrder[] = [
    { id: 'wo_1', number: 'WO-0048', invoiceId: 'inv_1', customerId: 'cus_1', title: 'كروت شخصية — الأفق', workType: 'ديجيتال', specifications: 'كوشيه 350 جم · وجهين · 4 ألوان · 9×5.5 سم', quantity: 2000, dueDate: dateInput(2), stage: 'printing', priority: 'high', assignee: 'أحمد سمير', materialsCost: 960, laborCost: 180, externalCost: 0, wasteCost: 45, saleValue: 2750, createdAt: at(0), updatedAt: at(0, 13) },
    { id: 'wo_2', number: 'WO-0047', invoiceId: 'inv_2', customerId: 'cus_2', title: 'منيو مطعم زاد الخير', workType: 'أوفست', specifications: '150 نسخة · 4 صفحات · تغليف حراري', quantity: 150, dueDate: dateInput(1), stage: 'ready', priority: 'normal', assignee: 'محمد حسن', materialsCost: 2700, laborCost: 350, externalCost: 0, wasteCost: 0, saleValue: 6750, createdAt: at(-1), updatedAt: at(-1, 16) },
    { id: 'wo_3', number: 'WO-0046', invoiceId: 'inv_3', customerId: 'cus_3', title: 'بنر إعلاني — روافد', workType: 'بنر وفلكس', specifications: '3×2 م · 6 قطع · لحام وعراوي', quantity: 6, dueDate: dateInput(-1), stage: 'finishing', priority: 'urgent', assignee: 'كريم عادل', materialsCost: 228, laborCost: 90, externalCost: 24, wasteCost: 0, saleValue: 600, createdAt: at(-2), updatedAt: at(-2, 15) },
    { id: 'wo_4', number: 'WO-0045', invoiceId: 'inv_5', customerId: 'cus_6', title: 'ظروف مكتبة النور', workType: 'أوفست', specifications: '1000 ظرف A4 · لون واحد', quantity: 1000, dueDate: dateInput(0), stage: 'ready', priority: 'normal', assignee: 'أحمد سمير', materialsCost: 1500, laborCost: 250, externalCost: 0, wasteCost: 35, saleValue: 3500, createdAt: at(-4), updatedAt: at(-1, 12) },
    { id: 'wo_5', number: 'WO-0044', customerId: 'cus_4', title: 'شهادات تقدير — دفعة جديدة', workType: 'ديجيتال', specifications: '120 شهادة · ورق مقوى · طباعة وجه واحد', quantity: 120, dueDate: dateInput(4), stage: 'design', priority: 'normal', assignee: 'سارة علي', materialsCost: 480, laborCost: 300, externalCost: 0, wasteCost: 0, saleValue: 1800, createdAt: at(-1), updatedAt: at(-1, 11) },
    { id: 'wo_6', number: 'WO-0043', customerId: 'cus_3', title: 'ملصقات منتجات', workType: 'فينيل', specifications: '500 ملصق · فينيل شفاف · قص خاص', quantity: 500, dueDate: dateInput(6), stage: 'new', priority: 'normal', assignee: 'غير محدد', materialsCost: 650, laborCost: 180, externalCost: 100, wasteCost: 0, saleValue: 2200, createdAt: at(0), updatedAt: at(0, 9) },
  ];
  const cash: CashTransaction[] = invoices.filter(inv => inv.paid > 0).map((inv, index) => ({ id: `cash_${index + 1}`, number: `TR-${String(index + 1).padStart(5, '0')}`, date: inv.date, direction: 'in' as const, kind: 'تحصيل عميل', description: `تحصيل من فاتورة ${inv.number}`, partyType: 'customer' as const, partyId: inv.customerId, amount: inv.paid, method: index % 3 === 0 ? 'تحويل بنكي' : 'نقدي', referenceType: 'invoice' as const, referenceId: inv.id, idempotencyKey: `invoice-payment-${inv.id}`, user: 'مدير النظام', createdAt: inv.date }));
  cash.push({ id: 'cash_expense_1', number: 'TR-00099', date: at(-1, 14), direction: 'out', kind: 'مصروف تشغيل', description: 'صيانة ماكينة الطباعة', partyType: 'other', amount: 850, method: 'نقدي', idempotencyKey: 'expense-maintenance-1', user: 'مدير النظام', createdAt: at(-1, 14) });
  cash.push({ id: 'cash_expense_2', number: 'TR-00100', date: at(-3, 12), direction: 'out', kind: 'مصروف تشغيل', description: 'مواصلات وتوريد خامات', partyType: 'other', amount: 320, method: 'نقدي', idempotencyKey: 'expense-transport-1', user: 'مدير النظام', createdAt: at(-3, 12) });
  const purchases = [
    { id: 'pur_1', number: 'PUR-00041', supplierId: 'sup_1', date: at(-2), items: [line('pl_1', 'ورق كوشيه 170 جم — 70×100', 200, 'فرخ', 8.5, 8.5, 'itm_1')], discountType: 'fixed' as const, discountValue: 0, paid: 1000, paymentMethod: 'نقدي', notes: 'توريد أسبوعي', inventoryPosted: true, paymentPosted: true, createdAt: at(-2) },
    { id: 'pur_2', number: 'PUR-00040', supplierId: 'sup_2', date: at(-5), items: [line('pl_2', 'حبر ملون CMYK', 2, 'طقم', 1250, 1250, 'itm_5')], discountType: 'fixed' as const, discountValue: 0, paid: 2500, paymentMethod: 'تحويل بنكي', notes: '', inventoryPosted: true, paymentPosted: true, createdAt: at(-5) },
    { id: 'pur_3', number: 'PUR-00039', supplierId: 'sup_3', date: at(-8), items: [line('pl_3', 'بنر 13 أوت — عرض 3.20 م', 100, 'متر', 32, 32, 'itm_6')], discountType: 'fixed' as const, discountValue: 0, paid: 1600, paymentMethod: 'نقدي', notes: '', inventoryPosted: true, paymentPosted: true, createdAt: at(-8) },
  ];
  const purchaseCash = purchases.map((purchase, index) => ({ id: `cash_pur_${index}`, number: `TR-P${index + 1}`, date: purchase.date, direction: 'out' as const, kind: 'دفع مورد', description: `دفع لفاتورة وارد ${purchase.number}`, partyType: 'supplier' as const, partyId: purchase.supplierId, amount: purchase.paid, method: purchase.paymentMethod, referenceType: 'purchase' as const, referenceId: purchase.id, idempotencyKey: `purchase-payment-${purchase.id}`, user: 'مدير النظام', createdAt: purchase.date }));
  const stockMovements = purchases.flatMap(purchase => purchase.items.map((entry, index) => ({ id: `sm_${purchase.id}_${index}`, itemId: entry.itemId ?? '', date: purchase.date, type: 'purchase' as const, quantity: entry.quantity, unitCost: entry.unitPrice, referenceType: 'purchase' as const, referenceId: purchase.id, note: `وارد ${purchase.number}`, user: 'مدير النظام' })));
  return {
    schemaVersion: 1, customers, suppliers, items, services, invoices, quotes: [
      { id: 'quo_1', number: 'QT-00018', customerId: 'cus_3', date: at(-1), validUntil: dateInput(10), status: 'open', items: [line('ql_1', 'كتالوج منتجات — 16 صفحة', 100, 'نسخة', 120, 55)], discountType: 'fixed', discountValue: 0, notes: 'السعر شامل التصميم والتشطيب' },
      { id: 'quo_2', number: 'QT-00017', customerId: 'cus_1', date: at(-4), validUntil: dateInput(3), status: 'pricing', items: [line('ql_2', 'علب كرتون مخصصة', 500, 'علبة', 18, 8)], discountType: 'fixed', discountValue: 0, notes: '' },
    ], purchases, salesReturns: [], cash: [...cash, ...purchaseCash], stockMovements, workOrders, orders: [
      { id: 'ord_1', externalId: 'CF-1001', number: 'WEB-1001', customerName: 'محمود السيد', phone: '01055556666', address: 'الزقازيق', products: 'كروت شخصية × 1000', quantity: 1000, pricingStatus: 'pending', designStatus: 'missing', stage: 'pricing', total: 0, setupFee: 0, trackingToken: 'track-demo-1001', notes: 'يريد التسليم خلال أسبوع', archived: false, createdAt: at(0, 8), updatedAt: at(0, 8) },
      { id: 'ord_2', externalId: 'CF-1002', number: 'WEB-1002', customerName: 'شركة المسار', phone: '01177778888', address: 'القاهرة', products: 'بنر 2×3 م × 2', quantity: 2, pricingStatus: 'sent', designStatus: 'received', stage: 'approval', total: 1200, setupFee: 100, trackingToken: 'track-demo-1002', notes: '', archived: false, createdAt: at(-1), updatedAt: at(-1, 17) },
      { id: 'ord_3', externalId: 'CF-1003', number: 'WEB-1003', customerName: 'منى إبراهيم', phone: '01233335555', address: 'الجيزة', products: 'دعوة زفاف × 200', quantity: 200, pricingStatus: 'accepted', designStatus: 'approved', stage: 'production', total: 2400, setupFee: 150, trackingToken: 'track-demo-1003', notes: '', archived: false, createdAt: at(-3), updatedAt: at(-1) },
    ], notifications: [
      { id: 'ntf_1', category: 'المخزون', title: 'مخزون منخفض', message: 'كرتون أبيض 300 جم وصل إلى 86 فرخ — حد إعادة الطلب 100', read: false, createdAt: at(0, 8), recordType: 'item', recordId: 'itm_3', severity: 'warning' },
      { id: 'ntf_2', category: 'التشغيل', title: 'أمر شغل متأخر', message: 'بنر إعلاني — روافد تجاوز موعد التسليم', read: false, createdAt: at(0, 9), recordType: 'workOrder', recordId: 'wo_3', severity: 'danger' },
      { id: 'ntf_3', category: 'طلبات العملاء', title: 'طلب جديد يحتاج تسعيرًا', message: 'WEB-1001 · كروت شخصية × 1000', read: false, createdAt: at(0, 8), recordType: 'order', recordId: 'ord_1', severity: 'info' },
      { id: 'ntf_4', category: 'التسليم', title: 'عملان جاهزان للتسليم', message: 'راجع أوامر الشغل الجاهزة قبل نهاية اليوم', read: true, createdAt: at(-1), recordType: 'workOrder', recordId: 'wo_2', severity: 'success' },
    ], audit: [{ id: 'aud_1', action: 'تهيئة', entityType: 'settings', description: 'تم إنشاء بيانات البداية التجريبية', user: 'النظام', createdAt: nowIso() }], users: [{ id: 'usr_admin', name: 'مدير النظام', username: 'admin', role: 'admin', pinHash: '', active: true, createdAt: nowIso() }], settings: { ...defaultSettings }, counters: { invoice: 128, purchase: 41, quote: 18, workOrder: 48, cash: 100, customer: 6, supplier: 4, item: 10, service: 6, order: 1003 },
  };
}

export function normalizeState(state: AppState): AppState {
  return {
    ...state,
    salesReturns: state.salesReturns ?? [],
    users: state.users?.length ? state.users : [{ id: 'usr_admin', name: 'مدير النظام', username: 'admin', role: 'admin', pinHash: '', active: true, createdAt: nowIso() }],
    notifications: state.notifications ?? [],
    audit: state.audit ?? [],
    settings: { ...defaultSettings, ...(state.settings ?? {}) },
    counters: state.counters ?? {},
  };
}

export function invoiceNet(inv: Invoice): number {
  return calculateInvoiceTotals(inv.items, inv.discountType, inv.discountValue, inv.paid, inv.manualNet).net;
}
