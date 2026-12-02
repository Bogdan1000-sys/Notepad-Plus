/** Безопасная обёртка над localStorage и сохранение документа. */
import { KEYS } from './config.js';
import { deleteHandle } from './handles.js';

export const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  },
  remove(key) {
    try { localStorage.removeItem(key); return true; } catch { return false; }
  },
};

const MAX_RECENT = 30; // открытые вкладки тоже живут в «Недавних», 10 записей им не хватит

export const newDocId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** @returns {{id: string, text: string, name: string, ts: number}[]} новые сверху */
export function loadDocs() {
  try {
    const list = JSON.parse(store.get(KEYS.docs));
    if (!Array.isArray(list)) return [];
    return list.filter((d) => d && typeof d.id === 'string' && typeof d.text === 'string' && d.text.trim());
  } catch {
    return [];
  }
}

/** Обновляет запись документа и поднимает её наверх. При нехватке места выбрасывает самые старые. */
export function saveDoc({ id, text, name }) {
  const list = [{ id, text, name, ts: Date.now() }, ...loadDocs().filter((d) => d.id !== id)].slice(0, MAX_RECENT);
  while (!store.set(KEYS.docs, JSON.stringify(list))) {
    if (list.length <= 1) return false;
    list.pop();
  }
  return true;
}

export function deleteDoc(id) {
  deleteHandle(id);
  return store.set(KEYS.docs, JSON.stringify(loadDocs().filter((d) => d.id !== id)));
}

/** Разовый перенос старого автосохранения (один документ) в список. */
(function migrateOldDoc() {
  try {
    const old = JSON.parse(store.get(KEYS.doc));
    if (old && typeof old.text === 'string' && old.text.trim()) {
      saveDoc({ id: newDocId(), text: old.text, name: old.name || 'untitled.md' });
    }
  } catch { /* ignore */ }
  store.remove(KEYS.doc);
})();

/** Записи с одинаковым именем и текстом — копии одного документа. Остаётся самая новая. */
(function dedupeDocs() {
  const all = loadDocs();
  const seen = new Set();
  const unique = all.filter((d) => {
    const key = `${d.name}\u0000${d.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (unique.length !== all.length) store.set(KEYS.docs, JSON.stringify(unique));
})();