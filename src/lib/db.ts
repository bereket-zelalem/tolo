import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { seed } from "./seed";

const SCHEMA = /* sql */ `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  login TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','dispatcher','rider')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vehicle_classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  max_weight_kg REAL NOT NULL,
  max_distance_km REAL NOT NULL,
  base_fare REAL NOT NULL,
  per_km REAL NOT NULL,
  min_fare REAL NOT NULL,
  helper_fee REAL NOT NULL,
  per_floor_fee REAL NOT NULL,
  speed_kmh REAL NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS drivers (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  vehicle_class TEXT NOT NULL REFERENCES vehicle_classes(id),
  plate TEXT NOT NULL,
  vehicle_model TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'offline' CHECK (status IN ('offline','available','busy')),
  lat REAL,
  lng REAL,
  location_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  vehicle_class TEXT NOT NULL REFERENCES vehicle_classes(id),
  package_size TEXT NOT NULL,
  item_description TEXT NOT NULL,
  weight_kg REAL NOT NULL DEFAULT 0,
  fragile INTEGER NOT NULL DEFAULT 0,
  helpers INTEGER NOT NULL DEFAULT 0,
  floors_pickup INTEGER NOT NULL DEFAULT 0,
  floors_dropoff INTEGER NOT NULL DEFAULT 0,
  pickup_label TEXT NOT NULL,
  pickup_details TEXT NOT NULL DEFAULT '',
  pickup_lat REAL NOT NULL,
  pickup_lng REAL NOT NULL,
  dropoff_label TEXT NOT NULL,
  dropoff_details TEXT NOT NULL DEFAULT '',
  dropoff_lat REAL NOT NULL,
  dropoff_lng REAL NOT NULL,
  sender_name TEXT NOT NULL,
  sender_phone TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  recipient_phone TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  distance_km REAL NOT NULL,
  eta_minutes INTEGER NOT NULL,
  price REAL NOT NULL,
  price_breakdown TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  payment_ref TEXT,
  delivery_otp TEXT NOT NULL,
  scheduled_for TEXT,
  driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  assigned_at TEXT,
  picked_up_at TEXT,
  delivered_at TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT,
  rating INTEGER
);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS orders_driver ON orders(driver_id, status);
CREATE INDEX IF NOT EXISTS orders_sender ON orders(sender_phone);

CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS order_events_order ON order_events(order_id);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  ref TEXT NOT NULL UNIQUE,
  amount REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','paid','failed','refunded')),
  checkout_url TEXT,
  raw TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
  to_phone TEXT NOT NULL,
  body TEXT NOT NULL,
  provider TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_created ON messages(created_at);

-- Customers sign in with their phone number and a one-time SMS code; no passwords.
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_seen_at TEXT
);

CREATE TABLE IF NOT EXISTS customer_codes (
  phone TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS customer_codes_phone ON customer_codes(phone, created_at);

CREATE TABLE IF NOT EXISTS customer_sessions (
  token TEXT PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customer_places (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  label TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export const DEFAULT_SETTINGS = {
  auto_dispatch: "1",
  dispatch_radius_km: "10",
} as const;
export type SettingKey = keyof typeof DEFAULT_SETTINGS;

export function getSetting(key: SettingKey): string {
  const row = db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? DEFAULT_SETTINGS[key];
}

export function setSetting(key: SettingKey, value: string) {
  db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

function open() {
  const file = process.env.TOLO_DB_PATH ?? path.join(process.cwd(), "data", "tolo.db");
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM vehicle_classes").get() as { n: number };
  if (n === 0) seed(db);
  return db;
}

const globalForDb = globalThis as unknown as { __toloDb?: DatabaseSync; __toloSchema?: string };

export function db(): DatabaseSync {
  if (!globalForDb.__toloDb) {
    globalForDb.__toloDb = open();
    globalForDb.__toloSchema = SCHEMA;
  } else if (globalForDb.__toloSchema !== SCHEMA) {
    // Dev hot reload kept an old connection; bring new tables in (the schema is idempotent).
    globalForDb.__toloDb.exec(SCHEMA);
    globalForDb.__toloSchema = SCHEMA;
  }
  return globalForDb.__toloDb;
}

/** Runs fn inside a single SQLite transaction. */
export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    d.exec("COMMIT");
    return out;
  } catch (err) {
    d.exec("ROLLBACK");
    throw err;
  }
}

export const nowIso = () => new Date().toISOString();
