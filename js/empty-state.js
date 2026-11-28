/** Пустой редактор: ничего не открыто, доступны только «Новый» и «Открыть». */
import { el, $, $$ } from './dom.js';
import { loadDoc } from './storage.js';
import { restoreLast, flushPending, updateTitle } from './editor.js';
import { resetBinding } from './files.js';
import { canConvertBack } from './markdown.js';

const ALWAYS_ENABLED = new Set(['open', 'new', 'theme', 'palette']);
const EMPTY_NAME = 'untitled.txt';

export const isEmpty = () => document.body.dataset.screen === 'empty';

/** Кнопка «Восстановить»: имя последнего сохранённого файла или «нет сохранённого». */
function refreshRestore() {
  const doc = loadDoc();
  $('#restore').disabled = !doc;
  $('#restoreName').textContent = doc ? doc.name : 'нет сохранённого';
}

/** Блокирует или разблокирует интерфейс по текущему состоянию. */
function applyLock() {
  const empty = isEmpty();
  $$('header button, .tb button').forEach((b) => {
    b.disabled = empty && !ALWAYS_ENABLED.has(b.id);
  });
  el.name.disabled = empty;
  el.editor.disabled = empty;
  el.preview.contentEditable = String(!empty && canConvertBack);
}

/** Показывает пустой редактор (текст не трогает автосохранение). */
export function showEmpty() {
  document.body.dataset.screen = 'empty';
  resetBinding();
  el.editor.value = '';
  el.preview.innerHTML = '';
  el.name.value = EMPTY_NAME;
  el.pos.textContent = '';
  el.stats.textContent = '';
  el.state.textContent = '';
  el.editor.dispatchEvent(new Event('textset'));
  updateTitle();
  refreshRestore();
}

/** «Закрыть»: сохраняет автосохранение и возвращает пустой редактор. */
export function closeFile() {
  flushPending(); // first, so a pending edit from the preview counts when checking for emptiness
  if (el.editor.value.trim() &&
      !confirm('Закрыть файл? Несохранённые на диск изменения останутся только в автосохранении браузера.')) return;
  showEmpty();
}

export function initEmptyState() {
  // setText() снимает data-screen, когда загружается документ, а мы реагируем на смену атрибута
  new MutationObserver(applyLock).observe(document.body, {
    attributes: true,
    attributeFilter: ['data-screen'],
  });
  $('#restore').addEventListener('click', restoreLast);
  applyLock();
  refreshRestore();
  updateTitle();
}