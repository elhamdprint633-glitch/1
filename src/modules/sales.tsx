import { useMemo, useState } from 'react';
import { CalendarDays, FilePlus2, Filter, Plus, ReceiptText, WalletCards } from 'lucide-react';
import { useAppStore } from '@/store/AppStore';
import type { PageProps } from '@/types/ui';
import type { Invoice } from '@/types/domain';
import { activeInvoices, customerName, invoiceTotals } from '@/services/selectors';
import { formatDate } from '@/utils/date';
import { formatMoney } from '@/utils/money';
import { DataTable, PageHeader, StatusBadge, type Column } from '@/components/ui';
import { KpiCard } from '@/components/dashboard-widgets';

export function SalesPage({ openInvoice }: PageProps) {
  const { state } = useAppStore();
  const [status, setStatus] = useState('all');
  const [range, setRange] = useState('all');
  const invoices = useMemo(() => state.invoices.filter(invoice => {
    const statusMatch = status === 'all' || invoice.status === status;
    const date = invoice.date.slice(0, 10);
    const today = new Date().toISOString().slice(0, 10);
    const rangeMatch = range === 'all' || (range === 'today' ? date === today : date >= new Date(Date.now() - Number(range) * 86400000).toISOString().slice(0, 10));
    return statusMatch && rangeMatch;
  }), [state.invoices, status, range]);
  const active = activeInvoices(state);
  const total = active.reduce((sum, invoice) => sum + invoiceTotals(invoice).net, 0);
  const remaining = active.reduce((sum, invoice) => sum + invoiceTotals(invoice).remaining, 0);
  const columns: Column<Invoice>[] = [
    { id: 'number', label: 'رقم الفاتورة', essential: true, value: row => row.number, render: row => <button className="table-primary" onClick={() => openInvoice(row.id)}>{row.number}<span className="table-secondary">{formatDate(row.date)}</span></button> },
    { id: 'customer', label: 'العميل', value: row => customerName(state, row.customerId), render: row => <span>{customerName(state, row.customerId)}</span> },
    { id: 'items', label: 'البنود', value: row => row.items.map(line => line.name).join(' '), render: row => <span>{row.items.length} بنود<span className="table-secondary">{row.items[0]?.name}</span></span> },
    { id: 'net', label: 'الصافي', value: row => invoiceTotals(row).net, sortValue: row => invoiceTotals(row).net, render: row => <strong className="numeric">{formatMoney(invoiceTotals(row).net, state.settings.currency)}</strong> },
    { id: 'paid', label: 'المدفوع', value: row => row.paid, sortValue: row => row.paid, render: row => <span className="numeric text-success">{formatMoney(row.paid, state.settings.currency)}</span> },
    { id: 'remaining', label: 'المتبقي', value: row => invoiceTotals(row).remaining, sortValue: row => invoiceTotals(row).remaining, render: row => <span className={invoiceTotals(row).remaining > 0 ? 'numeric text-danger' : 'numeric'}>{formatMoney(invoiceTotals(row).remaining, state.settings.currency)}</span> },
    { id: 'due', label: 'موعد التسليم', value: row => row.dueDate, render: row => <span>{formatDate(row.dueDate)}</span> },
    { id: 'status', label: 'الحالة', value: row => row.status, render: row => <StatusBadge status={row.status} /> },
  ];
  return <div><PageHeader eyebrow={<><ReceiptText size={14} /> المبيعات والحسابات</>} title="المبيعات اليومية" description="إدارة الفواتير ومتابعة التحصيل والتسليم من مكان واحد" actions={<><button className="secondary-btn" onClick={() => window.print()}><CalendarDays size={15} /> تقرير الفترة</button><button className="primary-btn" onClick={() => openInvoice()}><Plus size={16} /> فاتورة جديدة</button></>} />
    <div className="kpi-grid"><KpiCard label="إجمالي المبيعات" value={total} icon={<ReceiptText size={17} />} foot="الفواتير المعتمدة فقط" tone="teal" /><KpiCard label="المستحق على العملاء" value={remaining} icon={<WalletCards size={17} />} foot={`${active.filter(invoice => invoiceTotals(invoice).remaining > 0).length} فواتير مفتوحة`} tone="gold" /><KpiCard label="عدد الفواتير" value={String(active.length)} icon={<FilePlus2 size={17} />} foot="كل الفترات" tone="blue" /><KpiCard label="متوسط الفاتورة" value={active.length ? total / active.length : 0} icon={<Filter size={17} />} foot="متوسط قيمة البيع" tone="purple" /></div>
    <div className="card card-pad"><DataTable data={invoices} columns={columns} rowId={row => row.id} onRowClick={row => openInvoice(row.id)} exportName="sales" toolbar={<><select className="filter-select" value={status} onChange={event => setStatus(event.target.value)}><option value="all">كل الحالات</option><option value="processing">قيد التنفيذ</option><option value="ready">جاهز</option><option value="delivered">تم التسليم</option><option value="draft">مسودة</option><option value="cancelled">ملغى</option></select><select className="filter-select" value={range} onChange={event => setRange(event.target.value)}><option value="all">كل الفترات</option><option value="today">اليوم</option><option value="7">آخر 7 أيام</option><option value="30">آخر 30 يومًا</option></select></>} emptyTitle="لا توجد فواتير مطابقة" emptyDescription="غيّر الفلاتر أو أنشئ فاتورة جديدة" /></div>
  </div>;
}
