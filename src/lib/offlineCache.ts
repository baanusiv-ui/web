import type { CouponOffer, MenuItem, SiteSettings } from '../types';

const CACHE_KEY = 'paanagam_offline_snapshot_v1';

export interface OfflineSnapshot {
  settings: SiteSettings;
  menu: MenuItem[];
  offers: CouponOffer[];
  savedAt: string;
}

export function saveOfflineSnapshot(snapshot: OfflineSnapshot) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadOfflineSnapshot(): OfflineSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineSnapshot;
  } catch {
    return null;
  }
}
