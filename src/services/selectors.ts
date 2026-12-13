import type { AppState, CashTransaction, Customer, Invoice, Item, Purchase, Supplier, WorkOrder } from '@/types/domain';
import { calculateInvoiceTotals, roundMoney } from '@/utils/money';
import { isOverdue } from '@/utils/date';

export const invoiceTotals = (invoice: Invoice) => calculateInvoiceTotals(invoice.items, invoice.discountType, invoice.discountValue, invoice.paid, invoice.manualNet);
export const purchaseTotals = (purchase: Purchase) => calculateInvoiceTotals(purchase.items, purchase.discountType, purchase.discountValue, purchase.paid);
export const activeInvoices = (state: AppState) => state.invoices.filter(invoice => !['draft', 'quote', 'cancelled'].includes(invoice.status));
export const customerName = (state: AppState, id: string) => state.customers.find(customer => customer.id === id)?.name ?? 'عميل محذوف';
export const supplierName = (state: AppState, id: string) => state.suppliers.find(supplier => supplier.id === id)?.name ?? 'مورد محذوف';
export const itemName = (state: AppState, id: string) => state.items.find(item => item.id === id)?.name ?? 'صنف محذوف';

export function customerBalance(state: AppState, customerId: string): number {
  const customer = state.customers.find(entry => entry.id === customerId);
  if (!customer) return 0;
  const invoiced = activeInvoices(state).filter(invoice => invoice.customerId === customerId).reduce((sum, invoice) => sum + invoiceTotals(invoice).net, 0);
  const invoicePayments = activeInvoices(state).filter(invoice => invoice.customerId === customerId).reduce((sum, invoice) => sum + invoice.paid, 0);
  const returns = state.salesReturns.filter(entry => entry.customerId === customerId).reduce((sum, entry) => sum + entry.amount, 0);
  const refunds = state.salesReturns.filter(entry => entry.customerId === customerId).reduce((sum, entry) => sum + entry.refund, 0);
  const directReceipts = state.cash.filter(entry => entry.partyType === 'customer' && entry.partyId === customerId && entry.direction === 'in' && entry.referenceType !== 'invoice').reduce((sum, entry) => sum + entry.amount, 0);
  return roundMoney(customer.openingBalance + invoiced - invoicePayments - returns + refunds - directReceipts);
}

export function supplierBalance(state: AppState, supplierId: string): number {
  const supplier = state.suppliers.find(entry => entry.id === supplierId);
  if (!supplier) return 0;
  const purchased = state.purchases.filter(purchase => purchase.supplierId === supplierId).reduce((sum, purchase) => sum + purchaseTotals(purchase).net, 0);
  const paid = state.purchases.filter(purchase => purchase.supplierId === supplierId).reduce((sum, purchase) => sum + purchase.paid, 0);
  const directPayments = state.cash.filter(entry => entry.partyType === 'supplier' && entry.partyId === supplierId && entry.direction === 'out' && entry.referenceType !== 'purchase').reduce((sum, entry) => sum + entry.amount, 0);
  return roundMoney(supplier.openingBalance + purchased - paid - directPayments);
}

export function cashBalance(state: AppState): number {
  return roundMoney(state.cash.reduce((sum, entry) => sum + (entry.direction === 'in' ? entry.amount : -entry.amount), 0));
}

export function inventoryValue(state: AppState, actual = false): number {
  return roundMoney(state.items.reduce((sum, item) => sum + (actual ? item.stock : item.stock) * item.averageCost, 0));
}

export function availableStock(item: Item): number { return roundMoney(item.stock - item.reserved); }
export function lowStockItems(state: AppState): Item[] { return state.items.filter(item => item.active && availableStock(item) <= item.reorderLevel); }
export function overdueWorkOrders(state: AppState): WorkOrder[] { return state.workOrders.filter(order => !['ready', 'delivered'].includes(order.stage) && isOverdue(order.dueDate)); }
export function readyWorkOrders(state: AppState): WorkOrder[] { return state.workOrders.filter(order => order.stage === 'ready'); }

export function salesInRange(state: AppState, from?: string, to?: string): Invoice[] {
  return activeInvoices(state).filter(invoice => (!from || invoice.date.slice(0, 10) >= from) && (!to || invoice.date.slice(0, 10) <= to));
}
export function purchasesInRange(state: AppState, from?: string, to?: string): Purchase[] {
  return state.purchases.filter(purchase => (!from || purchase.date.slice(0, 10) >= from) && (!to || purchase.date.slice(0, 10) <= to));
}
export function cashInRange(state: AppState, from?: string, to?: string): CashTransaction[] {
  return state.cash.filter(entry => (!from || entry.date.slice(0, 10) >= from) && (!to || entry.date.slice(0, 10) <= to));
}
export function customerById(state: AppState, id: string): Customer | undefined { return state.customers.find(customer => customer.id === id); }
export function supplierById(state: AppState, id: string): Supplier | undefined { return state.suppliers.find(supplier => supplier.id === id); }
