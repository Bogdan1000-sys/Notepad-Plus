/**
 * Работа с файлами. Где доступен File System Access API (Chromium),
 * Ctrl+S пишет в тот же файл; иначе файл скачивается.
 * Дескрипторы лежат в IndexedDB (handles.js), поэтому привязка переживает «Закрыть» и перезагрузку.
 */
import { el, toast } from './dom.js';
import { setText, persist, markSaved, getDocId } from './editor.js';
import { loadDocs, deleteDoc } from './storage.js';
import { lockDoc } from './locks.js';
import { putHandle, getHandle, deleteHandle, allHandles, pruneHandles, hashText } from './handles.js';
import { t, onLangChange } from './i18n.js';
import { openInTab, hasTab, activate } from './tabs.js';

const PICKER = {
  types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } }],
};

/** Дескриптор файла, к которому «привязан» редактор. */
let fileHandle = null;

/** lastModified файла на момент, когда мы его читали или писали (null — неизвестно). */
let diskMtime = null;

function showBinding() {
  el.bound.textContent = fileHandle ? t('file.bound', { name: fileHandle.name }) : '';
}

export function resetBinding() {
  fileHandle = null;
  diskMtime = null;
  showBinding();
}

export const getBinding = () => ({ handle: fileHandle, mtime: diskMtime });

export function setBinding(handle, mtime) {
  fileHandle = handle;
  diskMtime = mtime;
  showBinding();
}

/**
 * Привязывает редактор к файлу, сохранённому за записью из «Недавних», и подтягивает свежую версию с диска.
 * Если текст на диске отличается от записи:
 *  — файл менялся на диске, а в записи нет несохранённых правок: берём версию с диска;
 *  — менялись обе стороны: спрашиваем;
 *  — файл не менялся, правки только в записи: оставляем запись (она несохранённая, как и раньше).
 */
export async function bindStoredHandle(docId) {
  const stored = await getHandle(docId);
  fileHandle = stored?.handle?.kind === 'file' ? stored.handle : null;
  diskMtime = fileHandle ? stored.mtime : null;
  showBinding();
  if (fileHandle) await syncFromDisk(docId, stored);
}

async function syncFromDisk(docId, stored) {
  // Прочитать файл можно только с разрешением. Просим сразу на запись: тогда Ctrl+S больше не спросит
  if (!(await canWrite(fileHandle))) return;
  let file, diskText;
  try {
    file = await fileHandle.getFile();
    diskText = await file.text();
  } catch {
    return; // файл удалён или перемещён: остаётся копия из «Недавних»
  }

  const local = el.editor.value;
  const diskHash = hashText(diskText);
  const localHash = hashText(local);

  if (diskHash === localHash) { // уже одинаково
    diskMtime = file.lastModified;
    markSaved(local);
    putHandle(docId, fileHandle, diskMtime, diskHash);
    return;
  }

  // Для записей старого формата (без отпечатка) сравниваем время изменения
  const changedOnDisk = stored.hash !== null ? diskHash !== stored.hash : file.lastModified !== stored.mtime;
  if (!changedOnDisk) return; // файл такой, каким мы его оставили; правки только в записи

  const localEdited = stored.hash === null || localHash !== stored.hash;
  if (localEdited && !confirm(t('confirm.diskNewer', { name: fileHandle.name }))) return; // оставляем свою версию

  setText(diskText, el.name.value, docId);
  diskMtime = file.lastModified;
  markSaved(diskText);
  putHandle(docId, fileHandle, diskMtime, diskHash);
  toast(t('toast.pulled', { name: fileHandle.name }));
}

/** Файл удалён, перемещён или доступ потерян: забываем его, следующее сохранение спросит заново. */
function forgetHandle() {
  deleteHandle(getDocId());
  resetBinding();
}

function fileName() {
  let name = el.name.value.trim() || 'untitled.md';
  if (name.endsWith('.')) return name.replace(/\.+$/, ''); // «untitled.» — осознанно без расширения  
  if (!/\.[^.\s]+$/.test(name)) name += '.md'; // .md дописываем только имени без расширения
  return name;
}

