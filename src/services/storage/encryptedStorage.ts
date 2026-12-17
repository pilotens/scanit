import type { EncryptedRecordStore, StoredRecord } from './types';

const records = new Map<string, string>();

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Safe web/demo fallback. It deliberately avoids browser persistence because
 * there is no OS-backed key store equivalent to SecureStore on the web.
 * Native bundles resolve encryptedStorage.native.ts instead.
 */
export const encryptedStorage: EncryptedRecordStore = {
  descriptor: {
    mode: 'memory-only',
    isPersistent: false,
    isEncrypted: false,
    label: 'Tillfälligt webbminne',
    description: 'Demohistoriken försvinner efter omladdning. Rörelsehistoriken och den senaste tekniska ljudtestfilen sparas separat i webbläsaren utan appkryptering. Råljud sparas bara om du exporterar det.',
  },
  async get<T>(key: string): Promise<T | null> {
    const value = records.get(key);
    return value ? clone(JSON.parse(value) as T) : null;
  },
  async set<T>(key: string, value: T): Promise<void> {
    records.set(key, JSON.stringify(clone(value)));
  },
  async list<T>(prefix: string): Promise<StoredRecord<T>[]> {
    return [...records.entries()]
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => ({ key, value: clone(JSON.parse(value) as T) }));
  },
  async remove(key: string): Promise<void> {
    records.delete(key);
  },
  async clear(): Promise<void> {
    records.clear();
    if (typeof window !== 'undefined') {
      const storage = window.localStorage;
      storage.removeItem('scanit-personal-signal-history-v1');
      storage.removeItem('scanit.latest.bench.v2');
      window.dispatchEvent(new Event('scanit-clear-history'));
    }
  },
};
