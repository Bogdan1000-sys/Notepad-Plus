/**
 * Работа с файлами. Где доступен File System Access API (Chromium),
 * Ctrl+S пишет в тот же файл; иначе файл скачивается.
 */
import { el, toast } from './dom.js';
import { setText, persist, markSaved } from './editor.js';
import { t, onLangChange } from './i18n.js';

const PICKER = {
  types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } }],
};

/** Дескриптор файла, к которому «привязан» редактор. */
let fileHandle = null;

function showBinding() {
  el.bound.textContent = fileHandle ? t('file.bound', { name: fileHandle.name }) : '';
}

export function resetBinding() {
  fileHandle = null;
  showBinding();
}

function fileName() {
  let name = el.name.value.trim() || 'untitled.md';
  if (!/\.(md|markdown|txt)$/i.test(name)) name += '.md';
  return name;
}

async function writeTo(handle) {
  const text = el.editor.value;
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
  markSaved(text);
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

export async function openFile() {
  if (!window.showOpenFilePicker) { el.fileInput.click(); return; }
  try {
    const [handle] = await showOpenFilePicker(PICKER);
    const file = await handle.getFile();
    fileHandle = handle;
    setText(await file.text(), file.name);
    markSaved();
    showBinding();
    toast(t('toast.opened', { name: file.name }));
  } catch (err) {
    if (err?.name === 'AbortError') return;
    el.fileInput.click();
  }
}

export async function saveAs() {
  if (!window.showSaveFilePicker) { download(); return; }
  try {
    const handle = await showSaveFilePicker({ ...PICKER, suggestedName: fileName() });
    await writeTo(handle);
    fileHandle = handle;
    el.name.value = handle.name;
    showBinding();
    persist();
    toast(t('toast.saved', { name: handle.name }));
  } catch (err) {
    if (err?.name === 'AbortError') return;
    download();
  }
}

export async function save() {
  if (fileHandle) {
    try {
      await writeTo(fileHandle);
      toast(t('toast.saved', { name: fileHandle.name }));
      return;
    } catch {
      resetBinding(); // доступ потерян — спросим заново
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

function loadFile(file, handle = null) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    fileHandle = handle;
    setText(String(reader.result), file.name);
    markSaved();
    showBinding();
    toast(t('toast.opened', { name: file.name }));
  };
  reader.onerror = () => toast(t('toast.readFail'));
  reader.readAsText(file);
}

/** Выбор файла через <input> и перетаскивание в окно. */
export function initFiles() {
  onLangChange(showBinding);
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
