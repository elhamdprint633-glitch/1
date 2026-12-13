import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { ArrowRight, Check, FileDown, FilePlus2, Image as ImageIcon, Paperclip, Plus, Printer, Save, Trash2, WalletCards } from 'lucide-react';
import { useAppStore } from '@/store/AppStore';
import type { Invoice, InvoiceItem, SalesReturn } from '@/types/domain';
import { createId, nextNumber } from '@/utils/id';
import { dateInput, formatDate, nowIso, todayInput } from '@/utils/date';
import { calculateInvoiceTotals, formatMoney, lineTotal, roundMoney } from '@/utils/money';
import { amountInWords } from '@/utils/arabic';
import { exportElementImage, exportElementPdf, printElement } from '@/utils/export';
import { invoiceTotals } from '@/services/selectors';
import { FormField, Modal, StatusBadge } from '@/components/ui';

function blankLine(): InvoiceItem { return { id: createId('line'), name: '', description: '', quantity: 1, unit: 'قطعة', unitPrice: 0, discountType: 'fixed', discountValue: 0, costAtSale: 0 }; }
function blankInvoice(customerId: string): Invoice { return { id: createId('inv'), number: '', customerId, date: todayInput(), dueDate: dateInput(2), status: 'draft', items: [blankLine()], discountType: 'fixed', discountValue: 0, paid: 0, notes: '', attachments: [], inventoryPosted: false, paymentPosted: false, createdAt: nowIso(), updatedAt: nowIso() }; }

export function InvoiceModal({ invoiceId, onClose }: { invoiceId?: string; onClose: () => void }) {
  const { state } = useAppStore();
  const invoice = state.invoices.find(entry => entry.id === invoiceId);
  const [editing, setEditing] = useState(!invoiceId);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  if (editing || !invoice) return <InvoiceEditor invoice={invoice} onClose={onClose} onSaved={() => invoiceId ? setEditing(false) : onClose()} />;
  const totals = invoiceTotals(invoice);
  const customer = state.customers.find(entry => entry.id === invoice.customerId);
  const workOrder = state.workOrders.find(order => order.invoiceId === invoice.id);
  return <>
    <Modal title={`فاتورة ${invoice.number}`} subtitle={`${customer?.name ?? 'عميل'} · ${formatDate(invoice.date)}`} onClose={onClose} size="wide" footer={<><button className="secondary-btn" onClick={() => setReturnOpen(true)}><ArrowRight size={15} /> مرتجع</button><button className="secondary-btn" onClick={() => printElement('invoice-print', invoice.number)}><Printer size={15} /> طباعة</button><button className="secondary-btn" onClick={() => void exportElementPdf('invoice-print', invoice.number)}><FileDown size={15} /> PDF</button><button className="secondary-btn" onClick={() => void exportElementImage('invoice-print', invoice.number)}><ImageIcon size={15} /> PNG</button>{!invoice.inventoryPosted && <button className="secondary-btn" onClick={() => setEditing(true)}><FilePlus2 size={15} /> تعديل المسودة</button>}<button className="primary-btn" onClick={() => setPaymentOpen(true)} disabled={totals.remaining <= 0}><WalletCards size={15} /> تحصيل</button></>}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15, gap: 10, flexWrap: 'wrap' }}><StatusBadge status={invoice.status} />{workOrder && <span className="subtle" style={{ fontSize: 11 }}>أمر الشغل: <strong className="text-accent">{workOrder.number}</strong></span>}<span className="muted" style={{ fontSize: 11 }}>آخر تعديل: {formatDate(invoice.updatedAt, true)}</span></div>
      <InvoicePaper invoice={invoice} customerName={customer?.name ?? 'عميل'} />
      {invoice.attachments.length > 0 && <div className="card-pad" style={{ padding: '15px 0 0' }}><strong style={{ fontSize: 12 }}>المرفقات ({invoice.attachments.length})</strong><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 9 }}>{invoice.attachments.map(file => <a key={file.id} href={file.dataUrl} download={file.name} className="quick-link"><Paperclip size={13} />{file.name}</a>)}</div></div>}
    </Modal>
    {paymentOpen && <PaymentModal invoice={invoice} onClose={() => setPaymentOpen(false)} />}
    {returnOpen && <ReturnModal invoice={invoice} onClose={() => setReturnOpen(false)} />}
  </>;
}