/** Есть ли право записи; при необходимости браузер покажет запрос (нужен клик или клавиша пользователя). */
async function canWrite(handle) {
  const opts = { mode: 'readwrite' };
  try {
    if ((await handle.queryPermission(opts)) === 'granted') return true;
    return (await handle.requestPermission(opts)) === 'granted';
  } catch {
    return false;
  }
}

async function writeTo(handle) {
  const text = el.editor.value;
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
  markSaved(text);
  // Время изменения уже после нашей записи: с ним сверяемся перед следующим сохранением
  diskMtime = (await handle.getFile()).lastModified;
  putHandle(getDocId(), handle, diskMtime, hashText(text));
}

/** Запасной вариант: обычное скачивание. */
function download() {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([el.editor.value], { type: 'text/markdown;charset=utf-8' }));
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    markSaved();
    toast(t('toast.download'));
  } catch {
    toast(t('toast.downloadFail'));
  }
}

const sameFile = (a, b) => a.isSameEntry(b).catch(() => false);

/** id записи в «Недавних», которая уже относится к этому файлу, или undefined. */
async function findDocId(file, text, handle) {
  const docs = loadDocs();
  const handles = await allHandles();
  if (handle) {
    for (const [id, stored] of handles) {
      if (docs.some((d) => d.id === id) && (await sameFile(stored, handle))) return id;
    }
    return undefined;
  }
  // Без дескриптора файл не опознать: копией считаем запись с тем же именем и тем же текстом
  return docs.find((d) => !handles.has(d.id) && d.name === file.name && d.text === text)?.id;
}

/** Запоминает файл за текущей записью и убирает другие записи, указывающие на тот же файл. */
async function rememberHandle(handle) {
  const id = getDocId();
  for (const [otherId, stored] of await allHandles()) {
    if (otherId !== id && (await sameFile(stored, handle))) deleteDoc(otherId); // заодно удалит дескриптор
  }
}

/** Открывает прочитанный с диска файл во вкладке. Если он уже открыт или есть в «Недавних», продолжает ту же запись. */
async function openDisk(file, handle = null) {
  const text = await file.text();
  const id = await findDocId(file, text, handle);
  if (id && hasTab(id)) { activate(id); return; } // файл уже открыт в одной из вкладок
  if (id && !(await lockDoc(id))) { toast(t('recent.busy')); return; } // открыт в другом окне браузера
  await openInTab({ id, name: file.name, text, savedText: text, handle, mtime: handle ? file.lastModified : null });
  if (handle) putHandle(getDocId(), handle, file.lastModified, hashText(text));
  toast(t('toast.opened', { name: file.name }));
}

/** Открывает запись из «Недавних» во вкладке. Возвращает 'ok' | 'busy' | 'gone'. */
export async function openRecent(id) {
  if (hasTab(id)) { activate(id); return 'ok'; }
  const doc = loadDocs().find((d) => d.id === id);
  if (!doc) return 'gone';
  if (!(await lockDoc(id))) return 'busy';
  await openInTab({ id, name: doc.name, text: doc.text });
  await bindStoredHandle(id); // привязка к файлу и подтягивание с диска
  return 'ok';
}

export async function openFile() {
  if (!window.showOpenFilePicker) { el.fileInput.click(); return; }
  try {
    const [handle] = await showOpenFilePicker(PICKER);
    await openDisk(await handle.getFile(), handle);
  } catch (err) {
    if (err?.name === 'AbortError') return;
    el.fileInput.click();
  }
}

