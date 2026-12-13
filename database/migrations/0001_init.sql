PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  opening_balance_piasters INTEGER NOT NULL DEFAULT 0 CHECK(opening_balance_piasters >= 0),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  materials TEXT NOT NULL DEFAULT '',
  opening_balance_piasters INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  barcode TEXT UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  purchase_price_piasters INTEGER NOT NULL DEFAULT 0,
  sale_price_piasters INTEGER NOT NULL DEFAULT 0,
  average_cost_piasters INTEGER NOT NULL DEFAULT 0,
  stock_milli INTEGER NOT NULL DEFAULT 0,
  reserved_milli INTEGER NOT NULL DEFAULT 0,
  reorder_level_milli INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK(stock_milli >= 0), CHECK(reserved_milli >= 0), CHECK(reserved_milli <= stock_milli)
);
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  invoice_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft','quote','processing','ready','delivered','cancelled')),
  discount_type TEXT NOT NULL DEFAULT 'fixed',
  discount_value_piasters INTEGER NOT NULL DEFAULT 0,
  manual_net_piasters INTEGER,
  paid_piasters INTEGER NOT NULL DEFAULT 0 CHECK(paid_piasters >= 0),
  notes TEXT NOT NULL DEFAULT '',
  inventory_posted INTEGER NOT NULL DEFAULT 0,
  payment_posted INTEGER NOT NULL DEFAULT 0,
  source_order_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  item_id TEXT REFERENCES items(id),
  service_id TEXT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  quantity_milli INTEGER NOT NULL CHECK(quantity_milli > 0),
  unit TEXT NOT NULL,
  unit_price_piasters INTEGER NOT NULL CHECK(unit_price_piasters >= 0),
  discount_type TEXT NOT NULL DEFAULT 'fixed',
  discount_value_piasters INTEGER NOT NULL DEFAULT 0,
  cost_at_sale_piasters INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  purchase_date TEXT NOT NULL,
  paid_piasters INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'نقدي',
  notes TEXT NOT NULL DEFAULT '',
  inventory_posted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS purchase_items (
  id TEXT PRIMARY KEY,
  purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE RESTRICT,
  item_id TEXT NOT NULL REFERENCES items(id),
  quantity_milli INTEGER NOT NULL CHECK(quantity_milli > 0),
  unit_price_piasters INTEGER NOT NULL CHECK(unit_price_piasters >= 0)
);
CREATE TABLE IF NOT EXISTS cash_transactions (
  id TEXT PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  transaction_date TEXT NOT NULL,
  direction TEXT NOT NULL CHECK(direction IN ('in','out')),
  kind TEXT NOT NULL,
  description TEXT NOT NULL,
  party_type TEXT NOT NULL CHECK(party_type IN ('customer','supplier','other')),
  party_id TEXT,
  amount_piasters INTEGER NOT NULL CHECK(amount_piasters > 0),
  method TEXT NOT NULL,
  reference_type TEXT,
  reference_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  reversed_by TEXT REFERENCES cash_transactions(id),
  user_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stock_movements (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES items(id),
  movement_date TEXT NOT NULL,
  movement_type TEXT NOT NULL,
  quantity_milli INTEGER NOT NULL,
  unit_cost_piasters INTEGER NOT NULL DEFAULT 0,
  reference_type TEXT,
  reference_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  user_name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS work_orders (
  id TEXT PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  invoice_id TEXT REFERENCES invoices(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  title TEXT NOT NULL,
  work_type TEXT NOT NULL,
  specifications TEXT NOT NULL DEFAULT '',
  quantity_milli INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  stage TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal',
  assignee TEXT NOT NULL DEFAULT '',
  materials_cost_piasters INTEGER NOT NULL DEFAULT 0,
  labor_cost_piasters INTEGER NOT NULL DEFAULT 0,
  external_cost_piasters INTEGER NOT NULL DEFAULT 0,
  waste_cost_piasters INTEGER NOT NULL DEFAULT 0,
  sale_value_piasters INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  description TEXT NOT NULL,
  user_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','accountant','storekeeper','operator')),
  pin_hash TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  last_login TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_state (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_queue (
  id TEXT PRIMARY KEY,
  external_id TEXT NOT NULL UNIQUE,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_invoices_customer_date ON invoices(customer_id, invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoices_status_due ON invoices(status, due_date);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_cash_party_date ON cash_transactions(party_type, party_id, transaction_date);
CREATE INDEX IF NOT EXISTS idx_cash_reference ON cash_transactions(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_stock_item_date ON stock_movements(item_id, movement_date);
CREATE INDEX IF NOT EXISTS idx_work_orders_stage_due ON work_orders(stage, due_date);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);
INSERT OR IGNORE INTO schema_migrations(version) VALUES(1);