function InvoicePaper({ invoice, customerName: name }: { invoice: Invoice; customerName: string }) {
  const { state } = useAppStore();
  const totals = invoiceTotals(invoice);
  return <div className="invoice-paper" id="invoice-print"><div className="invoice-paper-header"><div><h2>{state.settings.businessName}</h2><p>{state.settings.description}</p><p>{state.settings.phone} · {state.settings.address}</p></div><div style={{ textAlign: 'left' }}><strong style={{ fontSize: 18 }}>فاتورة بيع</strong><p>{invoice.number}</p><p>{formatDate(invoice.date)}</p></div></div><div style={{ display: 'flex', justifyContent: 'space-between', gap: 15, flexWrap: 'wrap' }}><div><span className="muted">فاتورة إلى</span><strong style={{ display: 'block', marginTop: 5 }}>{name}</strong></div><div><span className="muted">موعد التسليم</span><strong style={{ display: 'block', marginTop: 5 }}>{formatDate(invoice.dueDate)}</strong></div><StatusBadge status={invoice.status} /></div><table><thead><tr><th>#</th><th>البيان</th><th>الكمية</th><th>الوحدة</th><th>سعر الوحدة</th><th>الإجمالي</th></tr></thead><tbody>{invoice.items.map((line, index) => <tr key={line.id}><td>{index + 1}</td><td>{line.name}</td><td>{line.quantity}</td><td>{line.unit}</td><td>{formatMoney(line.unitPrice, state.settings.currency)}</td><td>{formatMoney(lineTotal(line), state.settings.currency)}</td></tr>)}</tbody></table><div style={{ marginRight: 'auto', maxWidth: 285 }}><div className="summary-row"><span>الإجمالي قبل الخصم</span><strong>{formatMoney(totals.subtotal, state.settings.currency)}</strong></div><div className="summary-row"><span>الخصم</span><strong>{formatMoney(totals.itemsDiscount + totals.invoiceDiscount, state.settings.currency)}</strong></div><div className="summary-row total"><span>الصافي</span><strong>{formatMoney(totals.net, state.settings.currency)}</strong></div><div className="summary-row"><span>المدفوع</span><strong>{formatMoney(totals.paid, state.settings.currency)}</strong></div><div className="summary-row remaining"><span>المتبقي</span><strong>{formatMoney(totals.remaining, state.settings.currency)}</strong></div></div><p style={{ marginTop: 18, color: '#42675d' }}>{amountInWords(totals.net)}</p><div className="invoice-paper-footer">{state.settings.invoiceFooter}<br />{invoice.notes && <>ملاحظات: {invoice.notes}</>}</div></div>;
}

