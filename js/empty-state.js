/** Пустой редактор: ничего не открыто, доступны только «Новый» и «Открыть». */
import { el, $, $$ } from './dom.js';
import { loadDoc, clearDoc } from './storage.js';
import { restoreLast, flushPending, updateTitle, isDirty, discardPending } from './editor.js';
import { resetBinding } from './files.js';
import { canConvertBack } from './markdown.js';
import { t, onLangChange } from './i18n.js';

const ALWAYS_ENABLED = new Set(['open', 'new', 'theme', 'palette', 'lang']);
const EMPTY_NAME = 'untitled.txt';

export const isEmpty = () => document.body.dataset.screen === 'empty';

/** Кнопка «Восстановить»: имя последнего сохранённого файла или «нет сохранённого». */
function refreshRestore() {
  const doc = loadDoc();
  $('#restore').disabled = !doc;
  $('#restoreName').textContent = doc ? doc.name : t('restore.none');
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
  flushPending(); // first, so a pending edit from the preview counts when checking for changes
  if (isDirty() &&
      !confirm(t('confirm.close'))) return;
  showEmpty();
}

/** «Стереть»: удаляет автосохранённую копию и возвращает пустой редактор. */
export function eraseFile() {
  if (!confirm(t('confirm.erase'))) return;
  discardPending();
  clearDoc();
  showEmpty(); // refreshRestore() внутри: «Восстановить» станет неактивной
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
  onLangChange(refreshRestore);
  updateTitle();
}