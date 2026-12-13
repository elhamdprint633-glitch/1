import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/services/seed';
import { appReducer } from '@/store/reducer';
import { calculateInvoiceTotals, evaluateExpression } from '@/utils/money';
import { cashBalance, customerBalance, supplierBalance } from '@/services/selectors';
import type { CashTransaction, Invoice, Purchase, SalesReturn } from '@/types/domain';
import { createId } from '@/utils/id';
import { nowIso, todayInput, dateInput } from '@/utils/date';

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  const state = createSeedState();
  const item = state.items[0];
  return { id: createId('inv'), number: '', customerId: 'cus_1', date: todayInput(), dueDate: dateInput(2), status: 'draft', items: [{ id: createId('line'), itemId: item.id, name: item.name, description: '', quantity: 2, unit: item.unit, unitPrice: 20, discountType: 'fixed', discountValue: 0, costAtSale: item.averageCost }], discountType: 'fixed', discountValue: 0, paid: 0, notes: '', attachments: [], inventoryPosted: false, paymentPosted: false, createdAt: nowIso(), updatedAt: nowIso(), ...overrides };
}

describe('الحسابات المالية', () => {
  it('يحسب خصم البند والفاتورة والصافي اليدوي دون فقدان التسوية', () => {
    const invoice = makeInvoice({ paid: 10, discountType: 'percent', discountValue: 10, manualNet: 35 });
    const totals = calculateInvoiceTotals(invoice.items, invoice.discountType, invoice.discountValue, invoice.paid, invoice.manualNet);
    expect(totals.subtotal).toBe(40);
    expect(totals.invoiceDiscount).toBe(4);
    expect(totals.net).toBe(35);
    expect(totals.adjustment).toBe(-1);
    expect(totals.remaining).toBe(25);
  });
  it('يدعم التعبيرات الحسابية دون eval', () => {
    expect(evaluateExpression('100+50')).toBe(150);
    expect(evaluateExpression('(200-30)/2')).toBe(85);
    expect(evaluateExpression('10×5')).toBe(50);
    expect(evaluateExpression('10/0')).toBeNull();
    expect(evaluateExpression('alert(1)')).toBeNull();
  });
});

describe('دورة الفاتورة والمخزون والخزينة', () => {
  it('لا تخصم المسودة مخزونًا ولا تسجل تحصيلًا', () => {
    const state = createSeedState(); const invoice = makeInvoice({ paid: 20 }); const stock = state.items[0].stock; const cash = state.cash.length;
    const next = appReducer(state, { type: 'invoice/save', invoice, post: false });
    expect(next.invoices.find(entry => entry.id === invoice.id)?.status).toBe('draft');
    expect(next.items[0].stock).toBe(stock);
    expect(next.cash.length).toBe(cash);
  });
  it('يعتمد الفاتورة ويخصم المخزون ويسجل التحصيل وأمر الشغل مرة واحدة', () => {
    const state = createSeedState(); const invoice = makeInvoice({ paid: 20 }); const stock = state.items[0].stock; const cash = state.cash.length;
    let next = appReducer(state, { type: 'invoice/save', invoice, post: true });
    const saved = next.invoices.find(entry => entry.id === invoice.id)!;
    expect(saved.status).toBe('processing'); expect(saved.inventoryPosted).toBe(true); expect(next.items[0].stock).toBe(stock - 2); expect(next.cash.length).toBe(cash + 1); expect(next.workOrders.some(order => order.invoiceId === invoice.id)).toBe(true);
    next = appReducer(next, { type: 'invoice/save', invoice: saved, post: true });
    expect(next.items[0].stock).toBe(stock - 2); expect(next.cash.length).toBe(cash + 1);
  });
  it('لا يعتمد حالة تشغيل عند اختيار الحفظ كمسودة', () => {
    const state = createSeedState(); const invoice = makeInvoice({ status: 'processing', paid: 20 }); const stock = state.items[0].stock;
    const next = appReducer(state, { type: 'invoice/save', invoice, post: false });
    expect(next.invoices.find(entry => entry.id === invoice.id)?.status).toBe('draft'); expect(next.items[0].stock).toBe(stock); expect(next.cash.length).toBe(state.cash.length);
  });
  it('يمنع تكرار التحصيل باستخدام Idempotency Key', () => {
    const state = createSeedState(); const invoice = makeInvoice(); const posted = appReducer(state, { type: 'invoice/save', invoice, post: true });
    const action = { type: 'invoice/payment' as const, id: invoice.id, amount: 10, method: 'نقدي', idempotencyKey: 'same-payment' };
    const once = appReducer(posted, action); const twice = appReducer(once, action);
    expect(twice.cash.length).toBe(once.cash.length); expect(twice.invoices.find(entry => entry.id === invoice.id)?.paid).toBe(10);
  });
  it('يرفض اعتماد كمية أكبر من الرصيد ويحفظها كمسودة', () => {
    const state = createSeedState(); const invoice = makeInvoice(); invoice.items[0].quantity = state.items[0].stock + 1;
    const next = appReducer(state, { type: 'invoice/save', invoice, post: true });
    expect(next.invoices.find(entry => entry.id === invoice.id)?.status).toBe('draft'); expect(next.items[0].stock).toBe(state.items[0].stock); expect(next.cash.length).toBe(state.cash.length);
  });
});