function InvoiceEditor({ invoice, onClose, onSaved }: { invoice?: Invoice; onClose: () => void; onSaved: () => void }) {
  const { state, dispatch } = useAppStore();
  const [draft, setDraft] = useState<Invoice>(() => invoice ? { ...invoice, items: invoice.items.map(line => ({ ...line })) } : blankInvoice(state.customers[0]?.id ?? ''));
  const [post, setPost] = useState(!invoice || invoice.status !== 'draft');
  const [manualNetEnabled, setManualNetEnabled] = useState(invoice?.manualNet !== undefined);
  const totals = useMemo(() => calculateInvoiceTotals(draft.items, draft.discountType, draft.discountValue, draft.paid, manualNetEnabled ? draft.manualNet : undefined), [draft, manualNetEnabled]);
  const update = <K extends keyof Invoice,>(key: K, value: Invoice[K]) => setDraft(current => ({ ...current, [key]: value }));
  const updateLine = <K extends keyof InvoiceItem,>(id: string, key: K, value: InvoiceItem[K]) => setDraft(current => ({ ...current, items: current.items.map(line => line.id === id ? { ...line, [key]: value } : line) }));
  const chooseProduct = (id: string, selection: string) => {
    const [kind, productId] = selection.split(':');
    if (kind === 'item') {
      const product = state.items.find(entry => entry.id === productId);
      if (product) setDraft(current => ({ ...current, items: current.items.map(line => line.id === id ? { ...line, itemId: product.id, serviceId: undefined, name: product.name, unit: product.unit, unitPrice: product.salePrice, costAtSale: product.averageCost } : line) }));
    } else if (kind === 'service') {
      const product = state.services.find(entry => entry.id === productId);
      if (product) setDraft(current => ({ ...current, items: current.items.map(line => line.id === id ? { ...line, serviceId: product.id, itemId: undefined, name: product.name, unit: product.unit, unitPrice: product.salePrice, costAtSale: product.costPrice } : line) }));
    }
  };
  const addFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, 5);
    files.forEach(file => {
      if (file.size > 2 * 1024 * 1024) return;
      const reader = new FileReader();
      reader.onload = () => setDraft(current => ({ ...current, attachments: [...current.attachments, { id: createId('att'), name: file.name, mimeType: file.type, size: file.size, dataUrl: String(reader.result), createdAt: nowIso() }] }));
      reader.readAsDataURL(file);
    });
    event.target.value = '';
  };
  const valid = draft.customerId && draft.items.length > 0 && draft.items.every(line => line.name.trim() && line.quantity > 0 && line.unitPrice >= 0);
  const save = () => { if (!valid) return; dispatch({ type: 'invoice/save', invoice: { ...draft, manualNet: manualNetEnabled ? totals.net : undefined }, post }); onSaved(); };
  useEffect(() => { const handler = () => save(); window.addEventListener('alhamd-save', handler); return () => window.removeEventListener('alhamd-save', handler); }, [draft, post, manualNetEnabled]);
  return <Modal title={invoice ? `تعديل ${invoice.number}` : 'فاتورة بيع جديدة'} subtitle="أدخل البنود وسيتم تحديث الحسابات والمخزون عند الاعتماد" onClose={onClose} size="wide" footer={<><span className="form-hint" style={{ marginLeft: 'auto', marginRight: 0 }}>{post ? 'الاعتماد ينشئ حركات المخزون والتحصيل مرة واحدة' : 'المسودة لا تؤثر في المخزون أو الخزينة'}</span><button className="secondary-btn" onClick={onClose}>إلغاء</button><button className="primary-btn" disabled={!valid} onClick={save}><Save size={15} /> {post ? 'حفظ واعتماد' : 'حفظ كمسودة'}</button></>}>
      <div className="form-grid three"><FormField label="العميل *"><select value={draft.customerId} onChange={event => update('customerId', event.target.value)}><option value="">اختر العميل</option>{state.customers.filter(customer => customer.active).map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></FormField><FormField label="تاريخ الفاتورة"><input type="date" value={draft.date.slice(0, 10)} onChange={event => update('date', event.target.value)} /></FormField><FormField label="موعد التسليم"><input type="date" value={draft.dueDate.slice(0, 10)} onChange={event => update('dueDate', event.target.value)} /></FormField></div>
      <div className="divider" />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}><strong style={{ fontSize: 13 }}>بنود الفاتورة</strong><button className="secondary-btn small-btn" onClick={() => update('items', [...draft.items, blankLine()])}><Plus size={14} /> إضافة بند</button></div>
      <div className="line-editor"><div className="line-editor-head"><span>الصنف أو الخدمة</span><span>الكمية</span><span>سعر الوحدة</span><span>الخصم</span><span>الإجمالي</span><span /></div>{draft.items.map(line => <div className="line-editor-row" key={line.id}><div><select value={line.itemId ? `item:${line.itemId}` : line.serviceId ? `service:${line.serviceId}` : ''} onChange={event => chooseProduct(line.id, event.target.value)}><option value="">بند مخصص…</option><optgroup label="الأصناف">{state.items.filter(item => item.active).map(item => <option key={item.id} value={`item:${item.id}`}>{item.name}</option>)}</optgroup><optgroup label="الخدمات">{state.services.filter(service => service.active).map(service => <option key={service.id} value={`service:${service.id}`}>{service.name}</option>)}</optgroup></select><input style={{ marginTop: 5 }} value={line.name} placeholder="وصف البند" onChange={event => updateLine(line.id, 'name', event.target.value)} /></div><input type="number" min="0.01" step="0.01" value={line.quantity} onChange={event => updateLine(line.id, 'quantity', Number(event.target.value))} /><input type="number" min="0" step="0.01" value={line.unitPrice} onChange={event => updateLine(line.id, 'unitPrice', Number(event.target.value))} /><div style={{ display: 'flex', gap: 3 }}><input type="number" min="0" value={line.discountValue} onChange={event => updateLine(line.id, 'discountValue', Number(event.target.value))} /><select style={{ width: 45, padding: 3 }} value={line.discountType} onChange={event => updateLine(line.id, 'discountType', event.target.value as InvoiceItem['discountType'])}><option value="fixed">ج</option><option value="percent">%</option></select></div><span className="line-total">{formatMoney(lineTotal(line), state.settings.currency)}</span><button className="icon-btn" disabled={draft.items.length === 1} onClick={() => update('items', draft.items.filter(entry => entry.id !== line.id))}><Trash2 size={14} /></button></div>)}</div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 18, marginTop: 19, flexWrap: 'wrap' }}><div style={{ flex: 1, minWidth: 250 }}><div className="form-grid"><FormField label="خصم الفاتورة"><div style={{ display: 'flex', gap: 5 }}><input type="number" min="0" value={draft.discountValue} onChange={event => update('discountValue', Number(event.target.value))} /><select style={{ width: 65 }} value={draft.discountType} onChange={event => update('discountType', event.target.value as Invoice['discountType'])}><option value="fixed">ج.م</option><option value="percent">%</option></select></div></FormField><FormField label="المدفوع الآن"><input type="number" min="0" max={totals.net} value={draft.paid} onChange={event => update('paid', Number(event.target.value))} /></FormField></div><FormField label="ملاحظات" full><textarea value={draft.notes} onChange={event => update('notes', event.target.value)} placeholder="مواصفات أو تعليمات خاصة بالطلب…" /></FormField><div style={{ display: 'flex', gap: 15, marginTop: 12, flexWrap: 'wrap' }}><label className="checkbox-line"><input type="checkbox" checked={post} onChange={event => setPost(event.target.checked)} /> اعتماد الفاتورة وتشغيلها</label><label className="checkbox-line"><input type="checkbox" checked={manualNetEnabled} onChange={event => setManualNetEnabled(event.target.checked)} /> تعديل الصافي يدويًا</label></div>{manualNetEnabled && <FormField label="الصافي اليدوي" hint="يحفظ فرق التسوية ولا يغير أسعار البنود التاريخية"><input type="number" min="0" value={draft.manualNet ?? totals.net} onChange={event => update('manualNet', Number(event.target.value))} /></FormField>}<div style={{ marginTop: 14 }}><label className="secondary-btn small-btn" style={{ cursor: 'pointer' }}><Paperclip size={14} /> إرفاق ملفات (حتى 2MB)<input type="file" multiple accept="image/*,.pdf" onChange={addFiles} hidden /></label><span className="form-hint" style={{ marginRight: 8 }}>{draft.attachments.length} مرفقات</span></div></div><div className="invoice-summary"><div className="summary-row"><span>الإجمالي</span><strong>{formatMoney(totals.subtotal, state.settings.currency)}</strong></div><div className="summary-row"><span>خصم البنود</span><strong>{formatMoney(totals.itemsDiscount, state.settings.currency)}</strong></div><div className="summary-row"><span>خصم الفاتورة</span><strong>{formatMoney(totals.invoiceDiscount, state.settings.currency)}</strong></div>{totals.adjustment !== 0 && <div className="summary-row"><span>تسوية يدوية</span><strong>{formatMoney(totals.adjustment, state.settings.currency)}</strong></div>}<div className="summary-row total"><span>الصافي</span><strong>{formatMoney(totals.net, state.settings.currency)}</strong></div><div className="summary-row"><span>المدفوع</span><strong>{formatMoney(totals.paid, state.settings.currency)}</strong></div><div className="summary-row remaining"><span>المتبقي</span><strong>{formatMoney(totals.remaining, state.settings.currency)}</strong></div></div></div>
    </Modal>;
}

