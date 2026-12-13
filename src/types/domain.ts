export type ID = string;
export type ISODate = string;
export type InvoiceStatus = 'draft' | 'quote' | 'processing' | 'ready' | 'delivered' | 'cancelled';
export type DiscountType = 'percent' | 'fixed';
export type WorkStage = 'new' | 'design' | 'printing' | 'finishing' | 'ready' | 'delivered';
export type CashDirection = 'in' | 'out';
export type PartyType = 'customer' | 'supplier' | 'other';
export type RecordType = 'invoice' | 'customer' | 'supplier' | 'item' | 'purchase' | 'workOrder' | 'quote' | 'cash' | 'order' | 'service';

export interface Customer {
  id: ID;
  code: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  openingBalance: number;
  active: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Supplier {
  id: ID;
  code: string;
  name: string;
  phone: string;
  address: string;
  materials: string;
  openingBalance: number;
  active: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Item {
  id: ID;
  code: string;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  purchasePrice: number;
  salePrice: number;
  averageCost: number;
  stock: number;
  reserved: number;
  reorderLevel: number;
  notes: string;
  active: boolean;
  favorite: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Service {
  id: ID;
  code: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  salePrice: number;
  active: boolean;
  favorite: boolean;
  notes: string;
}

export interface InvoiceItem {
  id: ID;
  itemId?: ID;
  serviceId?: ID;
  name: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discountType: DiscountType;
  discountValue: number;
  costAtSale: number;
}

export interface Invoice {
  id: ID;
  number: string;
  customerId: ID;
  date: ISODate;
  dueDate: ISODate;
  status: InvoiceStatus;
  items: InvoiceItem[];
  discountType: DiscountType;
  discountValue: number;
  manualNet?: number;
  paid: number;
  notes: string;
  attachments: Attachment[];
  inventoryPosted: boolean;
  paymentPosted: boolean;
  sourceOrderId?: ID;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Quote {
  id: ID;
  number: string;
  customerId: ID;
  date: ISODate;
  validUntil: ISODate;
  status: 'draft' | 'open' | 'pricing' | 'accepted' | 'rejected' | 'expired' | 'converted';
  items: InvoiceItem[];
  discountType: DiscountType;
  discountValue: number;
  notes: string;
  convertedInvoiceId?: ID;
}

export interface Purchase {
  id: ID;
  number: string;
  supplierId: ID;
  date: ISODate;
  items: InvoiceItem[];
  discountType: DiscountType;
  discountValue: number;
  paid: number;
  paymentMethod: string;
  notes: string;
  inventoryPosted: boolean;
  paymentPosted: boolean;
  createdAt: ISODate;
}

export interface SalesReturn {
  id: ID;
  number: string;
  invoiceId: ID;
  customerId: ID;
  date: ISODate;
  items: InvoiceItem[];
  amount: number;
  refund: number;
  restock: boolean;
  reason: string;
  createdAt: ISODate;
}

export interface CashTransaction {
  id: ID;
  number: string;
  date: ISODate;
  direction: CashDirection;
  kind: string;
  description: string;
  partyType: PartyType;
  partyId?: ID;
  amount: number;
  method: string;
  referenceType?: RecordType;
  referenceId?: ID;
  idempotencyKey: string;
  reversedBy?: ID;
  user: string;
  createdAt: ISODate;
}

export interface StockMovement {
  id: ID;
  itemId: ID;
  date: ISODate;
  type: 'purchase' | 'sale' | 'return' | 'adjustment' | 'production' | 'waste' | 'reservation' | 'release';
  quantity: number;
  unitCost: number;
  referenceType?: RecordType;
  referenceId?: ID;
  note: string;
  user: string;
}

export interface WorkOrder {
  id: ID;
  number: string;
  invoiceId?: ID;
  customerId: ID;
  title: string;
  workType: string;
  specifications: string;
  quantity: number;
  dueDate: ISODate;
  stage: WorkStage;
  priority: 'normal' | 'high' | 'urgent';
  assignee: string;
  materialsCost: number;
  laborCost: number;
  externalCost: number;
  wasteCost: number;
  saleValue: number;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Attachment {
  id: ID;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  createdAt: ISODate;
}

export interface CustomerOrder {
  id: ID;
  externalId: string;
  number: string;
  customerName: string;
  phone: string;
  address: string;
  products: string;
  quantity: number;
  pricingStatus: 'pending' | 'sent' | 'accepted' | 'rejected';
  designStatus: 'missing' | 'received' | 'review' | 'approved';
  stage: 'received' | 'pricing' | 'approval' | 'design' | 'production' | 'ready' | 'delivered';
  total: number;
  setupFee: number;
  trackingToken: string;
  notes: string;
  invoiceId?: ID;
  archived: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface AppNotification {
  id: ID;
  category: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: ISODate;
  recordType?: RecordType;
  recordId?: ID;
  severity: 'info' | 'success' | 'warning' | 'danger';
}

export interface AuditEntry {
  id: ID;
  action: string;
  entityType: RecordType | 'settings' | 'backup' | 'auth';
  entityId?: ID;
  description: string;
  user: string;
  createdAt: ISODate;
}

export interface UserAccount {
  id: ID;
  name: string;
  username: string;
  role: 'admin' | 'accountant' | 'storekeeper' | 'operator';
  pinHash: string;
  active: boolean;
  lastLogin?: ISODate;
  createdAt: ISODate;
}

export interface AppSettings {
  businessName: string;
  shortName: string;
  description: string;
  phone: string;
  whatsapp: string;
  address: string;
  email: string;
  taxNumber: string;
  currency: string;
  currencyPosition: 'before' | 'after';
  decimals: number;
  theme: 'light' | 'dark' | 'auto';
  accent: string;
  fontScale: number;
  compact: boolean;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  quickAccessVisible: boolean;
  invoicePrefix: string;
  invoiceFooter: string;
  invoiceShowPaid: boolean;
  invoiceShowWatermark: boolean;
  autoBackup: boolean;
  backupInterval: number;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  soundVolume: number;
  lowStockAlerts: boolean;
  dueDaysAlert: number;
  portalEnabled: boolean;
  privacyMode: boolean;
  workerUrl: string;
  lastBackup?: ISODate;
}

export interface AppState {
  schemaVersion: number;
  customers: Customer[];
  suppliers: Supplier[];
  items: Item[];
  services: Service[];
  invoices: Invoice[];
  quotes: Quote[];
  purchases: Purchase[];
  salesReturns: SalesReturn[];
  cash: CashTransaction[];
  stockMovements: StockMovement[];
  workOrders: WorkOrder[];
  orders: CustomerOrder[];
  notifications: AppNotification[];
  audit: AuditEntry[];
  users: UserAccount[];
  settings: AppSettings;
  counters: Record<string, number>;
}

export interface InvoiceTotals {
  subtotal: number;
  itemsDiscount: number;
  invoiceDiscount: number;
  net: number;
  paid: number;
  remaining: number;
  adjustment: number;
  cost: number;
  profit: number;
}

export interface SearchResult {
  id: ID;
  type: RecordType;
  title: string;
  subtitle: string;
  meta?: string;
}

export interface DateRange {
  from: string;
  to: string;
}
