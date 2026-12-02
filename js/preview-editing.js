/** Редактирование прямо в окне просмотра: события contenteditable. */
import { el } from './dom.js';
import { onPreviewInput } from './editor.js';
import { canConvertBack, htmlToMd, mdToHtml } from './markdown.js';
import { richActions } from './rich-actions.js';
import { TAB_CHAR, formatShortcut } from './keyboard.js';

const INLINE = new Set(['STRONG', 'B', 'EM', 'I', 'S', 'DEL', 'U', 'CODE', 'A']);

/** HTML выделения. cloneContents() не включает предков общего узла, поэтому жирный/курсив/ссылку возвращаем вручную. */
function selectionHtml(range) {
  const box = document.createElement('div');
  box.appendChild(range.cloneContents());
  for (let n = range.commonAncestorContainer; n && n !== el.preview; n = n.parentNode) {
    if (n.nodeType !== 1 || !INLINE.has(n.tagName)) continue; // блоки (абзац, заголовок) не оборачиваем
    const wrap = n.cloneNode(false);
    while (box.firstChild) wrap.appendChild(box.firstChild);
    box.appendChild(wrap);
  }
  return box.innerHTML;
}

/** Копирование и вырезание: в буфер идёт Markdown (в text/plain) и HTML выделенного фрагмента. */
function onCopy(e) {
  const sel = getSelection();
  if (!sel.rangeCount || sel.isCollapsed) return;
  const html = selectionHtml(sel.getRangeAt(0));
  e.clipboardData.setData('text/plain', htmlToMd(html));
  e.clipboardData.setData('text/html', html);
  e.preventDefault();
  if (e.type === 'cut') document.execCommand('delete');
}

/** Вставка: текст из буфера читается как Markdown, поэтому жирный, курсив и абзацы возвращаются. */
function onPaste(e) {
  e.preventDefault();
  const text = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\r\n?/g, '\n');
  const box = document.createElement('div');
  box.innerHTML = mdToHtml(text);
  box.querySelectorAll('input[type=checkbox]').forEach((c) => { c.disabled = false; });
  const blocks = [...box.children];

  if (!blocks.length) { document.execCommand('insertText', false, text); return; }

  // Одна строка: вставляем внутрь текущего абзаца, не разрывая его
  if (blocks.length === 1 && blocks[0].tagName === 'P') {
    document.execCommand('insertHTML', false, blocks[0].innerHTML.replace(/\n/g, '<br>'));
    return;
  }

  // Курсор в пустом абзаце (например, после вырезания): браузер вставит блоки на его место
  const sel = getSelection();
  let block = sel.anchorNode;
  while (block && block.parentNode !== el.preview) block = block.parentNode;
  const wasEmpty = sel.isCollapsed && block?.nodeType === 1 && !block.textContent.trim()
    && !block.querySelector('img, hr, input') ? block : null;

  document.execCommand('insertHTML', false, box.innerHTML);

  // Если от пустого абзаца всё же осталась пустая строка (и курсор не в ней), убираем её
  if (wasEmpty?.isConnected && !wasEmpty.textContent.trim() && !wasEmpty.contains(getSelection().anchorNode)) {
    wasEmpty.remove();
  }
}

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
  preview.addEventListener('copy', onCopy);
  preview.addEventListener('cut', onCopy);
  preview.addEventListener('paste', onPaste);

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
