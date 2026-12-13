import { useState } from 'react';
import { Check, Cloud, ExternalLink, FilePlus2, MessageCircle, RefreshCw, Save, Send, ShoppingBag, X } from 'lucide-react';
import { useAppStore } from '@/store/AppStore';
import type { PageProps } from '@/types/ui';
import type { CustomerOrder, Invoice } from '@/types/domain';
import { formatDate, nowIso, todayInput, dateInput } from '@/utils/date';
import { formatMoney } from '@/utils/money';
import { createId } from '@/utils/id';
import { whatsappUrl } from '@/utils/export';
import { getDesktopKey } from '@/services/secureKeys';
import { DataTable, FormField, Modal, PageHeader, StatusBadge, type Column } from '@/components/ui';
import { KpiCard } from '@/components/dashboard-widgets';

export function OrdersPage({ openOrder }: PageProps) {
  const { state, dispatch } = useAppStore();
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const sync = async () => {
    if (!state.settings.workerUrl) { setSyncMessage('لم يتم إعداد رابط Cloudflare Worker بعد. يمكنك إدارته من إعدادات الاتصال.'); return; }
    setSyncing(true); setSyncMessage('');
    try {
      const response = await fetch(`${state.settings.workerUrl.replace(/\/$/, '')}/api/orders`, { headers: { Accept: 'application/json', ...(getDesktopKey() ? { 'X-Desktop-Key': getDesktopKey() } : {}) } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload: unknown = await response.json();
      if (!Array.isArray(payload)) throw new Error('صيغة الاستجابة غير صالحة');
      let imported = 0;
      payload.forEach(raw => {
        if (!raw || typeof raw !== 'object') return;
        const value = raw as Record<string, unknown>;
        const externalId = String(value.id ?? value.externalId ?? '');
        if (!externalId || state.orders.some(order => order.externalId === externalId)) return;
        const order: CustomerOrder = { id: createId('ord'), externalId, number: String(value.number ?? `WEB-${externalId}`), customerName: String(value.customerName ?? 'عميل بوابة'), phone: String(value.phone ?? ''), address: String(value.address ?? ''), products: String(value.products ?? ''), quantity: Number(value.quantity ?? 1), pricingStatus: 'pending', designStatus: 'missing', stage: 'pricing', total: 0, setupFee: 0, trackingToken: String(value.trackingToken ?? createId('track')), notes: String(value.notes ?? ''), archived: false, createdAt: String(value.createdAt ?? nowIso()), updatedAt: nowIso() };
        dispatch({ type: 'order/save', order }); imported += 1;
      });
      setSyncMessage(`تمت المزامنة بنجاح — ${imported} طلبات جديدة، وتم تجاهل المكرر.`);
    } catch (error) { setSyncMessage(`تعذر الاتصال بالخدمة: ${error instanceof Error ? error.message : 'خطأ غير معروف'}`); }
    finally { setSyncing(false); }
  };
  const columns: Column<CustomerOrder>[] = [
    { id: 'number', label: 'الطلب', essential: true, value: row => row.number, render: row => <button className="table-primary" onClick={() => openOrder(row.id)}>{row.number}<span className="table-secondary">{formatDate(row.createdAt, true)}</span></button> },
    { id: 'customer', label: 'العميل', value: row => row.customerName, render: row => <strong>{row.customerName}</strong> },
    { id: 'phone', label: 'الهاتف', value: row => row.phone, render: row => row.phone },
    { id: 'products', label: 'المنتجات', value: row => row.products, render: row => <span>{row.products}</span> },
    { id: 'pricing', label: 'التسعير', value: row => row.pricingStatus, render: row => <StatusBadge status={row.pricingStatus} /> },
    { id: 'design', label: 'التصميم', value: row => row.designStatus, render: row => <StatusBadge status={row.designStatus} /> },
    { id: 'stage', label: 'المرحلة', value: row => row.stage, render: row => <StatusBadge status={row.stage} /> },
    { id: 'total', label: 'الإجمالي', value: row => row.total + row.setupFee, render: row => <strong className="numeric">{row.total + row.setupFee ? formatMoney(row.total + row.setupFee, state.settings.currency) : 'بانتظار التسعير'}</strong> },
  ];
  return <div><PageHeader eyebrow={<><ShoppingBag size={14} /> البوابة الإلكترونية</>} title="مركز طلبات العملاء" description="الطلبات الواردة من البوابة، من التسعير والموافقة حتى التحويل لمسودة فاتورة" actions={<><button className="secondary-btn" onClick={sync} disabled={syncing}><RefreshCw size={15} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'جارٍ المزامنة' : 'مزامنة الآن'}</button><button className="primary-btn" onClick={() => openOrder()}><PlusIcon /> طلب يدوي</button></>} />{syncMessage && <div className="demo-banner"><Cloud size={16} />{syncMessage}<button onClick={() => setSyncMessage('')}><X size={14} /></button></div>}<div className="kpi-grid"><KpiCard label="طلبات تحتاج تسعيرًا" value={String(state.orders.filter(order => order.pricingStatus === 'pending' && !order.archived).length)} icon={<FilePlus2 size={17} />} tone="gold" foot="إجراء مطلوب من الموظف" /><KpiCard label="بانتظار موافقة العميل" value={String(state.orders.filter(order => order.pricingStatus === 'sent').length)} icon={<Send size={17} />} tone="blue" foot="تم إرسال السعر" /><KpiCard label="جاهزة للتحويل" value={String(state.orders.filter(order => order.pricingStatus === 'accepted' && !order.invoiceId).length)} icon={<Check size={17} />} tone="teal" foot="مقبولة ولم تتحول" /><KpiCard label="إجمالي الطلبات" value={String(state.orders.filter(order => !order.archived).length)} icon={<ShoppingBag size={17} />} tone="purple" foot="محفوظة محليًا وفي السحابة" /></div><div className="card card-pad"><DataTable data={state.orders.filter(order => !order.archived)} columns={columns} rowId={row => row.id} onRowClick={row => openOrder(row.id)} exportName="customer-orders" /></div></div>;
}
function PlusIcon() { return <FilePlus2 size={16} />; }

export function OrderModal({ orderId, onClose, openInvoice }: { orderId?: string; onClose: () => void; openInvoice: PageProps['openInvoice'] }) {
  const { state, dispatch } = useAppStore();
  const existing = state.orders.find(order => order.id === orderId);
  const [draft, setDraft] = useState<CustomerOrder>(() => existing ? { ...existing } : { id: createId('ord'), externalId: `MAN-${Date.now()}`, number: `WEB-${Date.now().toString().slice(-5)}`, customerName: '', phone: '', address: '', products: '', quantity: 1, pricingStatus: 'pending', designStatus: 'missing', stage: 'received', total: 0, setupFee: 0, trackingToken: createId('track'), notes: '', archived: false, createdAt: nowIso(), updatedAt: nowIso() });
  const [customerId, setCustomerId] = useState(state.customers[0]?.id ?? '');
  const [itemId, setItemId] = useState(state.items[0]?.id ?? '');
  const update = <K extends keyof CustomerOrder,>(key: K, value: CustomerOrder[K]) => setDraft(current => ({ ...current, [key]: value }));
  const save = () => { if (!draft.customerName.trim() || !draft.products.trim()) return; dispatch({ type: 'order/save', order: draft }); onClose(); };
  const convert = () => {
    if (!existing || existing.pricingStatus !== 'accepted') return;
    const item = state.items.find(entry => entry.id === itemId);
    const invoice: Invoice = { id: createId('inv'), number: '', customerId, date: todayInput(), dueDate: dateInput(3), status: 'draft', items: [{ id: createId('line'), itemId: item?.id, name: existing.products, description: existing.notes, quantity: existing.quantity, unit: item?.unit ?? 'طلب', unitPrice: existing.total / Math.max(existing.quantity, 1), discountType: 'fixed', discountValue: 0, costAtSale: item?.averageCost ?? 0 }, ...(existing.setupFee > 0 ? [{ id: createId('line'), name: 'رسوم تجهيز وتصميم', description: 'رسوم طلب البوابة', quantity: 1, unit: 'خدمة', unitPrice: existing.setupFee, discountType: 'fixed' as const, discountValue: 0, costAtSale: 0 }] : [])], discountType: 'fixed', discountValue: 0, paid: 0, notes: `طلب بوابة ${existing.number} · رابط التتبع ${existing.trackingToken}`, attachments: [], inventoryPosted: false, paymentPosted: false, sourceOrderId: existing.id, createdAt: nowIso(), updatedAt: nowIso() };
    dispatch({ type: 'invoice/save', invoice, post: false });
    dispatch({ type: 'order/save', order: { ...existing, invoiceId: invoice.id, stage: 'production' } });
    onClose(); openInvoice(invoice.id);
  };
  const whatsapp = () => { if (draft.phone) window.open(whatsappUrl(draft.phone, `مرحبًا ${draft.customerName}، بخصوص طلبك ${draft.number} في ${state.settings.businessName}.`), '_blank', 'noopener'); };
  return <Modal title={existing ? `طلب العميل ${existing.number}` : 'تسجيل طلب عميل'} subtitle="التسعير والموافقة والتصميم والتحويل لمسودة فاتورة" onClose={onClose} size="wide" footer={<><button className="secondary-btn" onClick={onClose}>إلغاء</button>{existing && <button className="primary-btn" disabled={existing.pricingStatus !== 'accepted' || Boolean(existing.invoiceId)} onClick={convert}><FilePlus2 size={15} /> {existing.invoiceId ? 'تم التحويل' : 'تحويل لمسودة فاتورة'}</button>}<button className="primary-btn" disabled={!draft.customerName.trim() || !draft.products.trim()} onClick={save}><Save size={15} /> حفظ الطلب</button></>}><div className="form-grid three"><FormField label="اسم العميل *"><input value={draft.customerName} onChange={event => update('customerName', event.target.value)} /></FormField><FormField label="الهاتف"><input value={draft.phone} onChange={event => update('phone', event.target.value)} /></FormField><FormField label="الكمية"><input type="number" min="1" value={draft.quantity} onChange={event => update('quantity', Number(event.target.value))} /></FormField><FormField label="المنتجات والمواصفات *" full><textarea value={draft.products} onChange={event => update('products', event.target.value)} placeholder="مثال: كروت شخصية كوشيه × 1000" /></FormField><FormField label="عنوان التوصيل" full><input value={draft.address} onChange={event => update('address', event.target.value)} /></FormField></div><div className="divider" /><div className="form-grid three"><FormField label="حالة التسعير"><select value={draft.pricingStatus} onChange={event => update('pricingStatus', event.target.value as CustomerOrder['pricingStatus'])}><option value="pending">في انتظار التسعير</option><option value="sent">تم إرسال السعر</option><option value="accepted">تم قبول السعر</option><option value="rejected">تم رفض السعر</option></select></FormField><FormField label="حالة التصميم"><select value={draft.designStatus} onChange={event => update('designStatus', event.target.value as CustomerOrder['designStatus'])}><option value="missing">التصميم لم يصل</option><option value="received">التصميم وصل</option><option value="review">تحت المراجعة</option><option value="approved">التصميم معتمد</option></select></FormField><FormField label="مرحلة التنفيذ"><select value={draft.stage} onChange={event => update('stage', event.target.value as CustomerOrder['stage'])}>{[['received', 'تم استلام الطلب'], ['pricing', 'في انتظار التسعير'], ['approval', 'في انتظار الموافقة'], ['design', 'استلام التصميم'], ['production', 'قيد التنفيذ'], ['ready', 'جاهز'], ['delivered', 'تم التسليم']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></FormField><FormField label="سعر المنتجات"><input type="number" min="0" value={draft.total} onChange={event => update('total', Number(event.target.value))} /></FormField><FormField label="رسوم التجهيز"><input type="number" min="0" value={draft.setupFee} onChange={event => update('setupFee', Number(event.target.value))} /></FormField><FormField label="الإجمالي"><input readOnly value={formatMoney(draft.total + draft.setupFee, state.settings.currency)} /></FormField></div><div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}><button className="secondary-btn small-btn" onClick={() => { update('pricingStatus', 'sent'); update('stage', 'approval'); }}><Send size={13} /> إرسال السعر للموافقة</button><button className="secondary-btn small-btn" onClick={() => { update('pricingStatus', 'accepted'); update('stage', 'design'); }}><Check size={13} /> تسجيل قبول العميل</button><button className="secondary-btn small-btn" onClick={() => { update('designStatus', 'received'); update('stage', 'design'); }}>تسجيل استلام التصميم</button><button className="secondary-btn small-btn" onClick={whatsapp} disabled={!draft.phone}><MessageCircle size={13} /> فتح واتساب</button>{existing && <a className="secondary-btn small-btn" href={`/track/${existing.trackingToken}`} target="_blank" rel="noreferrer"><ExternalLink size={13} /> رابط التتبع</a>}</div><p className="form-hint" style={{ marginTop: 10 }}>فتح واتساب يجهز المحادثة فقط؛ لا يعني أن التصميم أو أي ملف تم إرساله تلقائيًا.</p>{existing && <><div className="divider" /><div className="form-section-title">إعداد التحويل للفاتورة</div><div className="form-grid" style={{ marginTop: 13 }}><FormField label="العميل في الحسابات"><select value={customerId} onChange={event => setCustomerId(event.target.value)}>{state.customers.map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></FormField><FormField label="الصنف المخزني المرتبط"><select value={itemId} onChange={event => setItemId(event.target.value)}>{state.items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></FormField></div><p className="form-hint" style={{ marginTop: 10 }}>التحويل ينشئ مسودة فقط؛ لا يخصم المخزون ولا يسجل تحصيلًا قبل اعتماد الفاتورة والدفع.</p></>}</Modal>;
}
