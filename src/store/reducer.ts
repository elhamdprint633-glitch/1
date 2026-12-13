import type { AppNotification, AppState, AuditEntry, CashTransaction, Customer, CustomerOrder, Invoice, InvoiceItem, Item, Purchase, Quote, SalesReturn, Service, StockMovement, Supplier, UserAccount, WorkOrder, WorkStage } from '@/types/domain';
import { createId, nextNumber } from '@/utils/id';
import { nowIso } from '@/utils/date';
import { calculateInvoiceTotals, roundMoney } from '@/utils/money';
import { createSeedState } from '@/services/seed';

export type AppAction =
  | { type: 'invoice/save'; invoice: Invoice; post: boolean }
  | { type: 'invoice/status'; id: string; status: Invoice['status'] }
  | { type: 'invoice/payment'; id: string; amount: number; method: string; idempotencyKey: string }
  | { type: 'customer/save'; customer: Customer }
  | { type: 'customer/delete'; id: string }
  | { type: 'supplier/save'; supplier: Supplier }
  | { type: 'item/save'; item: Item }
  | { type: 'service/save'; service: Service }
  | { type: 'purchase/save'; purchase: Purchase }
  | { type: 'cash/add'; transaction: CashTransaction }
  | { type: 'cash/reverse'; id: string; reason: string }
  | { type: 'stock/adjust'; itemId: string; actual: number; note: string }
  | { type: 'return/create'; salesReturn: SalesReturn }
  | { type: 'workOrder/save'; workOrder: WorkOrder }
  | { type: 'workOrder/stage'; id: string; stage: WorkStage }
  | { type: 'quote/save'; quote: Quote }
  | { type: 'quote/convert'; id: string; invoice: Invoice }
  | { type: 'order/save'; order: CustomerOrder }
  | { type: 'order/delete'; id: string }
  | { type: 'notification/read'; id: string }
  | { type: 'notification/readAll' }
  | { type: 'notification/clear' }
  | { type: 'settings/update'; settings: Partial<AppState['settings']> }
  | { type: 'user/save'; user: UserAccount }
  | { type: 'user/toggle'; id: string }
  | { type: 'stock/reserve'; itemId: string; quantity: number; workOrderId: string }
  | { type: 'stock/release'; itemId: string; quantity: number; workOrderId: string }
  | { type: 'stock/waste'; itemId: string; quantity: number; workOrderId: string; reason: string }
  | { type: 'state/replace'; state: AppState }
  | { type: 'state/reset' };

const audit = (action: string, entityType: AuditEntry['entityType'], description: string, entityId?: string): AuditEntry => ({ id: createId('aud'), action, entityType, entityId, description, user: 'مدير النظام', createdAt: nowIso() });
const notification = (title: string, message: string, category: string, severity: AppNotification['severity'] = 'success', recordType?: AppNotification['recordType'], recordId?: string): AppNotification => ({ id: createId('ntf'), title, message, category, severity, recordType, recordId, read: false, createdAt: nowIso() });
const withAudit = (state: AppState, entry: AuditEntry, note?: AppNotification): AppState => ({ ...state, audit: [entry, ...state.audit].slice(0, 2000), notifications: note ? [note, ...state.notifications].slice(0, 400) : state.notifications });
const activeInvoice = (invoice: Invoice) => !['draft', 'quote', 'cancelled'].includes(invoice.status);
const lineCost = (line: InvoiceItem) => line.quantity * line.costAtSale;

function postInvoiceInventory(state: AppState, invoice: Invoice): AppState {
  if (invoice.inventoryPosted || !activeInvoice(invoice)) return state;
  const lines = invoice.items.filter(line => line.itemId);
  for (const line of lines) {
    const item = state.items.find(entry => entry.id === line.itemId);
    if (!item) return withAudit(state, audit('رفض', 'invoice', `تعذر اعتماد ${invoice.number}: الصنف غير موجود`, invoice.id), notification('تعذر اعتماد الفاتورة', 'أحد الأصناف غير موجود في المخزون', 'المخزون', 'danger', 'invoice', invoice.id));
    if (item.stock < line.quantity) return withAudit(state, audit('رفض', 'invoice', `رصيد غير كافٍ للصنف ${item.name}`, invoice.id), notification('رصيد غير كافٍ', `المتاح من ${item.name} هو ${item.stock} ${item.unit}`, 'المخزون', 'danger', 'item', item.id));
  }
  const movements: StockMovement[] = lines.map(line => ({ id: createId('sm'), itemId: line.itemId as string, date: invoice.date, type: 'sale', quantity: -line.quantity, unitCost: line.costAtSale, referenceType: 'invoice', referenceId: invoice.id, note: `صرف فاتورة ${invoice.number}`, user: 'مدير النظام' }));
  const items = state.items.map(item => {
    const quantity = lines.filter(line => line.itemId === item.id).reduce((sum, line) => sum + line.quantity, 0);
    return quantity ? { ...item, stock: roundMoney(item.stock - quantity), updatedAt: nowIso() } : item;
  });
  return { ...state, items, stockMovements: [...movements, ...state.stockMovements] };
}

