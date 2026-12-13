import { useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { X, ChevronDown, ChevronLeft, ChevronRight, Download, Search, SlidersHorizontal, ArrowUpDown, Inbox, Check } from 'lucide-react';
import { cn } from '@/utils/cn';
import { exportCsv } from '@/utils/export';

export function Modal({ title, subtitle, children, footer, onClose, size = 'normal' }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; onClose: () => void; size?: 'normal' | 'medium' | 'wide' }) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className={cn('modal', size !== 'normal' && size)} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-head"><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div><button className="icon-btn" onClick={onClose} aria-label="إغلاق"><X size={18} /></button></div>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-foot">{footer}</div>}
    </section>
  </div>;
}

const statusLabels: Record<string, string> = { draft: 'مسودة', quote: 'عرض سعر', processing: 'قيد التنفيذ', ready: 'جاهز', delivered: 'تم التسليم', cancelled: 'ملغى', new: 'جديد', design: 'تصميم', printing: 'طباعة', finishing: 'تشطيب', open: 'مفتوح', pricing: 'انتظار التسعير', accepted: 'مقبول', rejected: 'مرفوض', expired: 'منتهي', converted: 'محول لفاتورة', pending: 'في الانتظار', sent: 'تم إرسال السعر', received: 'تم الاستلام', approval: 'انتظار الموافقة', production: 'قيد الإنتاج', missing: 'لم يصل', review: 'تحت المراجعة', approved: 'معتمد', high: 'مرتفعة', urgent: 'عاجل', normal: 'عادية' };
const statusClasses: Record<string, string> = { draft: 'badge-neutral', quote: 'badge-purple', processing: 'badge-info', ready: 'badge-success', delivered: 'badge-success', cancelled: 'badge-danger', new: 'badge-info', design: 'badge-purple', printing: 'badge-info', finishing: 'badge-warning', open: 'badge-info', pricing: 'badge-warning', accepted: 'badge-success', rejected: 'badge-danger', expired: 'badge-neutral', converted: 'badge-success', pending: 'badge-warning', sent: 'badge-info', received: 'badge-success', approval: 'badge-warning', production: 'badge-info', missing: 'badge-neutral', review: 'badge-warning', approved: 'badge-success', high: 'badge-warning', urgent: 'badge-danger', normal: 'badge-neutral' };
export function StatusBadge({ status, label }: { status: string; label?: string }) { return <span className={cn('badge', statusClasses[status] ?? 'badge-neutral')}>{label ?? statusLabels[status] ?? status}</span>; }
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: string; description?: string; actions?: ReactNode }) { return <div className="page-head"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h2>{title}</h2>{description && <p>{description}</p>}</div>{actions && <div className="page-head-actions">{actions}</div>}</div>; }
export function EmptyState({ title = 'لا توجد بيانات', description = 'ابدأ بإضافة أول سجل.', icon }: { title?: string; description?: string; icon?: ReactNode }) { return <div className="empty-state">{icon ?? <Inbox size={32} />}<strong>{title}</strong><p>{description}</p></div>; }
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label?: string }) { return <label className="toggle" aria-label={label}><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} /><span className="toggle-slider" /></label>; }
export function FormField({ label, children, full, hint }: { label: string; children: ReactNode; full?: boolean; hint?: string }) { return <div className={cn('form-field', full && 'full')}><label>{label}</label>{children}{hint && <span className="form-hint">{hint}</span>}</div>; }

