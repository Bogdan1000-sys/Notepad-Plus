/** Состояние документа: рендер просмотра, статистика, автосохранение, синхронизация панелей. */
import { el } from './dom.js';
import { mdToHtml, htmlToMd, canConvertBack, tagBlocks, wrapLooseNodes } from './markdown.js';
import { loadDocs, saveDoc, newDocId } from './storage.js';
import { lockDoc } from './locks.js';
import { t, onLangChange } from './i18n.js';

const DELAY = { render: 60, sync: 150, save: 400 };
let renderTimer, syncTimer, saveTimer;
let savedText = '';
let docId = newDocId();
export const getDocId = () => docId;

/** Перерисовывает окно просмотра из текста редактора. */
export function renderPreview() {
  el.preview.innerHTML = mdToHtml(el.editor.value);
  el.preview.querySelectorAll('a').forEach((a) => {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  });
  el.preview.querySelectorAll('input[type=checkbox]').forEach((c) => { c.disabled = false; });
  tagBlocks(el.preview, el.editor.value);
}

export function updateStats() {
  const text = el.editor.value;
  const words = (text.trim().match(/\S+/g) || []).length;
  const minutes = Math.max(1, Math.round(words / 200));
  el.stats.textContent = t('stats', { words, chars: text.length, lines: text.split('\n').length, min: minutes });
}

export function updateCursor() {
  const lines = el.editor.value.slice(0, el.editor.selectionStart).split('\n');
  el.pos.textContent = t('pos', { line: lines.length, col: lines[lines.length - 1].length + 1 });
}

/** Есть ли изменения, не записанные на диск. Пустой документ не считается изменённым. */
export const isDirty = () => el.editor.value.trim() !== '' && el.editor.value !== savedText;

/** Запоминает текст как сохранённый на диск. */
export function markSaved(text = el.editor.value) {
  savedText = text;
  updateTitle();
}

const titleHooks = [];
/** Подписка на смену заголовка (имя, признак «изменён»): вкладки обновляют по ней свои подписи. */
export const onTitleChange = (fn) => titleHooks.push(fn);
export const getSavedText = () => savedText;

/** Заголовок вкладки = имя файла; «•» впереди, если есть несохранённые изменения. */
export function updateTitle() {
  titleHooks.forEach((fn) => fn());
  if (document.body.dataset.screen === 'empty') { // ничего не открыто: заголовок без имени файла
    document.title = 'Notepad+';
    return;
  }

  const name = el.name.value.trim() || 'untitled.md';
  document.title = `${isDirty() ? '• ' : ''}${name} — Notepad+`;
}

/** Откладывает сохранение в localStorage и показывает статус. */
export function persist() {
  updateTitle();
  el.state.textContent = 'Сохраняется…';
  el.state.className = '';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!el.editor.value.trim()) {
      el.state.textContent = 'Пусто';
      el.state.className = '';
      return;
    }
    const ok = saveDoc({ id: docId, text: el.editor.value, name: el.name.value });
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
  wrapLooseNodes(el.preview);
  el.editor.value = htmlToMd(el.preview.innerHTML);
  el.editor.scrollTop = top;
  tagBlocks(el.preview, el.editor.value);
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

/** Отменяет все отложенные действия (рендер, синхронизацию, автосохранение). */
export function discardPending() {
  clearTimeout(renderTimer);
  clearTimeout(syncTimer);
  clearTimeout(saveTimer);
  syncTimer = 0;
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
  if (el.editor.value.trim()) saveDoc({ id: docId, text: el.editor.value, name: el.name.value });
}

/** Заменяет весь документ. */
export function setText(text, name, id) {
  docId = id || newDocId(); // новый документ — новая запись; восстановленный продолжает свою
  lockDoc(docId); // новый id всегда свободен; восстановленный уже занят этой вкладкой
  document.body.removeAttribute('data-screen');
  savedText = ''; // новый документ ещё не записан на диск; файлы с диска пометит markSaved()
  el.editor.value = text;
  el.editor.dispatchEvent(new Event('textset'));
  if (name) el.name.value = name;
  el.name.dispatchEvent(new Event('namechange'));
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
  onLangChange(() => {
    updateTitle();
    if (document.body.dataset.screen !== 'empty') { updateStats(); updateCursor(); }
  });
}

/** Открывает документ из «Недавних». Возвращает 'ok' | 'busy' (открыт в другой вкладке) | 'gone' (удалён). */
export async function restoreDoc(id) {
  const doc = loadDocs().find((d) => d.id === id);
  if (!doc) return 'gone';
  if (!(await lockDoc(id))) return 'busy';
  setText(doc.text, doc.name, doc.id);
  return 'ok';
}