export async function saveAs() {
  if (!window.showSaveFilePicker) { download(); return; } // Firefox, Safari
  const name = fileName().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_'); // символы, запрещённые в именах файлов
  const ext = name.match(/\.[^.]+$/)?.[0].toLowerCase() ?? '';
  // Для своего расширения добавляем его в фильтр диалога, иначе браузер может подменить его на .md/.txt
  const types = !ext || /^\.(md|markdown|txt)$/.test(ext)
    ? PICKER.types
    : [{ description: ext.slice(1).toUpperCase(), accept: { 'text/plain': [ext] } }];

  let handle;
  try {
    handle = await showSaveFilePicker({ types, suggestedName: name, ...(fileHandle && { startIn: fileHandle }) });
  } catch (err) {
    if (err?.name === 'AbortError') return;
    console.error('showSaveFilePicker:', err);
    try {
      handle = await showSaveFilePicker(); // браузер не принял имя или расширение: пробуем без подсказок
    } catch (e) {
      if (e?.name === 'AbortError') return;
      console.error('showSaveFilePicker (без подсказок):', e);
      toast(t('toast.pickerFail'));
      download();
      return;
    }
  }

  try {
    await writeTo(handle);
    fileHandle = handle;
    el.name.value = handle.name;
    el.name.dispatchEvent(new Event('namechange'));
    showBinding();
    persist();
    await rememberHandle(handle);
    toast(t('toast.saved', { name: handle.name }));
  } catch (err) {
    console.error('saveAs write:', err);
    toast(t('toast.saveFail'));
  }
}

/** Файл не менялся на диске с тех пор, как мы его читали или писали (или менялся, но вы согласны перезаписать). */
async function safeToOverwrite(handle) {
  let file;
  try { file = await handle.getFile(); } catch { return true; } // файла нет: дальше разберётся writeTo
  if (diskMtime === null || file.lastModified === diskMtime) return true;
  if ((await file.text()) === el.editor.value) return true; // на диске уже ровно наш текст
  return confirm(t('confirm.external', { name: handle.name }));
}

/** Имя в поле отличается от имени привязанного файла: это новое имя, а не сохранение в тот же файл. */
const renamed = () => Boolean(fileHandle) && fileName() !== fileHandle.name;

export async function save() {
  if (fileHandle && !renamed()) {
    if (!(await canWrite(fileHandle))) { toast(t('toast.noAccess')); return; } // привязку не трогаем: спросим снова
    if (!(await safeToOverwrite(fileHandle))) { toast(t('toast.conflict')); return; }
    try {
      await writeTo(fileHandle);
      toast(t('toast.saved', { name: fileHandle.name }));
      return;
    } catch {
      forgetHandle();
    }
  }
  await saveAs();
}

export async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message);
  } catch {
    toast(t('toast.copyFail'));
  }
}

async function loadFile(file, handle = null) {
  if (!file) return;
  try {
    await openDisk(file, handle);
  } catch {
    toast(t('toast.readFail'));
  }
}

/** Выбор файла через <input> и перетаскивание в окно. */
export function initFiles() {
  onLangChange(showBinding);
  pruneHandles(new Set(loadDocs().map((d) => d.id))); // дескрипторы записей, которых уже нет в «Недавних»

  el.fileInput.addEventListener('change', (e) => {
    loadFile(e.target.files[0]);
    e.target.value = '';
  });

  ['dragenter', 'dragover'].forEach((type) => document.addEventListener(type, (e) => {
    e.preventDefault();
    el.main.classList.add('drop');
  }));

  ['dragleave', 'drop'].forEach((type) => document.addEventListener(type, (e) => {
    e.preventDefault();
    if (type === 'drop' || e.target === document || !e.relatedTarget) el.main.classList.remove('drop');
  }));

  document.addEventListener('drop', async (e) => {
    const dt = e.dataTransfer;
    if (!dt) return;
    const file = dt.files[0];
    // getAsFileSystemHandle нужно вызвать до первого await
    const pending = dt.items?.[0]?.getAsFileSystemHandle?.() ?? null;
    let handle = null;
    try { handle = pending ? await pending : null; } catch { /* ignore */ }
    loadFile(file, handle?.kind === 'file' ? handle : null);
  });
}