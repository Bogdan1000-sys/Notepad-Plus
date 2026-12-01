/** Пустой редактор: ничего не открыто, доступны только «Новый» и «Открыть». */
import { el, $, $$, esc, toast } from './dom.js';
import { loadDocs, deleteDoc } from './storage.js';
import { restoreDoc, getDocId, flushPending, updateTitle, isDirty, discardPending } from './editor.js';
import { lockedByOthers, unlockDoc } from './locks.js';
import { resetBinding, bindStoredHandle } from './files.js';
import { canConvertBack } from './markdown.js';
import { t, onLangChange, getLang } from './i18n.js';
import { withCover } from './cover.js';

const ALWAYS_ENABLED = new Set(['open', 'new', 'theme', 'palette', 'lang']);
const EMPTY_NAME = '';

export const isEmpty = () => document.body.dataset.screen === 'empty';

let lastSig = '';

/** Список «Недавние». Документы, открытые в других вкладках, затемнены и недоступны. */
async function renderRecent() {
  const docs = loadDocs();
  const busy = await lockedByOthers();
  const sig = getLang() + docs.map((d) => d.id + d.ts + (busy.has(d.id) ? '!' : '')).join('|');
  if (sig === lastSig) return; // ничего не изменилось — не трогаем DOM, чтобы не сбить клик
  lastSig = sig;
  const fmt = { dateStyle: 'short', timeStyle: 'short' };
  $('#recentEmpty').hidden = docs.length > 0;
  $('#recentList').innerHTML = docs.map((d) => {
    const off = busy.has(d.id) ? ' disabled' : '';
    return `
    <li>
      <button class="recent-open" data-id="${d.id}"${off}>
        <span class="recent-name">${esc(d.name)}</span>
        <span class="recent-meta">${off ? esc(t('recent.busy')) : new Date(d.ts).toLocaleString(getLang(), fmt)}</span>
      </button>
      <button class="recent-del" data-id="${d.id}" title="${esc(t('recent.del'))}"${off}>×</button>
    </li>`;
  }).join('');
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
  el.name.dispatchEvent(new Event('namechange'));
  el.pos.textContent = '';
  el.stats.textContent = '';
  el.state.textContent = '';
  el.editor.dispatchEvent(new Event('textset'));
  updateTitle();
  unlockDoc();
  renderRecent();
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
  deleteDoc(getDocId());
  showEmpty(); // renderRecent() внутри: «Восстановить» станет неактивной
}

export function initEmptyState() {
  // setText() снимает data-screen, когда загружается документ, а мы реагируем на смену атрибута
  new MutationObserver(applyLock).observe(document.body, {
    attributes: true,
    attributeFilter: ['data-screen'],
  });
  
  $('#recentList').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-id]');
    if (!btn) return;
    
    if (!btn.classList.contains('recent-del')) {
      const id = btn.dataset.id;
      withCover(async () => {
        const r = await restoreDoc(id);
        if (r === 'ok') await bindStoredHandle(id); // привязка к файлу и подтягивание с диска
        return r;
      }).then((r) => {
        if (r === 'busy') toast(t('recent.busy'));
        if (r !== 'ok') renderRecent();
      });
      return;
    }

    if (!confirm(t('confirm.recentDel'))) return;
    deleteDoc(btn.dataset.id);
    renderRecent();
  });

  // другие вкладки могут открыть или закрыть документ в любой момент
  setInterval(() => { if (isEmpty() && !document.hidden) renderRecent(); }, 2000);
  window.addEventListener('focus', () => { if (isEmpty()) renderRecent(); });

  applyLock();
  renderRecent();
  onLangChange(renderRecent);
  updateTitle();
}