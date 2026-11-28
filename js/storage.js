/** Безопасная обёртка над localStorage и сохранение документа. */
import { KEYS } from './config.js';

export const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  },
};

/** @returns {{text: string, name: string} | null} */
export function loadDoc() {
  try {
    const doc = JSON.parse(store.get(KEYS.doc));
    return doc && typeof doc.text === 'string' ? doc : null;
  } catch {
    return null;
  }
}

export function saveDoc(doc) {
  return store.set(KEYS.doc, JSON.stringify(doc));
}
