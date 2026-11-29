/**
 * Дескрипторы файлов (FileSystemFileHandle) для записей из «Недавних».
 * В localStorage их не положить (он хранит только строки), поэтому IndexedDB.
 * Если IndexedDB недоступна (приватный режим и т. п.), всё работает как раньше, просто без запоминания файла.
 */
const DB_NAME = 'notepad-plus';
const STORE = 'handles';

let dbPromise;
function openDb() {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

/** Выполняет одну операцию в транзакции; при любой ошибке возвращает undefined. */
async function run(mode, operation) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = operation(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } catch {
    return undefined;
  }
}

/** Запись бывает старого формата (голый дескриптор). Приводим к виду { handle, mtime, hash }. */
const unwrap = (value) => {
  if (!value) return undefined;
  if (!value.handle) return { handle: value, mtime: null, hash: null };
  return { handle: value.handle, mtime: value.mtime ?? null, hash: value.hash ?? null };
};

/** Короткий отпечаток текста: по нему узнаём, менялся ли файл, без хранения самого текста. */
export function hashText(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${text.length}:${h}`;
}

/** hash — отпечаток текста, который в последний раз точно лежал на диске. */
export const putHandle = (id, handle, mtime = null, hash = null) =>
  run('readwrite', (s) => s.put({ handle, mtime, hash }, id));

/** @returns {Promise<{handle: FileSystemFileHandle, mtime: number | null, hash: string | null} | undefined>} */
export const getHandle = async (id) => unwrap(await run('readonly', (s) => s.get(id)));

export const deleteHandle = (id) => run('readwrite', (s) => s.delete(id));

/** @returns {Promise<Map<string, FileSystemFileHandle>>} id записи → дескриптор */
export async function allHandles() {
  const keys = (await run('readonly', (s) => s.getAllKeys())) || [];
  const values = (await run('readonly', (s) => s.getAll())) || [];
  return new Map(keys.map((key, i) => [key, unwrap(values[i])?.handle]));
}

/** Удаляет дескрипторы записей, которых больше нет в «Недавних». */
export async function pruneHandles(keepIds) {
  const keys = (await run('readonly', (s) => s.getAllKeys())) || [];
  for (const id of keys) if (!keepIds.has(id)) await deleteHandle(id);
}