function PaymentModal({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { state, dispatch } = useAppStore();
  const totals = invoiceTotals(invoice);
  const [amount, setAmount] = useState(totals.remaining);
  const [method, setMethod] = useState('نقدي');
  const save = () => { dispatch({ type: 'invoice/payment', id: invoice.id, amount, method, idempotencyKey: createId('payment') }); onClose(); };
  return <Modal title="تسجيل تحصيل" subtitle={`${invoice.number} · المتبقي ${formatMoney(totals.remaining, state.settings.currency)}`} onClose={onClose} footer={<><button className="secondary-btn" onClick={onClose}>إلغاء</button><button className="primary-btn" disabled={amount <= 0 || amount > totals.remaining} onClick={save}><Check size={15} /> تأكيد التحصيل</button></>}><div className="form-grid"><FormField label="المبلغ"><input autoFocus type="number" min="0.01" max={totals.remaining} value={amount} onChange={event => setAmount(Number(event.target.value))} /></FormField><FormField label="وسيلة الدفع"><select value={method} onChange={event => setMethod(event.target.value)}><option>نقدي</option><option>تحويل بنكي</option><option>محفظة إلكترونية</option><option>شيك</option></select></FormField></div><p className="form-hint" style={{ marginTop: 17 }}>سيتم إنشاء حركة خزينة مرتبطة بالفاتورة، ولا يمكن تنفيذ مفتاح العملية نفسه مرتين.</p></Modal>;
}

function ReturnModal({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const { state, dispatch } = useAppStore();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(true);
  const [refund, setRefund] = useState(0);
  const returnedLines = invoice.items.map(line => ({ ...line, quantity: Math.min(Math.max(0, quantities[line.id] ?? 0), line.quantity) })).filter(line => line.quantity > 0);
  const amount = roundMoney(returnedLines.reduce((sum, line) => sum + lineTotal(line), 0));
  const save = () => {
    if (!returnedLines.length || !reason.trim()) return;
    const number = nextNumber(state.counters, 'return', 'RET');
    const salesReturn: SalesReturn = { id: createId('ret'), number: number.number, invoiceId: invoice.id, customerId: invoice.customerId, date: nowIso(), items: returnedLines, amount, refund: Math.min(refund, amount), restock, reason, createdAt: nowIso() };
    dispatch({ type: 'return/create', salesReturn });
    onClose();
  };
  return <Modal title="مرتجع مبيعات" subtitle={`الفاتورة الأصلية ${invoice.number} — لن يتم حذفها`} onClose={onClose} size="medium" footer={<><button className="secondary-btn" onClick={onClose}>إلغاء</button><button className="primary-btn" disabled={!returnedLines.length || !reason.trim()} onClick={save}>تسجيل المرتجع</button></>}><div className="form-field"><label>حدد الكميات المرتجعة</label>{invoice.items.map(line => <div key={line.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: '1px solid var(--border)' }}><span style={{ flex: 1, fontSize: 12 }}>{line.name}<small className="table-secondary">الكمية الأصلية: {line.quantity}</small></span><input style={{ width: 100 }} type="number" min="0" max={line.quantity} value={quantities[line.id] ?? 0} onChange={event => setQuantities(current => ({ ...current, [line.id]: Number(event.target.value) }))} /></div>)}</div><div className="form-grid" style={{ marginTop: 16 }}><FormField label="قيمة المرتجع"><input value={formatMoney(amount, state.settings.currency)} readOnly /></FormField><FormField label="رد نقدي للعميل"><input type="number" min="0" max={amount} value={refund} onChange={event => setRefund(Number(event.target.value))} /></FormField><FormField label="سبب المرتجع" full><textarea value={reason} onChange={event => setReason(event.target.value)} placeholder="سبب الإرجاع وحالة الصنف…" /></FormField></div><label className="checkbox-line" style={{ marginTop: 13 }}><input type="checkbox" checked={restock} onChange={event => setRestock(event.target.checked)} /> إعادة الأصناف المستلمة فعليًا إلى المخزون</label><p className="form-hint" style={{ marginTop: 12 }}>إذا لم يتم رد المبلغ نقدًا يبقى رصيد دائن في حساب العميل. لا تتجاوز قيمة الرد قيمة المرتجع.</p></Modal>;
}
