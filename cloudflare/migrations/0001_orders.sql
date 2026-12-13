CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  products_json TEXT NOT NULL,
  quantity REAL NOT NULL CHECK(quantity > 0),
  pricing_status TEXT NOT NULL DEFAULT 'pending' CHECK(pricing_status IN ('pending','sent','accepted','rejected')),
  design_status TEXT NOT NULL DEFAULT 'missing' CHECK(design_status IN ('missing','received','review','approved')),
  stage TEXT NOT NULL DEFAULT 'received',
  total_piasters INTEGER NOT NULL DEFAULT 0,
  setup_fee_piasters INTEGER NOT NULL DEFAULT 0,
  tracking_token TEXT NOT NULL UNIQUE,
  notes TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_pricing ON orders(pricing_status, updated_at);
CREATE TABLE IF NOT EXISTS catalog (
  id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  published_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS order_events (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS phone_devices (
  id TEXT PRIMARY KEY,
  device_name TEXT NOT NULL,
  device_fingerprint TEXT NOT NULL UNIQUE,
  permissions_json TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  paired_at TEXT NOT NULL,
  last_seen TEXT
);
CREATE TABLE IF NOT EXISTS phone_notifications (
  id TEXT PRIMARY KEY,
  device_id TEXT REFERENCES phone_devices(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  read_at TEXT
);
CREATE TABLE IF NOT EXISTS sync_attempts (
  id TEXT PRIMARY KEY,
  desktop_id TEXT NOT NULL,
  external_order_id TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(desktop_id, external_order_id)
);
