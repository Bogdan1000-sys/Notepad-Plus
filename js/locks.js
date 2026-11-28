/** Один документ — одна вкладка. Блокировки Web Locks снимаются сами, когда вкладка закрыта или упала. */
const PREFIX = 'mdedit:doc:';
let held = null;                    // id документа, который держит эта вкладка
let release = null;                 // функция, снимающая блокировку
let request = null;                 // промис блокировки: завершается, когда она реально снята
let releasing = Promise.resolve();  // то же, для только что снятой

/** Занимает документ. false — он уже открыт в другой вкладке. Без поддержки Web Locks не блокирует. */
export function lockDoc(id) {
  if (id === held || !navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    const req = navigator.locks.request(PREFIX + id, { ifAvailable: true }, (lock) => {
      if (!lock) { resolve(false); return; }
      unlockDoc(); // прежний документ этой вкладки освобождаем
      held = id;
      request = req;
      resolve(true);
      return new Promise((r) => { release = r; }); // держим, пока не вызовут unlockDoc()
    }).catch(() => resolve(true));
  });
}

/** Освобождает документ этой вкладки. */
export function unlockDoc() {
  if (!release) return;
  release();
  releasing = request;
  held = release = request = null;
}

/** id документов, открытых в других вкладках. */
export async function lockedByOthers() {
  if (!navigator.locks) return new Set();
  try {
    await releasing; // только что закрытый документ не должен мигнуть как «занятый»
    const { held: all } = await navigator.locks.query();
    return new Set(
      all.filter((l) => l.name.startsWith(PREFIX)).map((l) => l.name.slice(PREFIX.length)).filter((id) => id !== held),
    );
  } catch {
    return new Set();
  }
}