describe('عكس الخزينة', () => {
  it('يعيد الرصيد لما قبل الحركة مع الاحتفاظ بالأصل والمستند العكسي', () => {
    const state = createSeedState(); const before = cashBalance(state);
    const transaction: CashTransaction = { id: 'cash-test-reverse', number: '', date: nowIso(), direction: 'in', kind: 'إيراد آخر', description: 'اختبار عكس', partyType: 'other', amount: 100, method: 'نقدي', idempotencyKey: 'reverse-test', user: 'اختبار', createdAt: nowIso() };
    const added = appReducer(state, { type: 'cash/add', transaction }); expect(cashBalance(added)).toBe(before + 100);
    const reversed = appReducer(added, { type: 'cash/reverse', id: transaction.id, reason: 'اختبار' });
    expect(cashBalance(reversed)).toBe(before); expect(reversed.cash.length).toBe(added.cash.length + 1); expect(reversed.cash.find(entry => entry.id === transaction.id)?.reversedBy).toBeTruthy();
  });
  it('يعيد المدفوع في الفاتورة عند عكس تحصيل مرتبط', () => {
    const state = createSeedState(); const invoice = makeInvoice({ paid: 20 }); const posted = appReducer(state, { type: 'invoice/save', invoice, post: true }); const linked = posted.cash.find(entry => entry.referenceId === invoice.id)!; const before = customerBalance(posted, invoice.customerId);
    const reversed = appReducer(posted, { type: 'cash/reverse', id: linked.id, reason: 'إلغاء تحصيل' });
    expect(reversed.invoices.find(entry => entry.id === invoice.id)?.paid).toBe(0); expect(customerBalance(reversed, invoice.customerId)).toBe(before + 20); expect(cashBalance(reversed)).toBe(cashBalance(state));
  });
});

describe('المشتريات والمرتجعات', () => {
  it('يحدث متوسط التكلفة وحساب المورد والخزينة', () => {
    const state = createSeedState(); const item = state.items[0]; const oldStock = item.stock; const oldCost = item.averageCost; const purchase: Purchase = { id: createId('pur'), number: '', supplierId: 'sup_1', date: todayInput(), items: [{ id: createId('line'), itemId: item.id, name: item.name, description: '', quantity: 10, unit: item.unit, unitPrice: 20, discountType: 'fixed', discountValue: 0, costAtSale: 20 }], discountType: 'fixed', discountValue: 0, paid: 50, paymentMethod: 'نقدي', notes: '', inventoryPosted: false, paymentPosted: false, createdAt: nowIso() };
    const next = appReducer(state, { type: 'purchase/save', purchase }); const updated = next.items[0];
    expect(updated.stock).toBe(oldStock + 10); expect(updated.averageCost).toBeCloseTo((oldStock * oldCost + 200) / (oldStock + 10), 2); expect(next.purchases[0].inventoryPosted).toBe(true); expect(next.purchases[0].paymentPosted).toBe(true); expect(supplierBalance(next, 'sup_1')).toBe(supplierBalance(state, 'sup_1') + 150); expect(cashBalance(next)).toBe(cashBalance(state) - 50);
  });
  it('يرتبط المرتجع بالفاتورة ويعيد المخزون دون حذف الأصل', () => {
    const state = createSeedState(); const invoice = makeInvoice({ paid: 40 }); const posted = appReducer(state, { type: 'invoice/save', invoice, post: true }); const saved = posted.invoices.find(entry => entry.id === invoice.id)!; const stockAfterSale = posted.items[0].stock;
    const salesReturn: SalesReturn = { id: createId('ret'), number: 'RET-1', invoiceId: invoice.id, customerId: invoice.customerId, date: nowIso(), items: [{ ...saved.items[0], quantity: 1 }], amount: 20, refund: 20, restock: true, reason: 'اختبار', createdAt: nowIso() };
    const next = appReducer(posted, { type: 'return/create', salesReturn });
    expect(next.invoices.some(entry => entry.id === invoice.id)).toBe(true); expect(next.items[0].stock).toBe(stockAfterSale + 1); expect(next.salesReturns).toHaveLength(1); expect(customerBalance(next, invoice.customerId)).toBe(customerBalance(posted, invoice.customerId));
  });
});
