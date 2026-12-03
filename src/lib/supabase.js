import { createClient } from '@supabase/supabase-js';

const projectUrl = import.meta.env.VITE_PROJECT_URL?.trim();
const anonKey = import.meta.env.VITE_PROJECT_ANON_KEY?.trim();
const projectId = (projectUrl ? new URL(projectUrl).hostname.split('.')[0] : '')
  || import.meta.env.VITE_PROJECT_ID?.trim()
  || 'yogurtmind';
const persistenceKey = `yogurtmind_auth_persistence_${projectId}`;
const authStorageKey = `sb-${projectId}-auth-token`;

function readPersistence() {
  const raw = localStorage.getItem(persistenceKey) || sessionStorage.getItem(persistenceKey);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (error) {
    console.warn('No se pudo leer la preferencia de sesión de Supabase:', error);
    return null;
  }
}

const authStorage = {
  getItem(key) {
    const persistence = readPersistence();
    if (persistence?.storage === 'local' && persistence.expiresAt <= Date.now()) {
      localStorage.removeItem(key);
      localStorage.removeItem(persistenceKey);
      return null;
    }

    const storage = persistence?.storage === 'session' ? sessionStorage : localStorage;
    return storage.getItem(key) || (persistence ? null : sessionStorage.getItem(key));
  },
  setItem(key, value) {
    const persistence = readPersistence();
    const storage = persistence?.storage === 'session' ? sessionStorage : localStorage;
    const otherStorage = storage === localStorage ? sessionStorage : localStorage;
    storage.setItem(key, value);
    otherStorage.removeItem(key);
  },
  removeItem(key) {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    localStorage.removeItem(persistenceKey);
    sessionStorage.removeItem(persistenceKey);
  },
};

export const isSupabaseConfigured = Boolean(projectUrl && anonKey);

let supabaseClient;

export function getSupabaseClient() {
  if (!isSupabaseConfigured) {
    throw new Error('Configura VITE_PROJECT_URL y VITE_PROJECT_ANON_KEY para conectar Supabase.');
  }
  if (!supabaseClient) {
    supabaseClient = createClient(projectUrl, anonKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
        storage: authStorage,
        storageKey: authStorageKey,
      },
    });
  }
  return supabaseClient;
}

export function setAuthSessionPersistence(rememberForThirtyDays) {
  const persistence = rememberForThirtyDays
    ? { storage: 'local', expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 }
    : { storage: 'session', expiresAt: null };
  const targetStorage = rememberForThirtyDays ? localStorage : sessionStorage;
  const otherStorage = rememberForThirtyDays ? sessionStorage : localStorage;

  targetStorage.setItem(persistenceKey, JSON.stringify(persistence));
  otherStorage.removeItem(persistenceKey);
  targetStorage.removeItem(authStorageKey);
  otherStorage.removeItem(authStorageKey);
}
