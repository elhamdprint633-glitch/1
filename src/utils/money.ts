import type { DiscountType, InvoiceItem, InvoiceTotals } from '@/types/domain';

/** All monetary calculations are rounded to piasters at every boundary. */
export const roundMoney = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;
export const toPiasters = (value: number): number => Math.round((value + Number.EPSILON) * 100);
export const fromPiasters = (value: number): number => value / 100;

export function discountAmount(amount: number, type: DiscountType, value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const result = type === 'percent' ? amount * Math.min(value, 100) / 100 : Math.min(value, amount);
  return roundMoney(result);
}

export function lineTotal(line: Pick<InvoiceItem, 'quantity' | 'unitPrice' | 'discountType' | 'discountValue'>): number {
  const gross = roundMoney(Math.max(0, line.quantity) * Math.max(0, line.unitPrice));
  return roundMoney(Math.max(0, gross - discountAmount(gross, line.discountType, line.discountValue)));
}

export function calculateInvoiceTotals(
  items: InvoiceItem[],
  discountType: DiscountType,
  discountValue: number,
  paid = 0,
  manualNet?: number,
): InvoiceTotals {
  const subtotal = roundMoney(items.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0));
  const afterLines = roundMoney(items.reduce((sum, line) => sum + lineTotal(line), 0));
  const itemsDiscount = roundMoney(Math.max(0, subtotal - afterLines));
  const invoiceDiscount = discountAmount(afterLines, discountType, discountValue);
  const calculatedNet = roundMoney(Math.max(0, afterLines - invoiceDiscount));
  const hasManualNet = manualNet !== undefined && Number.isFinite(manualNet);
  const net = hasManualNet ? roundMoney(Math.max(0, manualNet)) : calculatedNet;
  const safePaid = roundMoney(Math.min(Math.max(0, paid), net));
  const cost = roundMoney(items.reduce((sum, line) => sum + line.quantity * line.costAtSale, 0));
  return {
    subtotal,
    itemsDiscount,
    invoiceDiscount,
    net,
    paid: safePaid,
    remaining: roundMoney(Math.max(0, net - safePaid)),
    adjustment: roundMoney(net - calculatedNet),
    cost,
    profit: roundMoney(net - cost),
  };
}

export function formatMoney(value: number, currency = 'ج.م', decimals = 2, privacy = false): string {
  if (privacy) return '••••••';
  return `${new Intl.NumberFormat('ar-EG', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(roundMoney(value))} ${currency}`;
}

export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat('ar-EG', { maximumFractionDigits: decimals }).format(value);
}

/** Safe arithmetic parser for numeric fields. No eval or Function constructor. */
export function evaluateExpression(input: string): number | null {
  const normalized = input.trim().replace(/[×x]/gi, '*').replace(/÷/g, '/').replace(/،/g, '.');
  if (!normalized || !/^[\d+\-*/().\s]+$/.test(normalized)) return null;
  let index = 0;
  const peek = () => normalized[index];
  const consume = () => normalized[index++];
  function parseExpression(): number {
    let value = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }
  function parseTerm(): number {
    let value = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      if (op === '/' && right === 0) throw new Error('division-by-zero');
      value = op === '*' ? value * right : value / right;
    }
    return value;
  }
  function parseFactor(): number {
    while (peek() === ' ') consume();
    if (peek() === '+') { consume(); return parseFactor(); }
    if (peek() === '-') { consume(); return -parseFactor(); }
    if (peek() === '(') {
      consume();
      const value = parseExpression();
      if (peek() !== ')') throw new Error('parentheses');
      consume();
      return value;
    }
    const start = index;
    while (index < normalized.length && /[\d.]/.test(normalized[index])) consume();
    if (start === index) throw new Error('number');
    const value = Number(normalized.slice(start, index));
    if (!Number.isFinite(value)) throw new Error('number');
    return value;
  }
  try {
    const value = parseExpression();
    while (peek() === ' ') consume();
    return index === normalized.length && Number.isFinite(value) ? roundMoney(value) : null;
  } catch {
    return null;
  }
}
