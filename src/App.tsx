import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Database, X } from 'lucide-react';
import { useAppStore } from '@/store/AppStore';
import type { RecordType } from '@/types/domain';
import type { PageProps, Route, ViewKey } from '@/types/ui';
import { MenuBar, Header } from '@/components/header';
import { Quickbar, Sidebar } from '@/components/navigation';
import { NotificationPanel } from '@/components/notification-panel';
import { DashboardPage } from '@/modules/dashboard';
import { SalesPage } from '@/modules/sales';
import { PosPage } from '@/modules/pos';
import { CustomersPage, CustomerModal, SupplierModal, SuppliersPage } from '@/modules/parties';
import { InventoryPage, ItemModal, StocktakingPage } from '@/modules/inventory';
import { PurchaseModal, PurchasesPage } from '@/modules/purchases';
import { CashModal, TreasuryPage } from '@/modules/treasury';
import { ProductionPage, WorkOrderModal } from '@/modules/production';
import { QuotesPage, QuoteModal, ServicesPage, WithdrawalsPage } from '@/modules/commercial';
import { OrdersPage, OrderModal } from '@/modules/orders';
import { CalculatorsPage } from '@/modules/calculators';
import { ReportsPage } from '@/modules/reports';
import { SettingsPage } from '@/modules/settings';
import { BackupPage } from '@/modules/backup';
import { AboutPage, LockScreen, MobilePage, NotificationsPage, ShortcutsPage } from '@/modules/misc';
import { UsersPage } from '@/modules/users';
import { CloudPage } from '@/modules/cloud';
import { InvoiceModal } from '@/modules/invoice-modal';
import { shortcutAction } from '@/services/shortcuts';
import { exportElementImage, exportElementPdf } from '@/utils/export';
import { exitDesktop } from '@/services/backend';

type ModalState = { type: 'invoice' | 'customer' | 'supplier' | 'item' | 'purchase' | 'cash' | 'workOrder' | 'quote' | 'order'; id?: string } | null;

