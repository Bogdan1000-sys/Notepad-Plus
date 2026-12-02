/** Один документ — одно окно браузера. Блокировки Web Locks снимаются сами, когда окно закрыто или упало. */
const PREFIX = 'mdedit:doc:';
const held = new Map();             // id → { release, request }: документы, открытые в этом окне
let releasing = Promise.resolve();  // промис только что снятой блокировки

/** Занимает документ. false — он уже открыт в другом окне. Без поддержки Web Locks не блокирует. */
export function lockDoc(id) {
  if (held.has(id) || !navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    const req = navigator.locks.request(PREFIX + id, { ifAvailable: true }, (lock) => {
      if (!lock) { resolve(false); return; }
      const entry = { request: req };
      held.set(id, entry);
      resolve(true);
      return new Promise((r) => { entry.release = r; }); // держим, пока не вызовут unlockDoc(id)
    }).catch(() => resolve(true));
  });
}

/** Освобождает документ этого окна. */
export function unlockDoc(id) {
  const entry = held.get(id);
  if (!entry) return;
  entry.release();
  releasing = entry.request;
  held.delete(id);
}

/** id документов, открытых в других окнах. */
export async function lockedByOthers() {
  if (!navigator.locks) return new Set();
  try {
    await releasing; // только что закрытый документ не должен мигнуть как «занятый»
    const { held: all } = await navigator.locks.query();
    return new Set(
      all.filter((l) => l.name.startsWith(PREFIX)).map((l) => l.name.slice(PREFIX.length)).filter((id) => !held.has(id)),
    );
  } catch {
    return new Set();
  }
}