function postInvoicePayment(state: AppState, invoice: Invoice): AppState {
  if (invoice.paymentPosted || invoice.paid <= 0 || !activeInvoice(invoice)) return state;
  const key = `invoice-payment-${invoice.id}`;
  if (state.cash.some(entry => entry.idempotencyKey === key)) return state;
  const number = nextNumber(state.counters, 'cash', 'TR');
  const transaction: CashTransaction = { id: createId('cash'), number: number.number, date: invoice.date, direction: 'in', kind: 'تحصيل عميل', description: `تحصيل من فاتورة ${invoice.number}`, partyType: 'customer', partyId: invoice.customerId, amount: invoice.paid, method: 'نقدي', referenceType: 'invoice', referenceId: invoice.id, idempotencyKey: key, user: 'مدير النظام', createdAt: nowIso() };
  return { ...state, counters: number.counters, cash: [transaction, ...state.cash] };
}

function createWorkOrderForInvoice(state: AppState, invoice: Invoice): AppState {
  if (!activeInvoice(invoice) || state.workOrders.some(order => order.invoiceId === invoice.id)) return state;
  const number = nextNumber(state.counters, 'workOrder', 'WO');
  const order: WorkOrder = { id: createId('wo'), number: number.number, invoiceId: invoice.id, customerId: invoice.customerId, title: invoice.items[0]?.name ?? `أمر شغل ${invoice.number}`, workType: 'طباعة', specifications: invoice.items.map(line => `${line.name} × ${line.quantity}`).join(' · '), quantity: invoice.items.reduce((sum, line) => sum + line.quantity, 0), dueDate: invoice.dueDate, stage: 'new', priority: 'normal', assignee: 'غير محدد', materialsCost: roundMoney(invoice.items.reduce((sum, line) => sum + lineCost(line), 0)), laborCost: 0, externalCost: 0, wasteCost: 0, saleValue: calculateInvoiceTotals(invoice.items, invoice.discountType, invoice.discountValue, invoice.paid, invoice.manualNet).net, createdAt: nowIso(), updatedAt: nowIso() };
  return { ...state, counters: number.counters, workOrders: [order, ...state.workOrders] };
}

