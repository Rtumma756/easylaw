// EasyLaw store — browser localStorage, one key, versioned seed.
// No server, no keys. If the stored version does not match SEED_VERSION,
// the seed is rebuilt (demo data only, so nothing real is ever lost).
import { buildSeed, SEED_VERSION } from "./seed.js";

export const STORAGE_KEY = "easylaw-v1";

function hasStorage() {
  try { return typeof localStorage !== "undefined" && !!localStorage; } catch { return false; }
}

export function loadState() {
  if (hasStorage()) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === SEED_VERSION && Array.isArray(parsed.matters)) return parsed;
      }
    } catch { /* corrupt storage: fall through to a fresh seed */ }
  }
  const fresh = buildSeed();
  saveState(fresh);
  return fresh;
}

export function saveState(state) {
  if (!hasStorage()) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch { return false; }
}

export function resetState() {
  const fresh = buildSeed();
  saveState(fresh);
  return fresh;
}