export interface Column<T> { id: string; label: string; render: (row: T) => ReactNode; value?: (row: T) => string | number; sortValue?: (row: T) => string | number; essential?: boolean; }
interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  rowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  selectedId?: string;
  searchPlaceholder?: string;
  toolbar?: ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  pageSize?: number;
  exportName?: string;
}
export function DataTable<T>({ data, columns, rowId, onRowClick, selectedId, searchPlaceholder = 'بحث في السجلات…', toolbar, emptyTitle, emptyDescription, pageSize = 8, exportName = 'alhamd-export' }: DataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ id: string; direction: 'asc' | 'desc' } | null>(null);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(pageSize);
  const layoutKey = `alhamd-table-layout-${exportName}`;
  const [visible, setVisible] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(layoutKey) ?? '{}').visible ?? columns.map(column => column.id); } catch { return columns.map(column => column.id); } });
  const [order, setOrder] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(layoutKey) ?? '{}').order ?? columns.map(column => column.id); } catch { return columns.map(column => column.id); } });
  const [widths, setWidths] = useState<Record<string, number>>(() => { try { return JSON.parse(localStorage.getItem(layoutKey) ?? '{}').widths ?? {}; } catch { return {}; } });
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);
  useEffect(() => { const handler = () => setColumnsOpen(true); window.addEventListener('alhamd-columns', handler); return () => window.removeEventListener('alhamd-columns', handler); }, []);
  useEffect(() => { localStorage.setItem(layoutKey, JSON.stringify({ visible, order, widths })); }, [layoutKey, visible, order, widths]);
  const orderedIds = [...order.filter(id => columns.some(column => column.id === id)), ...columns.map(column => column.id).filter(id => !order.includes(id))];
  const activeColumns = orderedIds.map(id => columns.find(column => column.id === id)).filter((column): column is Column<T> => Boolean(column && visible.includes(column.id)));
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const result = normalized ? data.filter(row => columns.some(column => String(column.value?.(row) ?? '').toLowerCase().includes(normalized))) : [...data];
    if (sort) {
      const column = columns.find(entry => entry.id === sort.id);
      if (column) result.sort((a, b) => {
        const left = column.sortValue?.(a) ?? column.value?.(a) ?? '';
        const right = column.sortValue?.(b) ?? column.value?.(b) ?? '';
        const comparison = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'ar');
        return sort.direction === 'asc' ? comparison : -comparison;
      });
    }
    return result;
  }, [data, query, sort, columns]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const safePage = Math.min(page, pages);
  const rows = filtered.slice((safePage - 1) * size, safePage * size);
  const toggleSort = (id: string) => { setSort(current => current?.id === id ? { id, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { id, direction: 'asc' }); setPage(1); };
  const toggleColumn = (id: string) => setVisible(current => current.includes(id) ? current.filter(entry => entry !== id) : [...current, id]);
  const startResize = (event: ReactMouseEvent<HTMLElement>, id: string) => {
    event.preventDefault(); event.stopPropagation();
    const startX = event.clientX; const startWidth = widths[id] ?? 140;
    const move = (moveEvent: globalThis.MouseEvent) => setWidths(current => ({ ...current, [id]: Math.min(460, Math.max(70, startWidth + moveEvent.clientX - startX)) }));
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };
  const reorder = (targetId: string) => {
    if (!draggedColumn || draggedColumn === targetId) return;
    setOrder(current => { const next = current.filter(id => id !== draggedColumn); const index = next.indexOf(targetId); next.splice(Math.max(0, index), 0, draggedColumn); return next; });
    setDraggedColumn(null);
  };
  return <div>
    <div className="table-toolbar"><div className="search-box"><Search size={15} /><input value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder={searchPlaceholder} /></div>{toolbar}<div className="table-toolbar-spacer" /><div className="menu-item"><button className="secondary-btn small-btn" onClick={() => setColumnsOpen(!columnsOpen)}><SlidersHorizontal size={14} /> الأعمدة <ChevronDown size={13} /></button>{columnsOpen && <div className="menu-dropdown" style={{ left: 0, right: 'auto', minWidth: 190 }}>{columns.map(column => <button key={column.id} onClick={() => !column.essential && toggleColumn(column.id)}><span style={{ width: 15, color: 'var(--accent)' }}>{visible.includes(column.id) && <Check size={14} />}</span>{column.label}{column.essential && <span className="muted" style={{ marginRight: 'auto', fontSize: 9 }}>أساسي</span>}</button>)}</div>}</div><button className="secondary-btn small-btn" onClick={() => exportCsv(activeColumns.map(column => column.label), filtered.map(row => activeColumns.map(column => column.value?.(row) ?? '')), `${exportName}.csv`)}><Download size={14} /> تصدير</button></div>
    {rows.length ? <div className="data-table-wrap"><table className="data-table"><thead><tr>{activeColumns.map(column => <th key={column.id} draggable onDragStart={() => setDraggedColumn(column.id)} onDragOver={event => event.preventDefault()} onDrop={() => reorder(column.id)} onClick={() => toggleSort(column.id)} style={{ cursor: 'pointer', width: widths[column.id], minWidth: widths[column.id] ? `${widths[column.id]}px` : undefined }}>{column.label} <ArrowUpDown size={11} style={{ verticalAlign: 'middle', opacity: sort?.id === column.id ? 1 : .35 }} /><span className="column-resizer" onMouseDown={event => startResize(event, column.id)} onDoubleClick={event => { event.stopPropagation(); setWidths(current => ({ ...current, [column.id]: 140 })); }} onClick={event => event.stopPropagation()} /></th>)}</tr></thead><tbody>{rows.map(row => <tr key={rowId(row)} className={selectedId === rowId(row) ? 'selected' : ''} onClick={() => onRowClick?.(row)} style={onRowClick ? { cursor: 'pointer' } : undefined}>{activeColumns.map(column => <td key={column.id} onClick={event => { if ((event.target as HTMLElement).closest('button')) event.stopPropagation(); }}>{column.render(row)}</td>)}</tr>)}</tbody></table></div> : <EmptyState title={emptyTitle} description={emptyDescription} />}
    <div className="table-footer"><span>عرض {rows.length} من {filtered.length} سجل <span className="muted">· الإجماليات تتبع الفلتر الحالي</span></span><div className="pagination"><select className="filter-select" style={{ height: 28 }} value={size} onChange={event => { setSize(Number(event.target.value)); setPage(1); }}><option value={8}>8 / صفحة</option><option value={15}>15 / صفحة</option><option value={30}>30 / صفحة</option><option value={1000}>الكل</option></select><button disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}><ChevronRight size={14} /></button><button className="active">{safePage}</button><span>/ {pages}</span><button disabled={safePage >= pages} onClick={() => setPage(safePage + 1)}><ChevronLeft size={14} /></button></div></div>
  </div>;
}