function saveInvoice(state: AppState, incoming: Invoice, post: boolean): AppState {
  const exists = state.invoices.find(invoice => invoice.id === incoming.id);
  if (exists && exists.inventoryPosted && JSON.stringify(exists.items) !== JSON.stringify(incoming.items)) {
    return withAudit(state, audit('رفض', 'invoice', `لا يمكن تعديل بنود فاتورة معتمدة ${exists.number}`, exists.id), notification('التعديل غير مسموح', 'أنشئ مرتجعًا أو مستندًا عكسيًا بدل تعديل البنود المعتمدة', 'الحسابات', 'warning', 'invoice', exists.id));
  }
  let next = state;
  let invoice = { ...incoming, updatedAt: nowIso() };
  if (!exists) {
    const number = incoming.number || nextNumber(state.counters, 'invoice', state.settings.invoicePrefix).number;
    if (!incoming.number) next = { ...next, counters: nextNumber(next.counters, 'invoice', next.settings.invoicePrefix).counters };
    invoice = { ...invoice, number, createdAt: incoming.createdAt || nowIso() };
  }
  if (!post && !exists) invoice.status = 'draft';
  if (post && invoice.status === 'draft') invoice.status = 'processing';
  if (post && invoice.status === 'quote') invoice.status = 'processing';
  const totals = calculateInvoiceTotals(invoice.items, invoice.discountType, invoice.discountValue, invoice.paid, invoice.manualNet);
  invoice.paid = totals.paid;
  next = { ...next, invoices: exists ? next.invoices.map(entry => entry.id === invoice.id ? invoice : entry) : [invoice, ...next.invoices] };
  if (activeInvoice(invoice)) {
    next = postInvoiceInventory(next, invoice);
    const posted = next.invoices.find(entry => entry.id === invoice.id);
    const inventorySucceeded = next.stockMovements.some(movement => movement.referenceId === invoice.id && movement.type === 'sale') || invoice.items.every(line => !line.itemId);
    if (posted && inventorySucceeded) {
      invoice = { ...posted, inventoryPosted: true, paymentPosted: posted.paymentPosted || invoice.paid <= 0 };
      next = { ...next, invoices: next.invoices.map(entry => entry.id === invoice.id ? invoice : entry) };
      next = postInvoicePayment(next, invoice);
      invoice = { ...invoice, paymentPosted: invoice.paid > 0 };
      next = { ...next, invoices: next.invoices.map(entry => entry.id === invoice.id ? invoice : entry) };
      next = createWorkOrderForInvoice(next, invoice);
    } else {
      next = { ...next, invoices: next.invoices.map(entry => entry.id === invoice.id ? { ...entry, status: 'draft' } : entry) };
      return withAudit(next, audit('رفض', 'invoice', `تم حفظ ${invoice.number} كمسودة بسبب مشكلة المخزون`, invoice.id));
    }
  }
  return withAudit(next, audit(exists ? 'تعديل' : 'إنشاء', 'invoice', `${exists ? 'تعديل' : 'إنشاء'} فاتورة ${invoice.number}`, invoice.id), notification(exists ? 'تم تحديث الفاتورة' : 'تم حفظ الفاتورة', `${invoice.number} · ${invoice.items.length} بنود`, 'المبيعات', 'success', 'invoice', invoice.id));
}

