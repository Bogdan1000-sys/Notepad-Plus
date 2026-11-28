/** Точка входа: подключает модули и кнопки шапки. */
import { el, $ } from './dom.js';
import { initEditor, setText } from './editor.js';
import { initView, initLeaveGuard } from './view.js';
import { initToolbar } from './toolbar.js';
import { initPreviewEditing } from './preview-editing.js';
import { initKeyboard } from './keyboard.js';
import { initFiles, openFile, save, saveAs, copyText, resetBinding } from './files.js';
import { initLineNumbers } from './line-numbers.js';
import { initEmptyState, closeFile } from './empty-state.js';
import { askNewFileType } from './new-dialog.js';
import { initLineHighlight } from './line-highlight.js';
import { initScrollSync } from './scroll-sync.js';
import { initPalette } from './palette.js';

async function newDocument() {
  const type = await askNewFileType();
  if (!type) return;
  if (el.editor.value.trim() && !confirm('Очистить документ? Несохранённый текст пропадёт.')) return;
  resetBinding();
  setText('', `untitled.${type}`);
  setTimeout(() => el.editor.focus()); // поле разблокируется чуть позже, после выхода из пустого состояния
}

function initHeader() {
  $('#open').addEventListener('click', openFile);
  $('#save').addEventListener('click', save);
  $('#saveas').addEventListener('click', saveAs);
  $('#copy').addEventListener('click', () => copyText(el.editor.value, 'Markdown скопирован'));
  $('#html').addEventListener('click', () => copyText(el.preview.innerHTML, 'HTML скопирован'));
  $('#new').addEventListener('click', newDocument);
  $('#close').addEventListener('click', closeFile);
}

initView();
initPalette();
initEditor();
initLineNumbers();
initToolbar();
initPreviewEditing();
initKeyboard();
initFiles();
initHeader();
initEmptyState();
initLineHighlight();
initScrollSync();
initLeaveGuard();