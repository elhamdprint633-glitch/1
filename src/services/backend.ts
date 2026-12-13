import { invoke } from '@tauri-apps/api/core';
import type { AppState } from '@/types/domain';
import { createSeedState, normalizeState } from '@/services/seed';
import { initializeDatabase, persistState } from '@/services/database';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export async function initializeBackend(): Promise<AppState> {
  if (!isTauri) return initializeDatabase();
  const saved = await invoke<string | null>('get_state');
  if (saved) return normalizeState(JSON.parse(saved) as AppState);
  const initial = createSeedState();
  await invoke('save_state', { stateJson: JSON.stringify(initial) });
  return initial;
}
export async function persistBackend(state: AppState): Promise<void> {
  if (isTauri) await invoke('save_state', { stateJson: JSON.stringify(state) });
  else persistState(state);
}
export interface BackendHealth { ok: boolean; integrity: string; schema_version: number; database_path: string; journal_mode: string; }
export async function getBackendHealth(): Promise<BackendHealth | null> { return isTauri ? invoke<BackendHealth>('database_health') : null; }
export async function openDataFolder(): Promise<void> { if (isTauri) await invoke('open_data_folder'); }
export async function exitDesktop(): Promise<void> { if (isTauri) await invoke('exit_app'); else window.close(); }