function savePurchase(state: AppState, incoming: Purchase): AppState {
  const exists = state.purchases.find(purchase => purchase.id === incoming.id);
  if (exists) return state;
  if (!incoming.supplierId || !incoming.items.length || incoming.items.some(line => !line.itemId || line.quantity <= 0 || line.unitPrice < 0 || !state.items.some(item => item.id === line.itemId))) return { ...state, notifications: [notification('وارد غير صالح', 'اختر المورد والأصناف والكميات بشكل صحيح', 'المشتريات', 'danger'), ...state.notifications] };
  let next = state;
  const generated = nextNumber(next.counters, 'purchase', 'PUR');
  const calculated = calculateInvoiceTotals(incoming.items, incoming.discountType, incoming.discountValue, incoming.paid);
  const purchase = { ...incoming, number: incoming.number || generated.number, paid: calculated.paid, inventoryPosted: true, paymentPosted: calculated.paid > 0, createdAt: incoming.createdAt || nowIso() };
  next = { ...next, counters: generated.counters, purchases: [purchase, ...next.purchases] };
  const movements: StockMovement[] = [];
  const items = next.items.map(item => {
    const lines = purchase.items.filter(line => line.itemId === item.id);
    if (!lines.length) return item;
    const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
    const oldValue = item.stock * item.averageCost;
    const newValue = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    const newStock = item.stock + quantity;
    lines.forEach(line => movements.push({ id: createId('sm'), itemId: item.id, date: purchase.date, type: 'purchase', quantity: line.quantity, unitCost: line.unitPrice, referenceType: 'purchase', referenceId: purchase.id, note: `وارد ${purchase.number}`, user: 'مدير النظام' }));
    return { ...item, stock: roundMoney(newStock), averageCost: newStock > 0 ? roundMoney((oldValue + newValue) / newStock) : item.averageCost, purchasePrice: lines[lines.length - 1].unitPrice, updatedAt: nowIso() };
  });
  next = { ...next, items, stockMovements: [...movements, ...next.stockMovements] };
  if (purchase.paid > 0 && !next.cash.some(entry => entry.idempotencyKey === `purchase-payment-${purchase.id}`)) {
    const cashNumber = nextNumber(next.counters, 'cash', 'TR');
    const transaction: CashTransaction = { id: createId('cash'), number: cashNumber.number, date: purchase.date, direction: 'out', kind: 'دفع مورد', description: `دفع لفاتورة وارد ${purchase.number}`, partyType: 'supplier', partyId: purchase.supplierId, amount: purchase.paid, method: purchase.paymentMethod, referenceType: 'purchase', referenceId: purchase.id, idempotencyKey: `purchase-payment-${purchase.id}`, user: 'مدير النظام', createdAt: nowIso() };
    next = { ...next, counters: cashNumber.counters, cash: [transaction, ...next.cash] };
  }
  return withAudit(next, audit('إنشاء', 'purchase', `تسجيل وارد ${purchase.number}`, purchase.id), notification('تم تسجيل الوارد', `${purchase.number} · تم تحديث المخزون وحساب المورد`, 'المشتريات', 'success', 'purchase', purchase.id));
}

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'invoice/save': return saveInvoice(state, action.invoice, action.post);
    case 'invoice/status': {
      const current = state.invoices.find(invoice => invoice.id === action.id);
      if (!current) return state;
      let next = { ...state, invoices: state.invoices.map(invoice => invoice.id === action.id ? { ...invoice, status: action.status, updatedAt: nowIso() } : invoice) };
      const updated = next.invoices.find(invoice => invoice.id === action.id) as Invoice;
      if (activeInvoice(updated) && !current.inventoryPosted) {
        next = postInvoiceInventory(next, updated);
        const success = next.stockMovements.some(movement => movement.referenceId === updated.id && movement.type === 'sale') || updated.items.every(line => !line.itemId);
        if (!success) return { ...state, notifications: [notification('تعذر تغيير الحالة', 'راجع رصيد الأصناف قبل اعتماد الفاتورة', 'المخزون', 'danger', 'invoice', updated.id), ...state.notifications] };
        next = { ...next, invoices: next.invoices.map(invoice => invoice.id === updated.id ? { ...invoice, inventoryPosted: true } : invoice) };
        next = postInvoicePayment(next, { ...updated, inventoryPosted: true });
        next = { ...next, invoices: next.invoices.map(invoice => invoice.id === updated.id ? { ...invoice, paymentPosted: invoice.paid > 0 } : invoice) };
        next = createWorkOrderForInvoice(next, updated);
      }
      return withAudit(next, audit('تغيير حالة', 'invoice', `${updated.number}: ${current.status} ← ${action.status}`, updated.id));
    }
    case 'invoice/payment': {
      const invoice = state.invoices.find(entry => entry.id === action.id);
      if (!invoice || !activeInvoice(invoice) || action.amount <= 0) return state;
      if (state.cash.some(entry => entry.idempotencyKey === action.idempotencyKey)) return state;
      const totals = calculateInvoiceTotals(invoice.items, invoice.discountType, invoice.discountValue, invoice.paid, invoice.manualNet);
      const amount = roundMoney(Math.min(action.amount, totals.remaining));
      if (amount <= 0) return state;
      const number = nextNumber(state.counters, 'cash', 'TR');
      const transaction: CashTransaction = { id: createId('cash'), number: number.number, date: nowIso(), direction: 'in', kind: 'تحصيل عميل', description: `تحصيل إضافي من فاتورة ${invoice.number}`, partyType: 'customer', partyId: invoice.customerId, amount, method: action.method, referenceType: 'invoice', referenceId: invoice.id, idempotencyKey: action.idempotencyKey, user: 'مدير النظام', createdAt: nowIso() };
      const next = { ...state, counters: number.counters, invoices: state.invoices.map(entry => entry.id === invoice.id ? { ...entry, paid: roundMoney(entry.paid + amount), paymentPosted: true, updatedAt: nowIso() } : entry), cash: [transaction, ...state.cash] };
      return withAudit(next, audit('تحصيل', 'invoice', `تحصيل ${amount} من ${invoice.number}`, invoice.id), notification('تم تسجيل التحصيل', `${amount} ج.م · ${invoice.number}`, 'الخزينة', 'success', 'invoice', invoice.id));
    }
    case 'customer/save': {
      const exists = state.customers.some(customer => customer.id === action.customer.id);
      const customer = { ...action.customer, updatedAt: nowIso(), createdAt: action.customer.createdAt || nowIso() };
      return withAudit({ ...state, counters: exists ? state.counters : { ...state.counters, customer: (state.counters.customer ?? state.customers.length) + 1 }, customers: exists ? state.customers.map(entry => entry.id === customer.id ? customer : entry) : [customer, ...state.customers] }, audit(exists ? 'تعديل' : 'إضافة', 'customer', `${exists ? 'تعديل' : 'إضافة'} العميل ${customer.name}`, customer.id), notification(exists ? 'تم تحديث العميل' : 'تمت إضافة العميل', customer.name, 'العملاء', 'success', 'customer', customer.id));
    }
    case 'customer/delete': {
      if (state.invoices.some(invoice => invoice.customerId === action.id) || state.cash.some(entry => entry.partyId === action.id)) return { ...state, notifications: [notification('لا يمكن حذف العميل', 'العميل مرتبط بمستندات مالية؛ يمكنك تعطيله بدلًا من حذفه', 'العملاء', 'warning', 'customer', action.id), ...state.notifications] };
      return withAudit({ ...state, customers: state.customers.filter(customer => customer.id !== action.id) }, audit('حذف', 'customer', 'حذف عميل غير مرتبط بمستندات', action.id));
    }
    case 'supplier/save': {
      const exists = state.suppliers.some(supplier => supplier.id === action.supplier.id);
      const supplier = { ...action.supplier, updatedAt: nowIso(), createdAt: action.supplier.createdAt || nowIso() };
      return withAudit({ ...state, counters: exists ? state.counters : { ...state.counters, supplier: (state.counters.supplier ?? state.suppliers.length) + 1 }, suppliers: exists ? state.suppliers.map(entry => entry.id === supplier.id ? supplier : entry) : [supplier, ...state.suppliers] }, audit(exists ? 'تعديل' : 'إضافة', 'supplier', `${exists ? 'تعديل' : 'إضافة'} المورد ${supplier.name}`, supplier.id), notification('تم حفظ المورد', supplier.name, 'الموردون', 'success', 'supplier', supplier.id));
    }
    case 'item/save': {
      const exists = state.items.some(item => item.id === action.item.id);
      const item = { ...action.item, updatedAt: nowIso(), createdAt: action.item.createdAt || nowIso() };
      let next = { ...state, counters: exists ? state.counters : { ...state.counters, item: (state.counters.item ?? state.items.length) + 1 }, items: exists ? state.items.map(entry => entry.id === item.id ? { ...item, stock: entry.stock, averageCost: entry.averageCost } : entry) : [item, ...state.items] };
      if (!exists && item.stock > 0) next = { ...next, stockMovements: [{ id: createId('sm'), itemId: item.id, date: nowIso(), type: 'adjustment', quantity: item.stock, unitCost: item.averageCost, referenceType: 'item', referenceId: item.id, note: 'رصيد افتتاحي', user: 'مدير النظام' }, ...next.stockMovements] };
      return withAudit(next, audit(exists ? 'تعديل' : 'إضافة', 'item', `${exists ? 'تعديل' : 'إضافة'} الصنف ${item.name}`, item.id), notification('تم حفظ الصنف', item.name, 'المخزون', 'success', 'item', item.id));
    }
    case 'service/save': {
      const exists = state.services.some(service => service.id === action.service.id);
      return withAudit({ ...state, counters: exists ? state.counters : { ...state.counters, service: (state.counters.service ?? state.services.length) + 1 }, services: exists ? state.services.map(entry => entry.id === action.service.id ? action.service : entry) : [action.service, ...state.services] }, audit(exists ? 'تعديل' : 'إضافة', 'service', `حفظ الخدمة ${action.service.name}`, action.service.id), notification('تم حفظ الخدمة', action.service.name, 'الخدمات', 'success', 'service', action.service.id));
    }
    case 'purchase/save': return savePurchase(state, action.purchase);
    case 'cash/add': {
      if (action.transaction.amount <= 0 || state.cash.some(entry => entry.idempotencyKey === action.transaction.idempotencyKey)) return state;
      const number = nextNumber(state.counters, 'cash', 'TR');
      const transaction = { ...action.transaction, number: action.transaction.number || number.number, createdAt: nowIso() };
      return withAudit({ ...state, counters: number.counters, cash: [transaction, ...state.cash] }, audit('حركة خزينة', 'cash', `${transaction.description} · ${transaction.amount}`, transaction.id), notification('تم تسجيل حركة الخزينة', transaction.description, 'الخزينة', 'success', 'cash', transaction.id));
    }
    case 'cash/reverse': {
      const original = state.cash.find(entry => entry.id === action.id);
      if (!original || original.reversedBy) return state;
      const number = nextNumber(state.counters, 'cash', 'TR');
      const reversal: CashTransaction = { ...original, id: createId('cash'), number: number.number, direction: original.direction === 'in' ? 'out' : 'in', kind: 'عكس حركة', description: `عكس ${original.number} — ${action.reason}`, idempotencyKey: `reversal-${original.id}`, referenceId: original.id, createdAt: nowIso() };
      const invoices = original.referenceType === 'invoice' && original.direction === 'in' ? state.invoices.map(invoice => invoice.id === original.referenceId ? { ...invoice, paid: roundMoney(Math.max(0, invoice.paid - original.amount)), paymentPosted: invoice.paid - original.amount > 0, updatedAt: nowIso() } : invoice) : state.invoices;
      const purchases = original.referenceType === 'purchase' && original.direction === 'out' ? state.purchases.map(purchase => purchase.id === original.referenceId ? { ...purchase, paid: roundMoney(Math.max(0, purchase.paid - original.amount)), paymentPosted: purchase.paid - original.amount > 0 } : purchase) : state.purchases;
      return withAudit({ ...state, counters: number.counters, invoices, purchases, cash: [reversal, ...state.cash.map(entry => entry.id === original.id ? { ...entry, reversedBy: reversal.id } : entry)] }, audit('عكس', 'cash', `عكس الحركة ${original.number}`, original.id), notification('تم عكس الحركة', original.number, 'الخزينة', 'warning', 'cash', reversal.id));
    }
    case 'stock/adjust': {
      const item = state.items.find(entry => entry.id === action.itemId);
      if (!item || action.actual < 0) return state;
      const difference = roundMoney(action.actual - item.stock);
      if (!difference) return state;
      const movement: StockMovement = { id: createId('sm'), itemId: item.id, date: nowIso(), type: 'adjustment', quantity: difference, unitCost: item.averageCost, referenceType: 'item', referenceId: item.id, note: action.note || 'تسوية جرد', user: 'مدير النظام' };
      return withAudit({ ...state, items: state.items.map(entry => entry.id === item.id ? { ...entry, stock: action.actual, updatedAt: nowIso() } : entry), stockMovements: [movement, ...state.stockMovements] }, audit('جرد', 'item', `تسوية ${item.name}: فرق ${difference}`, item.id), notification('تم اعتماد التسوية', `${item.name} · الفرق ${difference}`, 'الجرد', 'success', 'item', item.id));
    }
    case 'return/create': {
      const invoice = state.invoices.find(entry => entry.id === action.salesReturn.invoiceId);
      if (!invoice || state.salesReturns.some(entry => entry.id === action.salesReturn.id)) return state;
      const validReturn = action.salesReturn.items.length > 0 && action.salesReturn.items.every(line => { const original = invoice.items.find(entry => entry.id === line.id); return original && line.quantity > 0 && line.quantity <= original.quantity; }) && action.salesReturn.amount >= 0 && action.salesReturn.refund >= 0 && action.salesReturn.refund <= action.salesReturn.amount;
      if (!validReturn) return { ...state, notifications: [notification('مرتجع غير صالح', 'راجع الكميات وقيمة الرد النقدي', 'المبيعات', 'danger', 'invoice', invoice.id), ...state.notifications] };
      const salesReturn = { ...action.salesReturn, createdAt: nowIso() };
      let next: AppState = { ...state, counters: { ...state.counters, return: (state.counters.return ?? 0) + 1 }, salesReturns: [salesReturn, ...state.salesReturns] };
      if (salesReturn.restock) {
        const movements: StockMovement[] = salesReturn.items.filter(line => line.itemId).map(line => ({ id: createId('sm'), itemId: line.itemId as string, date: salesReturn.date, type: 'return', quantity: line.quantity, unitCost: line.costAtSale, referenceType: 'invoice', referenceId: salesReturn.id, note: `مرتجع ${salesReturn.number}`, user: 'مدير النظام' }));
        next = { ...next, stockMovements: [...movements, ...next.stockMovements], items: next.items.map(item => { const quantity = salesReturn.items.filter(line => line.itemId === item.id).reduce((sum, line) => sum + line.quantity, 0); return quantity ? { ...item, stock: roundMoney(item.stock + quantity), updatedAt: nowIso() } : item; }) };
      }
      if (salesReturn.refund > 0) {
        const number = nextNumber(next.counters, 'cash', 'TR');
        const transaction: CashTransaction = { id: createId('cash'), number: number.number, date: nowIso(), direction: 'out', kind: 'رد مرتجع عميل', description: `رد مرتجع ${salesReturn.number}`, partyType: 'customer', partyId: salesReturn.customerId, amount: salesReturn.refund, method: 'نقدي', referenceType: 'invoice', referenceId: salesReturn.id, idempotencyKey: `return-refund-${salesReturn.id}`, user: 'مدير النظام', createdAt: nowIso() };
        next = { ...next, counters: number.counters, cash: [transaction, ...next.cash] };
      }
      return withAudit(next, audit('مرتجع', 'invoice', `إنشاء مرتجع ${salesReturn.number} للفاتورة ${invoice.number}`, salesReturn.id), notification('تم تسجيل المرتجع', `${salesReturn.number} · لا تغيير على الفاتورة الأصلية`, 'المبيعات', 'success', 'invoice', salesReturn.id));
    }
    case 'workOrder/save': {
      const exists = state.workOrders.some(order => order.id === action.workOrder.id);
      return withAudit({ ...state, counters: exists ? state.counters : { ...state.counters, workOrder: (state.counters.workOrder ?? state.workOrders.length) + 1 }, workOrders: exists ? state.workOrders.map(order => order.id === action.workOrder.id ? { ...action.workOrder, updatedAt: nowIso() } : order) : [action.workOrder, ...state.workOrders] }, audit(exists ? 'تعديل' : 'إضافة', 'workOrder', `حفظ أمر الشغل ${action.workOrder.number}`, action.workOrder.id), notification('تم حفظ أمر الشغل', action.workOrder.number, 'التشغيل', 'success', 'workOrder', action.workOrder.id));
    }
    case 'workOrder/stage': {
      const order = state.workOrders.find(entry => entry.id === action.id);
      if (!order || order.stage === action.stage) return state;
      const next = { ...state, workOrders: state.workOrders.map(entry => entry.id === order.id ? { ...entry, stage: action.stage, updatedAt: nowIso() } : entry), invoices: order.invoiceId && action.stage === 'delivered' ? state.invoices.map(invoice => invoice.id === order.invoiceId ? { ...invoice, status: 'delivered' as const, updatedAt: nowIso() } : invoice) : state.invoices };
      return withAudit(next, audit('تغيير مرحلة', 'workOrder', `${order.number}: ${order.stage} ← ${action.stage}`, order.id), notification('تم تحديث مرحلة الإنتاج', `${order.number} · ${action.stage}`, 'التشغيل', 'success', 'workOrder', order.id));
    }
    case 'quote/save': {
      const exists = state.quotes.some(quote => quote.id === action.quote.id);
      return withAudit({ ...state, counters: exists ? state.counters : { ...state.counters, quote: (state.counters.quote ?? state.quotes.length) + 1 }, quotes: exists ? state.quotes.map(quote => quote.id === action.quote.id ? action.quote : quote) : [action.quote, ...state.quotes] }, audit(exists ? 'تعديل' : 'إنشاء', 'quote', `حفظ عرض السعر ${action.quote.number}`, action.quote.id), notification('تم حفظ عرض السعر', action.quote.number, 'عروض الأسعار', 'success', 'quote', action.quote.id));
    }
    case 'quote/convert': {
      const quote = state.quotes.find(entry => entry.id === action.id);
      if (!quote || quote.convertedInvoiceId) return state;
      const saved = saveInvoice(state, { ...action.invoice, status: 'draft' }, false);
      const invoice = saved.invoices.find(entry => entry.number === action.invoice.number || entry.id === action.invoice.id);
      if (!invoice) return saved;
      return withAudit({ ...saved, quotes: saved.quotes.map(entry => entry.id === quote.id ? { ...entry, status: 'converted', convertedInvoiceId: invoice.id } : entry) }, audit('تحويل', 'quote', `تحويل ${quote.number} إلى مسودة فاتورة`, quote.id));
    }
    case 'order/save': {
      const exists = state.orders.some(order => order.id === action.order.id);
      const order = { ...action.order, updatedAt: nowIso() };
      return withAudit({ ...state, orders: exists ? state.orders.map(entry => entry.id === order.id ? order : entry) : [order, ...state.orders] }, audit(exists ? 'تعديل' : 'استيراد', 'order', `حفظ طلب العميل ${order.number}`, order.id), notification('تم تحديث طلب العميل', order.number, 'طلبات العملاء', 'success', 'order', order.id));
    }
    case 'order/delete': {
      const order = state.orders.find(entry => entry.id === action.id);
      if (!order || order.invoiceId) return state;
      return withAudit({ ...state, orders: state.orders.filter(entry => entry.id !== action.id) }, audit('حذف', 'order', `حذف الطلب غير المكتمل ${order.number}`, order.id));
    }
    case 'notification/read': return { ...state, notifications: state.notifications.map(entry => entry.id === action.id ? { ...entry, read: true } : entry) };
    case 'notification/readAll': return { ...state, notifications: state.notifications.map(entry => ({ ...entry, read: true })) };
    case 'notification/clear': return { ...state, notifications: [] };
    case 'user/save': {
      const exists = state.users.some(user => user.id === action.user.id);
      return withAudit({ ...state, users: exists ? state.users.map(user => user.id === action.user.id ? action.user : user) : [action.user, ...state.users] }, audit(exists ? 'تعديل' : 'إضافة', 'auth', `حفظ المستخدم ${action.user.name}`, action.user.id));
    }
    case 'user/toggle': return withAudit({ ...state, users: state.users.map(user => user.id === action.id ? { ...user, active: !user.active } : user) }, audit('تغيير حالة', 'auth', 'تفعيل أو تعطيل مستخدم', action.id));
    case 'stock/reserve': {
      const item = state.items.find(entry => entry.id === action.itemId);
      if (!item || action.quantity <= 0 || item.stock - item.reserved < action.quantity) return { ...state, notifications: [notification('الكمية غير متاحة', 'لا يمكن حجز كمية أكبر من المتاح', 'المخزون', 'danger', 'item', action.itemId), ...state.notifications] };
      const movement: StockMovement = { id: createId('sm'), itemId: item.id, date: nowIso(), type: 'reservation', quantity: action.quantity, unitCost: item.averageCost, referenceType: 'workOrder', referenceId: action.workOrderId, note: 'حجز خامات لأمر شغل', user: 'مدير النظام' };
      return withAudit({ ...state, items: state.items.map(entry => entry.id === item.id ? { ...entry, reserved: roundMoney(entry.reserved + action.quantity), updatedAt: nowIso() } : entry), stockMovements: [movement, ...state.stockMovements] }, audit('حجز', 'workOrder', `حجز ${action.quantity} من ${item.name}`, action.workOrderId), notification('تم حجز الخامة', item.name, 'التشغيل', 'success', 'workOrder', action.workOrderId));
    }
    case 'stock/release': {
      const item = state.items.find(entry => entry.id === action.itemId);
      if (!item || action.quantity <= 0) return state;
      const quantity = Math.min(action.quantity, item.reserved);
      const movement: StockMovement = { id: createId('sm'), itemId: item.id, date: nowIso(), type: 'release', quantity: -quantity, unitCost: item.averageCost, referenceType: 'workOrder', referenceId: action.workOrderId, note: 'إلغاء حجز خامات', user: 'مدير النظام' };
      return withAudit({ ...state, items: state.items.map(entry => entry.id === item.id ? { ...entry, reserved: roundMoney(entry.reserved - quantity), updatedAt: nowIso() } : entry), stockMovements: [movement, ...state.stockMovements] }, audit('إلغاء حجز', 'workOrder', `إلغاء حجز ${quantity} من ${item.name}`, action.workOrderId));
    }
    case 'stock/waste': {
      const item = state.items.find(entry => entry.id === action.itemId);
      if (!item || action.quantity <= 0 || item.stock < action.quantity || !action.reason.trim()) return state;
      const cost = roundMoney(action.quantity * item.averageCost);
      const movement: StockMovement = { id: createId('sm'), itemId: item.id, date: nowIso(), type: 'waste', quantity: -action.quantity, unitCost: item.averageCost, referenceType: 'workOrder', referenceId: action.workOrderId, note: `هالك — ${action.reason}`, user: 'مدير النظام' };
      return withAudit({ ...state, items: state.items.map(entry => entry.id === item.id ? { ...entry, stock: roundMoney(entry.stock - action.quantity), updatedAt: nowIso() } : entry), workOrders: state.workOrders.map(order => order.id === action.workOrderId ? { ...order, wasteCost: roundMoney(order.wasteCost + cost), updatedAt: nowIso() } : order), stockMovements: [movement, ...state.stockMovements] }, audit('هالك', 'workOrder', `تسجيل هالك ${action.quantity} من ${item.name}`, action.workOrderId), notification('تم تسجيل الهالك', `${item.name} · تكلفة ${cost}`, 'التشغيل', 'warning', 'workOrder', action.workOrderId));
    }
    case 'settings/update': return { ...state, settings: { ...state.settings, ...action.settings } };
    case 'state/replace': return action.state;
    case 'state/reset': return createSeedState();
    default: return state;
  }
}
