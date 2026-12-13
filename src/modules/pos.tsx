import { useMemo, useState } from 'react';
import { Banknote, Check, Minus, Plus, Search, ShoppingCart, Star, Trash2 } from 'lucide-react';
import { useAppStore } from '@/store/AppStore';
import type { PageProps } from '@/types/ui';
import type { Invoice, InvoiceItem } from '@/types/domain';
import { calculateInvoiceTotals, formatMoney } from '@/utils/money';
import { createId } from '@/utils/id';
import { dateInput, nowIso, todayInput } from '@/utils/date';
import { FormField, PageHeader } from '@/components/ui';

export function PosPage({ openInvoice }: PageProps) {
  const { state, dispatch } = useAppStore();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [cart, setCart] = useState<InvoiceItem[]>([]);
  const [customerId, setCustomerId] = useState(state.customers.find(customer => customer.id === 'cus_5')?.id ?? state.customers[0]?.id ?? '');
  const [paid, setPaid] = useState(0);
  const [discount, setDiscount] = useState(0);
  const categories = [...new Set([...state.items.map(item => item.category), ...state.services.map(service => service.category)])];
  const products = useMemo(() => [...state.items.filter(item => item.active).map(item => ({ id: item.id, kind: 'item' as const, name: item.name, price: item.salePrice, unit: item.unit, cost: item.averageCost, category: item.category, favorite: item.favorite, stock: item.stock })), ...state.services.filter(service => service.active).map(service => ({ id: service.id, kind: 'service' as const, name: service.name, price: service.salePrice, unit: service.unit, cost: service.costPrice, category: service.category, favorite: service.favorite, stock: undefined }))].filter(product => (category === 'all' || product.category === category) && product.name.includes(query)), [state.items, state.services, category, query]);
  const totals = calculateInvoiceTotals(cart, 'fixed', discount, paid);
  const add = (product: typeof products[number]) => {
    setCart(current => {
      const existing = current.find(line => (product.kind === 'item' ? line.itemId === product.id : line.serviceId === product.id) && line.unitPrice === product.price);
      if (existing) return current.map(line => line.id === existing.id ? { ...line, quantity: line.quantity + 1 } : line);
      return [...current, { id: createId('line'), itemId: product.kind === 'item' ? product.id : undefined, serviceId: product.kind === 'service' ? product.id : undefined, name: product.name, description: '', quantity: 1, unit: product.unit, unitPrice: product.price, discountType: 'fixed', discountValue: 0, costAtSale: product.cost }];
    });
  };
  const changeQty = (id: string, amount: number) => setCart(current => current.map(line => line.id === id ? { ...line, quantity: Math.max(1, line.quantity + amount) } : line));
  const checkout = (asDraft = false) => {
    if (!cart.length || !customerId) return;
    const invoice: Invoice = { id: createId('inv'), number: '', customerId, date: todayInput(), dueDate: dateInput(1), status: asDraft ? 'draft' : 'processing', items: cart, discountType: 'fixed', discountValue: discount, paid: asDraft ? 0 : paid, notes: 'بيع من شاشة الكاشير', attachments: [], inventoryPosted: false, paymentPosted: false, createdAt: nowIso(), updatedAt: nowIso() };
    dispatch({ type: 'invoice/save', invoice, post: !asDraft });
    setCart([]); setPaid(0); setDiscount(0);
    if (!asDraft) openInvoice(invoice.id);
  };
  return <div><PageHeader eyebrow={<><ShoppingCart size={14} /> نقطة البيع</>} title="الكاشير" description="بيع سريع بنفس نموذج الفاتورة والحسابات الموحد" actions={<span className="badge badge-success">وردية مفتوحة · كاشير 01</span>} />
    <div className="pos-layout"><section className="pos-products"><div className="card card-pad" style={{ marginBottom: 15 }}><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><div className="search-box" style={{ flex: 1, minWidth: 200 }}><Search size={16} /><input autoFocus placeholder="ابحث باسم الصنف أو الخدمة أو الباركود…" value={query} onChange={event => setQuery(event.target.value)} /></div><select className="filter-select" value={category} onChange={event => setCategory(event.target.value)}><option value="all">كل التصنيفات</option>{categories.map(entry => <option key={entry}>{entry}</option>)}</select></div></div><div className="pos-products-grid">{products.map(product => <button className="pos-product" key={`${product.kind}-${product.id}`} onClick={() => add(product)} disabled={product.stock !== undefined && product.stock <= 0}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 5 }}><small>{product.category}</small>{product.favorite && <Star size={13} fill="#e4b45f" color="#e4b45f" />}</div><strong>{product.name}</strong><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span>{formatMoney(product.price, state.settings.currency)}</span><small>{product.stock === undefined ? `لكل ${product.unit}` : `متاح ${product.stock}`}</small></div></button>)}</div></section>
      <aside className="pos-cart"><div className="card card-pad"><div className="card-title"><h3><ShoppingCart size={16} style={{ verticalAlign: 'middle', marginLeft: 6 }} />سلة البيع</h3><span className="badge badge-info">{cart.length} بند</span></div><FormField label="العميل"><select value={customerId} onChange={event => setCustomerId(event.target.value)}>{state.customers.filter(customer => customer.active).map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></FormField><div className="pos-cart-items" style={{ marginTop: 10 }}>{cart.length === 0 ? <div className="empty-state" style={{ padding: '28px 10px' }}><ShoppingCart size={28} /><strong>السلة فارغة</strong><p>اختر صنفًا أو خدمة للبدء</p></div> : cart.map(line => <div className="pos-cart-item" key={line.id}><div className="pos-cart-item-main"><strong>{line.name}</strong><span>{formatMoney(line.unitPrice, state.settings.currency)} / {line.unit}</span></div><div className="qty-control"><button onClick={() => changeQty(line.id, -1)}><Minus size={12} /></button><span>{line.quantity}</span><button onClick={() => changeQty(line.id, 1)}><Plus size={12} /></button></div><button className="icon-btn" onClick={() => setCart(current => current.filter(entry => entry.id !== line.id))}><Trash2 size={13} /></button></div>)}</div><div className="divider" /><div className="form-grid" style={{ gap: 9 }}><FormField label="خصم"><input type="number" min="0" value={discount} onChange={event => setDiscount(Number(event.target.value))} /></FormField><FormField label="المدفوع"><input type="number" min="0" max={totals.net} value={paid} onChange={event => setPaid(Number(event.target.value))} /></FormField></div><div className="summary-row total" style={{ marginTop: 13 }}><span>الإجمالي</span><strong>{formatMoney(totals.net, state.settings.currency)}</strong></div><div className="summary-row"><span>المتبقي</span><strong className="text-danger">{formatMoney(totals.remaining, state.settings.currency)}</strong></div><button className="primary-btn" style={{ width: '100%', marginTop: 14, minHeight: 44 }} disabled={!cart.length} onClick={() => checkout(false)}><Banknote size={17} /> تحصيل وطباعة <Check size={15} /></button><button className="secondary-btn" style={{ width: '100%', marginTop: 8 }} disabled={!cart.length} onClick={() => checkout(true)}>حفظ كمسودة</button><button className="ghost-btn" style={{ width: '100%', marginTop: 5 }} onClick={() => { setPaid(totals.net); }}>دفع كامل</button></div></aside>
    </div>
  </div>;
}
