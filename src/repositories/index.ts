import { isSupabaseConfigured } from '../lib/supabaseClient';
import { LocalStoragePosRepository } from './localStorageRepository';
import { PosRepository } from './posRepository';
import { SupabasePosRepository } from './supabaseRepository';

export type DataProviderKind = 'localstorage' | 'supabase';

function resolveRepository(): {
  provider: DataProviderKind;
  repository: PosRepository;
} {
  const requested = import.meta.env.VITE_DATA_PROVIDER;
  if (requested === 'supabase' && isSupabaseConfigured()) {
    return {
      provider: 'supabase',
      repository: new SupabasePosRepository(),
    };
  }
  return {
    provider: 'localstorage',
    repository: new LocalStoragePosRepository(),
  };
}

const resolved = resolveRepository();

export const activeDataProvider: DataProviderKind = resolved.provider;
export const posRepository: PosRepository = resolved.repository;

export { LocalStoragePosRepository, SupabasePosRepository };
export type { PosRepository };
