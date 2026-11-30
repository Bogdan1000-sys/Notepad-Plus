/** Редактирование прямо в окне просмотра: события contenteditable. */
import { el } from './dom.js';
import { onPreviewInput } from './editor.js';
import { canConvertBack } from './markdown.js';
import { richActions } from './rich-actions.js';
import { TAB_CHAR, formatShortcut } from './keyboard.js';

export function initPreviewEditing() {
  const { preview } = el;

  // Без Turndown вернуть HTML в Markdown нельзя — просмотр остаётся только для чтения.
  if (!canConvertBack) {
    preview.contentEditable = 'false';
    return;
  }

  try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* ignore */ }

  preview.addEventListener('input', onPreviewInput);

  // Линия нередактируемая: курсор не раздваивается «до/после» неё
  const lockHr = () => preview.querySelectorAll('hr:not([contenteditable])')
    .forEach((hr) => hr.setAttribute('contenteditable', 'false'));
  new MutationObserver(lockHr).observe(preview, { childList: true });
  lockHr();

  preview.addEventListener('click', (e) => {
    if (e.target.matches('input[type=checkbox]')) onPreviewInput();
    const link = e.target.closest('a');
    if (link && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      window.open(link.href, '_blank', 'noopener');
    }
  });

  // Вставляем только простой текст, без чужого форматирования
  preview.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text/plain');
    document.execCommand('insertText', false, text);
  });

  preview.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      document.execCommand('insertText', false, TAB_CHAR);
      return;
    }

    const fmt = formatShortcut(e);
    if (fmt) {
      e.preventDefault();
      richActions[fmt]();
      onPreviewInput();
      return;
    }

    const isLink = (e.ctrlKey || e.metaKey) && !e.shiftKey && ['k', 'л'].includes(e.key.toLowerCase());
    if (isLink) {
      e.preventDefault();
      richActions.link();
      onPreviewInput();
    }
  });
}
