/** Точка входа: подключает модули и кнопки шапки. */
import { el, $ } from './dom.js';
import { initEditor, setText, isDirty } from './editor.js';
import { initView, initLeaveGuard } from './view.js';
import { initToolbar } from './toolbar.js';
import { initPreviewEditing } from './preview-editing.js';
import { initKeyboard } from './keyboard.js';
import { initFiles, openFile, save, saveAs, copyText, resetBinding, getBinding, setBinding } from './files.js';
import { initLineNumbers } from './line-numbers.js';
import { initEmptyState, closeFile, eraseFile, showEmpty } from './empty-state.js';
import { askNewFileType } from './new-dialog.js';
import { initLineHighlight } from './line-highlight.js';
import { initScrollSync } from './scroll-sync.js';
import { initPalette } from './palette.js';
import { t, initI18n } from './i18n.js';
import { initLanguage } from './language.js';
import { initMarks } from './marks.js';
import { initMulticursor } from './multicursor.js';
import { initFind } from './find.js';
import { initTabs, openInTab } from './tabs.js';

async function newDocument() {
  const type = await askNewFileType();
  if (!type) return;
  await openInTab({ name: `untitled.${type}`, text: '' });
  setTimeout(() => el.editor.focus());
}

function initHeader() {
  $('#open').addEventListener('click', openFile);
  $('#save').addEventListener('click', save);
  $('#saveas').addEventListener('click', saveAs);
  $('#copy').addEventListener('click', () => copyText(el.editor.value, t('toast.mdCopied')));
  $('#html').addEventListener('click', () => copyText(el.preview.innerHTML, t('toast.htmlCopied')));
  $('#new').addEventListener('click', newDocument);
  $('#close').addEventListener('click', closeFile);
  $('#erase').addEventListener('click', eraseFile);
}

initI18n()
initView();
initPalette();
initLanguage()
initEditor();
initLineNumbers();
initToolbar();
initPreviewEditing();
initKeyboard();
initFiles();
initHeader();
initEmptyState();
initTabs({ onEmpty: showEmpty, getBinding, setBinding });
initLineHighlight();
initMarks();
initMulticursor();
initFind();
initScrollSync();
initLeaveGuard();