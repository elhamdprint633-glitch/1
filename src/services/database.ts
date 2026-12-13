import initSqlJs, { type Database } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import type { AppState } from '@/types/domain';
import { createSeedState, normalizeState } from '@/services/seed';
import { nowIso } from '@/utils/date';

const STORAGE_KEY = 'alhamd-print.sqlite.v1';
let database: Database | null = null;
let sqlPromise: ReturnType<typeof initSqlJs> | null = null;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  return btoa(binary);
}
function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}
async function getSql() {
  if (!sqlPromise) sqlPromise = initSqlJs({ locateFile: () => wasmUrl });
  return sqlPromise;
}
function createSchema(db: Database): void {
  db.run(`PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS app_state (id INTEGER PRIMARY KEY CHECK (id = 1), state_json TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit_log (id TEXT PRIMARY KEY, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT, description TEXT NOT NULL, user_name TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);
    CREATE TABLE IF NOT EXISTS sync_queue (id TEXT PRIMARY KEY, external_id TEXT UNIQUE, payload_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL);`);
}
export async function initializeDatabase(): Promise<AppState> {
  if (database) {
    const row = database.exec('SELECT state_json FROM app_state WHERE id = 1');
    if (row[0]?.values[0]?.[0]) return normalizeState(JSON.parse(String(row[0].values[0][0])) as AppState);
  }
  const SQL = await getSql();
  const saved = localStorage.getItem(STORAGE_KEY);
  database = saved ? new SQL.Database(base64ToBytes(saved)) : new SQL.Database();
  createSchema(database);
  const result = database.exec('SELECT state_json FROM app_state WHERE id = 1');
  const serialized = result[0]?.values[0]?.[0];
  if (serialized) return normalizeState(JSON.parse(String(serialized)) as AppState);
  const initial = createSeedState();
  persistState(initial);
  return initial;
}
export function persistState(state: AppState): void {
  if (!database) return;
  const serialized = JSON.stringify(state);
  database.run('BEGIN IMMEDIATE');
  try {
    database.run('INSERT INTO app_state(id, state_json, updated_at) VALUES(1, ?, ?) ON CONFLICT(id) DO UPDATE SET state_json=excluded.state_json, updated_at=excluded.updated_at', [serialized, nowIso()]);
    database.run('DELETE FROM audit_log');
    const statement = database.prepare('INSERT INTO audit_log(id, action, entity_type, entity_id, description, user_name, created_at) VALUES(?,?,?,?,?,?,?)');
    state.audit.forEach(entry => statement.run([entry.id, entry.action, entry.entityType, entry.entityId ?? null, entry.description, entry.user, entry.createdAt]));
    statement.free();
    database.run('INSERT INTO meta(key,value) VALUES(\'schema_version\',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [String(state.schemaVersion)]);
    database.run('COMMIT');
    localStorage.setItem(STORAGE_KEY, bytesToBase64(database.export()));
  } catch (error) {
    database.run('ROLLBACK');
    throw error;
  }
}
export function databaseSize(): number { return database?.export().length ?? 0; }
export function closeDatabase(): void { database?.close(); database = null; }

export interface BackupEnvelope { format: 'alhamd-print-backup'; version: 1; createdAt: string; encrypted: boolean; salt?: string; iv?: string; payload: string; }
const encode = (bytes: Uint8Array) => bytesToBase64(bytes);
const decode = (value: string) => base64ToBytes(value);
async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function makeBackup(state: AppState, password?: string): Promise<BackupEnvelope> {
  const payload = new TextEncoder().encode(JSON.stringify(state));
  if (!password) return { format: 'alhamd-print-backup', version: 1, createdAt: nowIso(), encrypted: false, payload: encode(payload) };
  if (password.length < 8) throw new Error('كلمة مرور النسخة يجب ألا تقل عن 8 أحرف');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, payload);
  return { format: 'alhamd-print-backup', version: 1, createdAt: nowIso(), encrypted: true, salt: encode(salt), iv: encode(iv), payload: encode(new Uint8Array(encrypted)) };
}
export async function readBackup(envelope: BackupEnvelope, password?: string): Promise<AppState> {
  if (envelope.format !== 'alhamd-print-backup' || envelope.version !== 1) throw new Error('صيغة النسخة غير مدعومة');
  let bytes = decode(envelope.payload);
  if (envelope.encrypted) {
    if (!password || !envelope.salt || !envelope.iv) throw new Error('أدخل كلمة مرور النسخة');
    const key = await deriveKey(password, decode(envelope.salt));
    bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(envelope.iv) }, key, bytes));
  }
  const parsed = JSON.parse(new TextDecoder().decode(bytes)) as AppState;
  if (!parsed.settings || !Array.isArray(parsed.invoices) || !Array.isArray(parsed.items)) throw new Error('محتويات النسخة غير صالحة');
  return normalizeState(parsed);
}
export function downloadBackup(envelope: BackupEnvelope): void {
  const blob = new Blob([JSON.stringify(envelope)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `alhamd-print-${new Date().toISOString().slice(0, 10)}.ahpbackup`;
  anchor.click();
  URL.revokeObjectURL(url);
}
