import type { RecordType } from '@/types/domain';

export type ViewKey = 'dashboard' | 'sales' | 'pos' | 'customers' | 'suppliers' | 'quotes' | 'services' | 'withdrawals' | 'treasury' | 'inventory' | 'stocktaking' | 'purchases' | 'production' | 'calculators' | 'orders' | 'reports' | 'settings' | 'notifications' | 'about' | 'backup' | 'users' | 'cloud' | 'mobile' | 'shortcuts';
export interface Route { view: ViewKey; recordId?: string; recordType?: RecordType; }
export type Navigate = (view: ViewKey, recordId?: string, recordType?: RecordType) => void;
export interface PageProps {
  navigate: Navigate;
  openInvoice: (id?: string) => void;
  openCustomer: (id?: string) => void;
  openSupplier: (id?: string) => void;
  openItem: (id?: string) => void;
  openPurchase: (id?: string) => void;
  openWorkOrder: (id?: string) => void;
  openOrder: (id?: string) => void;
  openQuote: (id?: string) => void;
  openCash: (id?: string) => void;
}
