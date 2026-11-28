/** Панель форматирования: выбирает, в какую панель применить действие. */
import { el } from './dom.js';
import { textActions } from './text-actions.js';
import { richActions } from './rich-actions.js';
import { onPreviewInput } from './editor.js';
import { canConvertBack } from './markdown.js';

let focused = 'editor';

/** Действие идёт в окно просмотра, если оно видно и именно там курсор. */
function targetsPreview() {
  const view = document.body.dataset.view;
  return canConvertBack && (view === 'view' || (view === 'split' && focused === 'preview'));
}

export function initToolbar() {
  el.editor.addEventListener('focus', () => { focused = 'editor'; });
  el.preview.addEventListener('focus', () => { focused = 'preview'; });

  // Кнопки не должны забирать фокус и сбрасывать выделение
  el.toolbar.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) e.preventDefault();
  });

  el.toolbar.addEventListener('click', (e) => {
    const button = e.target.closest('button[data-a]');
    if (!button) return;
    const action = button.dataset.a;
    if (targetsPreview()) {
      richActions[action]();
      onPreviewInput();
    } else {
      textActions[action]();
    }
  });
}