export default function App() {
  const { state, dispatch, ready, storageError } = useAppStore();
  const [route, setRoute] = useState<Route>({ view: 'dashboard' });
  const [past, setPast] = useState<Route[]>([]);
  const [future, setFuture] = useState<Route[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [toast, setToast] = useState<{ title: string; message: string } | null>(null);
  const toastInitialized = useRef(false);

  const navigate = useCallback((view: ViewKey, recordId?: string, recordType?: RecordType) => {
    if (route.view !== view || route.recordId !== recordId) {
      setPast(previous => [...previous.slice(-49), route]);
      setFuture([]);
      setRoute({ view, recordId, recordType });
    } else if (recordId && recordType) {
      setRoute({ view, recordId, recordType });
    }
    setModal(null);
    setNotificationsOpen(false);
  }, [route]);
  const goBack = useCallback(() => {
    if (!past.length) return;
    const previous = past[past.length - 1];
    setPast(current => current.slice(0, -1)); setFuture(current => [route, ...current]); setRoute(previous); setModal(null);
  }, [past, route]);
  const goForward = useCallback(() => {
    if (!future.length) return;
    const next = future[0];
    setFuture(current => current.slice(1)); setPast(current => [...current, route]); setRoute(next); setModal(null);
  }, [future, route]);
  const openRecord = useCallback((type: RecordType, id: string) => {
    const view: ViewKey = type === 'invoice' ? 'sales' : type === 'customer' ? 'customers' : type === 'supplier' ? 'suppliers' : type === 'item' ? 'inventory' : type === 'purchase' ? 'purchases' : type === 'workOrder' ? 'production' : type === 'quote' ? 'quotes' : type === 'cash' ? 'treasury' : type === 'order' ? 'orders' : 'services';
    navigate(view, id, type);
  }, [navigate]);
  const openInvoice = useCallback((id?: string) => { if (id) openRecord('invoice', id); else setModal({ type: 'invoice' }); }, [openRecord]);
  const openCustomer = useCallback((id?: string) => { if (id) openRecord('customer', id); else setModal({ type: 'customer' }); }, [openRecord]);
  const openSupplier = useCallback((id?: string) => { if (id) openRecord('supplier', id); else setModal({ type: 'supplier' }); }, [openRecord]);
  const openItem = useCallback((id?: string) => { if (id) openRecord('item', id); else setModal({ type: 'item' }); }, [openRecord]);
  const openPurchase = useCallback((id?: string) => { if (id) openRecord('purchase', id); else setModal({ type: 'purchase' }); }, [openRecord]);
  const openCash = useCallback((id?: string) => { if (id) openRecord('cash', id); else setModal({ type: 'cash' }); }, [openRecord]);
  const openWorkOrder = useCallback((id?: string) => { if (id) openRecord('workOrder', id); else setModal({ type: 'workOrder' }); }, [openRecord]);
  const openQuote = useCallback((id?: string) => { if (id) openRecord('quote', id); else setModal({ type: 'quote' }); }, [openRecord]);
  const openOrder = useCallback((id?: string) => { if (id) openRecord('order', id); else setModal({ type: 'order' }); }, [openRecord]);
  useEffect(() => {
    if (!route.recordId || !route.recordType) return;
    const type = route.recordType;
    if (['invoice', 'customer', 'supplier', 'item', 'purchase', 'cash', 'workOrder', 'quote', 'order'].includes(type)) setModal({ type: type as Exclude<ModalState, null>['type'], id: route.recordId });
  }, [route]);
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => { const dark = state.settings.theme === 'dark' || state.settings.theme === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches; root.classList.toggle('dark', dark); };
    applyTheme(); root.style.setProperty('--accent', state.settings.accent); root.style.setProperty('--accent-dark', state.settings.accent); root.style.fontSize = `${state.settings.fontScale / 100 * 16}px`; root.classList.toggle('compact', state.settings.compact);
    const media = window.matchMedia('(prefers-color-scheme: dark)'); media.addEventListener('change', applyTheme); return () => media.removeEventListener('change', applyTheme);
  }, [state.settings.theme, state.settings.accent, state.settings.fontScale, state.settings.compact]);
  useEffect(() => { document.body.style.zoom = String(zoom / 100); return () => { document.body.style.zoom = '1'; }; }, [zoom]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const editing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;
      const action = shortcutAction(event);
      if (!action) return;
      if (editing && !['save', 'print', 'lock', 'help'].includes(action)) return;
      if (action === 'back') { event.preventDefault(); goBack(); return; }
      if (action === 'forward') { event.preventDefault(); goForward(); return; }
      if (action === 'help') { event.preventDefault(); navigate('shortcuts'); return; }
      if (action === 'lock') { event.preventDefault(); setLocked(true); setModal(null); return; }
      if (action === 'newInvoice') { event.preventDefault(); openInvoice(); return; }
      if (action === 'save') { event.preventDefault(); window.dispatchEvent(new Event('alhamd-save')); return; }
      if (action === 'pdf') { event.preventDefault(); if (modal?.type === 'invoice' && modal.id) void exportElementPdf('invoice-print', 'invoice'); return; }
      if (action === 'image') { event.preventDefault(); if (modal?.type === 'invoice' && modal.id) void exportElementImage('invoice-print', 'invoice'); return; }
      if (action === 'print') { event.preventDefault(); window.print(); return; }
      if (action === 'search') { event.preventDefault(); window.dispatchEvent(new Event('alhamd-focus-search')); return; }
      if (action === 'sidebar') { event.preventDefault(); dispatch({ type: 'settings/update', settings: { sidebarCollapsed: !state.settings.sidebarCollapsed } }); return; }
      if (action === 'pos') { event.preventDefault(); navigate('pos'); return; }
      if (action === 'production') { event.preventDefault(); navigate('production'); return; }
      if (action === 'fullscreen') { event.preventDefault(); void toggleFullscreen(); return; }
      if (action === 'zoomIn') { event.preventDefault(); setZoom(value => Math.min(150, value + 5)); return; }
      if (action === 'zoomOut') { event.preventDefault(); setZoom(value => Math.max(70, value - 5)); return; }
      if (action === 'zoomReset') { event.preventDefault(); setZoom(100); }
    };
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler);
  }, [goBack, goForward, navigate, openInvoice, dispatch, state.settings.sidebarCollapsed, modal]);
  useEffect(() => {
    if (!ready) return;
    const latest = state.notifications[0];
    if (!toastInitialized.current) { toastInitialized.current = true; return; }
    if (latest && !latest.read) { setToast({ title: latest.title, message: latest.message }); const timer = window.setTimeout(() => setToast(null), 4500); return () => window.clearTimeout(timer); }
  }, [state.notifications, ready]);
  const toggleFullscreen = async () => { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen?.(); };
  const onNew = () => { if (route.view === 'inventory') openItem(); else if (route.view === 'purchases') openPurchase(); else if (route.view === 'customers') openCustomer(); else if (route.view === 'suppliers') openSupplier(); else if (route.view === 'treasury') openCash(); else if (route.view === 'production') openWorkOrder(); else if (route.view === 'orders') openOrder(); else if (route.view === 'quotes') openQuote(); else openInvoice(); };
  const pageProps: PageProps = { navigate, openInvoice, openCustomer, openSupplier, openItem, openPurchase, openWorkOrder, openOrder, openQuote, openCash };
  const page = (() => {
    switch (route.view) {
      case 'dashboard': return <DashboardPage {...pageProps} />;
      case 'sales': return <SalesPage {...pageProps} />;
      case 'pos': return <PosPage {...pageProps} />;
      case 'customers': return <CustomersPage {...pageProps} />;
      case 'suppliers': return <SuppliersPage {...pageProps} />;
      case 'quotes': return <QuotesPage {...pageProps} />;
      case 'services': return <ServicesPage {...pageProps} />;
      case 'withdrawals': return <WithdrawalsPage {...pageProps} />;
      case 'treasury': return <TreasuryPage {...pageProps} />;
      case 'inventory': return <InventoryPage {...pageProps} />;
      case 'stocktaking': return <StocktakingPage {...pageProps} />;
      case 'purchases': return <PurchasesPage {...pageProps} />;
      case 'production': return <ProductionPage {...pageProps} />;
      case 'calculators': return <CalculatorsPage {...pageProps} />;
      case 'orders': return <OrdersPage {...pageProps} />;
      case 'reports': return <ReportsPage {...pageProps} />;
      case 'settings': return <SettingsPage {...pageProps} />;
      case 'notifications': return <NotificationsPage {...pageProps} />;
      case 'about': return <AboutPage {...pageProps} />;
      case 'backup': return <BackupPage {...pageProps} />;
      case 'users': return <UsersPage {...pageProps} />;
      case 'mobile': return <MobilePage {...pageProps} />;
      case 'shortcuts': return <ShortcutsPage {...pageProps} />;
      case 'cloud': return <CloudPage {...pageProps} />;
      default: return <DashboardPage {...pageProps} />;
    }
  })();
  if (!ready) return <div className="lock-screen"><div style={{ textAlign: 'center', color: '#d4e8e3' }}><div className="brand-mark" style={{ margin: '0 auto 17px' }}>ح</div><h2>الحمد برنت</h2><p style={{ color: '#8fb4ab', fontSize: 12 }}>جارٍ فتح قاعدة البيانات المحلية…</p></div></div>;
  if (locked) return <LockScreen onUnlock={() => setLocked(false)} />;
  return <div className="app-shell"><Sidebar state={state} route={route} navigate={navigate} onLock={() => { setLocked(true); setModal(null); }} onBackup={() => navigate('backup')} onToggle={() => dispatch({ type: 'settings/update', settings: { sidebarCollapsed: !state.settings.sidebarCollapsed } })} onResize={width => dispatch({ type: 'settings/update', settings: { sidebarWidth: width } })} /><main className="main-shell"><MenuBar onNewInvoice={() => openInvoice()} onSave={() => window.dispatchEvent(new Event('alhamd-save'))} onPrint={() => window.print()} onBackup={() => navigate('backup')} onSettings={() => navigate('settings')} onAbout={() => navigate('about')} onShortcuts={() => navigate('shortcuts')} onBack={goBack} onForward={goForward} canBack={past.length > 0} canForward={future.length > 0} onToggleSidebar={() => dispatch({ type: 'settings/update', settings: { sidebarCollapsed: !state.settings.sidebarCollapsed } })} onZoom={delta => setZoom(value => delta === 0 ? 100 : Math.min(150, Math.max(70, value + delta)))} onFullscreen={() => void toggleFullscreen()} onExit={() => { if (window.confirm('تم حفظ بياناتك محليًا. هل تريد إغلاق البرنامج؟')) void exitDesktop(); }} /><Header state={state} route={route} onNew={onNew} onNotifications={() => setNotificationsOpen(!notificationsOpen)} notificationsOpen={notificationsOpen} onPrivacy={() => dispatch({ type: 'settings/update', settings: { privacyMode: !state.settings.privacyMode } })} onLock={() => { setLocked(true); setModal(null); }} onColumns={() => window.dispatchEvent(new Event('alhamd-columns'))} onOpenRecord={openRecord} />{state.settings.quickAccessVisible && <Quickbar navigate={navigate} onNewInvoice={() => openInvoice()} onNewPurchase={() => openPurchase()} onNewCash={() => openCash()} onBackup={() => navigate('backup')} />}<div className="content-scroll"><div className="content-inner">{storageError && <div className="demo-banner" style={{ color: 'var(--danger)' }}><Database size={15} />{storageError}</div>}{page}</div></div></main>{notificationsOpen && <NotificationPanel onClose={() => setNotificationsOpen(false)} onOpen={openRecord} onViewAll={() => navigate('notifications')} />}{modal?.type === 'invoice' && <InvoiceModal key={modal.id ?? 'new'} invoiceId={modal.id} onClose={() => setModal(null)} />}{modal?.type === 'customer' && <CustomerModal key={modal.id ?? 'new'} customerId={modal.id} onClose={() => setModal(null)} openInvoice={openInvoice} />}{modal?.type === 'supplier' && <SupplierModal key={modal.id ?? 'new'} supplierId={modal.id} onClose={() => setModal(null)} />}{modal?.type === 'item' && <ItemModal key={modal.id ?? 'new'} itemId={modal.id} onClose={() => setModal(null)} />}{modal?.type === 'purchase' && <PurchaseModal key={modal.id ?? 'new'} purchaseId={modal.id} onClose={() => setModal(null)} />}{modal?.type === 'cash' && <CashModal key={modal.id ?? 'new'} cashId={modal.id} onClose={() => setModal(null)} />}{modal?.type === 'workOrder' && <WorkOrderModal key={modal.id ?? 'new'} workOrderId={modal.id} onClose={() => setModal(null)} openInvoice={openInvoice} />}{modal?.type === 'quote' && <QuoteModal key={modal.id ?? 'new'} quoteId={modal.id} onClose={() => setModal(null)} />}{modal?.type === 'order' && <OrderModal key={modal.id ?? 'new'} orderId={modal.id} onClose={() => setModal(null)} openInvoice={openInvoice} />}{toast && <div className="toast"><CheckCircle2 size={20} color="#8de0c5" /><div style={{ flex: 1 }}><strong>{toast.title}</strong><span>{toast.message}</span></div><button onClick={() => setToast(null)}><X size={15} /></button></div>}</div>;
}
