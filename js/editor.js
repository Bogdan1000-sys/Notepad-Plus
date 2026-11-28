/** Состояние документа: рендер просмотра, статистика, автосохранение, синхронизация панелей. */
import { el } from './dom.js';
import { mdToHtml, htmlToMd, canConvertBack } from './markdown.js';
import { loadDoc, saveDoc } from './storage.js';

const DELAY = { render: 60, sync: 150, save: 400 };
let renderTimer, syncTimer, saveTimer;

/** Перерисовывает окно просмотра из текста редактора. */
export function renderPreview() {
  el.preview.innerHTML = mdToHtml(el.editor.value);
  el.preview.querySelectorAll('a').forEach((a) => {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  });
  el.preview.querySelectorAll('input[type=checkbox]').forEach((c) => { c.disabled = false; });
}

export function updateStats() {
  const text = el.editor.value;
  const words = (text.trim().match(/\S+/g) || []).length;
  const minutes = Math.max(1, Math.round(words / 200));
  el.stats.textContent =
    `${words} слов · ${text.length} символов · ${text.split('\n').length} строк · ~${minutes} мин чтения`;
}

export function updateCursor() {
  const lines = el.editor.value.slice(0, el.editor.selectionStart).split('\n');
  el.pos.textContent = `Стр ${lines.length}, Ст ${lines[lines.length - 1].length + 1}`;
}

/** Заголовок вкладки = имя текущего файла. */
export function updateTitle() {
  const name = el.name.value.trim() || 'untitled.md';
  document.title = `${name} — Notepad+`;
}

/** Откладывает сохранение в localStorage и показывает статус. */
export function persist() {
  updateTitle();
  el.state.textContent = 'Сохраняется…';
  el.state.className = '';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const ok = saveDoc({ text: el.editor.value, name: el.name.value });
    el.state.textContent = ok ? 'Сохранено в браузере' : 'Автосохранение недоступно';
    el.state.className = ok ? 'ok' : '';
  }, DELAY.save);
}

/** Вызывать после любого изменения текста в редакторе. */
export function onEditorInput() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderPreview, DELAY.render);
  updateStats();
  updateCursor();
  persist();
}

/** Вызывать после правки в окне просмотра: переносит изменения в Markdown. */
function syncFromPreview() {
  syncTimer = 0;
  const top = el.editor.scrollTop;
  el.editor.value = htmlToMd(el.preview.innerHTML);
  el.editor.scrollTop = top;
  el.editor.dispatchEvent(new Event('textset'));
  updateStats();
  persist();
}

/** Вызывать после правки в окне просмотра: переносит изменения в Markdown. */
export function onPreviewInput() {
  if (!canConvertBack) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncFromPreview, DELAY.sync);
}

/** Перед закрытием файла: доводит отложенную правку и сразу пишет автосохранение. */
export function flushPending() {
  clearTimeout(renderTimer);
  clearTimeout(saveTimer);
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncFromPreview();
    clearTimeout(saveTimer);
  }
  saveDoc({ text: el.editor.value, name: el.name.value });
}

/** Заменяет весь документ. */
export function setText(text, name) {
  document.body.removeAttribute('data-screen'); // любой загруженный документ закрывает стартовый экран
  el.editor.value = text;
  el.editor.dispatchEvent(new Event('textset'));
  if (name) el.name.value = name;
  renderPreview();
  updateStats();
  updateCursor();
  persist();
  el.editor.scrollTop = 0;
  el.previewScroll.scrollTop = 0;
}

/** Подписки самого редактора. */
export function initEditor() {
  el.editor.addEventListener('input', onEditorInput);
  ['keyup', 'click', 'select'].forEach((type) => el.editor.addEventListener(type, updateCursor));
  el.name.addEventListener('input', persist);
}

/** Восстанавливает последний автосохранённый документ. */
export function restoreLast() {
  const doc = loadDoc();
  if (doc) setText(doc.text, doc.name);
}
