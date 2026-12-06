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
        if (parsed && parsed.version === SEED_VERSION && Array.isArray(parsed.matters)) {
          // Round 6: custom categories are {name, rate} objects now; older
          // stored state holds plain strings (rate unknown → 0, deletable
          // and re-addable with a rate from Manage categories).
          if (Array.isArray(parsed.customCategories)) {
            const seen = new Set();
            parsed.customCategories = parsed.customCategories.map((c) =>
              typeof c === "object" && c ? { name: String(c.name || ""), rate: Number(c.rate) || 0 } : { name: String(c), rate: 0 })
              .filter((c) => c.name && !seen.has(c.name) && seen.add(c.name));
          }
          return parsed;
        }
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
