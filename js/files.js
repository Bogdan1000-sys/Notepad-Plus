/**
 * Работа с файлами. Где доступен File System Access API (Chromium),
 * Ctrl+S пишет в тот же файл; иначе файл скачивается.
 */
import { el, toast } from './dom.js';
import { setText, persist } from './editor.js';

const PICKER = {
  types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } }],
};

/** Дескриптор файла, к которому «привязан» редактор. */
let fileHandle = null;

function showBinding() {
  el.bound.textContent = fileHandle ? `Файл: ${fileHandle.name}` : '';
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
  const writable = await handle.createWritable();
  await writable.write(el.editor.value);
  await writable.close();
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
    toast('Файл отправлен на скачивание');
  } catch {
    toast('Не удалось скачать — используйте «Копировать»');
  }
}

export async function openFile() {
  if (!window.showOpenFilePicker) { el.fileInput.click(); return; }
  try {
    const [handle] = await showOpenFilePicker(PICKER);
    const file = await handle.getFile();
    fileHandle = handle;
    setText(await file.text(), file.name);
    showBinding();
    toast(`Открыто: ${file.name}`);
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
    toast(`Сохранено: ${handle.name}`);
  } catch (err) {
    if (err?.name === 'AbortError') return;
    download();
  }
}

export async function save() {
  if (fileHandle) {
    try {
      await writeTo(fileHandle);
      toast(`Сохранено: ${fileHandle.name}`);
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
    toast('Копирование недоступно');
  }
}

function loadFile(file, handle = null) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    fileHandle = handle;
    setText(String(reader.result), file.name);
    showBinding();
    toast(`Открыто: ${file.name}`);
  };
  reader.onerror = () => toast('Не удалось прочитать файл');
  reader.readAsText(file);
}

/** Выбор файла через <input> и перетаскивание в окно. */
export function initFiles() {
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
