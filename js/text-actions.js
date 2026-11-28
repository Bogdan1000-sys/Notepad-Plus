/** Действия панели форматирования для Markdown-редактора (textarea). */
import { el } from './dom.js';
import { onEditorInput } from './editor.js';
import { t } from './i18n.js';

const ed = el.editor;
const BLOCK_MARK = /^(#{1,6}\s|[-*]\s(\[[ x]\]\s)?|\d+\.\s|>\s)/;

/** Заменяет [start, end) на text (с поддержкой отмены) и выделяет [selStart, selEnd). */
export function replaceRange(start, end, text, selStart, selEnd) {
  ed.focus();
  ed.setSelectionRange(start, end);
  let ok = false;
  try { ok = document.execCommand('insertText', false, text); } catch { /* ignore */ }
  if (!ok) ed.setRangeText(text, start, end, 'end');
  ed.setSelectionRange(selStart, selEnd);
  onEditorInput();
}

/** Границы строк, затронутых выделением. */
export function lineRange() {
  const v = ed.value;
  const start = v.lastIndexOf('\n', ed.selectionStart - 1) + 1;
  let end = v.indexOf('\n', ed.selectionEnd);
  if (end < 0) end = v.length;
  return [start, end];
}

/** Оборачивает выделение в before/after; повторный вызов снимает обёртку. */
function wrap(before, after, placeholder) {
  const s = ed.selectionStart, e = ed.selectionEnd;
  const sel = ed.value.slice(s, e);
  const hasWrap = ed.value.slice(s - before.length, s) === before && ed.value.slice(e, e + after.length) === after;
  if (sel && hasWrap) {
    replaceRange(s - before.length, e + after.length, sel, s - before.length, s - before.length + sel.length);
    return;
  }
  const text = sel || placeholder;
  replaceRange(s, e, before + text + after, s + before.length, s + before.length + text.length);
}

/** Применяет fn к массиву выделенных строк и заменяет их результатом. */
function mapLines(fn) {
  const [s, e] = lineRange();
  const result = fn(ed.value.slice(s, e).split('\n'));
  replaceRange(s, e, result, s, s + result.length);
}

function toggleLine(prefix) {
  mapLines((lines) => {
    const all = lines.every((l) => l.startsWith(prefix));
    return lines.map((l) => (all ? l.slice(prefix.length) : prefix + l.replace(BLOCK_MARK, ''))).join('\n');
  });
}

function insert(text, caretOffset = text.length) {
  const s = ed.selectionStart;
  replaceRange(s, ed.selectionEnd, text, s + caretOffset, s + caretOffset);
}

export const textActions = {
  bold: () => wrap('**', '**', t('ph.bold')),
  italic: () => wrap('*', '*', t('ph.italic')),
  strike: () => wrap('~~', '~~', t('ph.text')),
  code: () => wrap('`', '`', t('ph.code')),
  h1: () => toggleLine('# '),
  h2: () => toggleLine('## '),
  h3: () => toggleLine('### '),
  ul: () => toggleLine('- '),
  task: () => toggleLine('- [ ] '),
  quote: () => toggleLine('> '),
  ol: () => mapLines((lines) => {
    const all = lines.every((l) => /^\d+\.\s/.test(l));
    return lines
      .map((l, i) => (all ? l.replace(/^\d+\.\s/, '') : `${i + 1}. ` + l.replace(BLOCK_MARK, '')))
      .join('\n');
  }),
  codeblock: () => {
    const s = ed.selectionStart, e = ed.selectionEnd;
    const sel = ed.value.slice(s, e) || t('ph.code');
    replaceRange(s, e, '```\n' + sel + '\n```', s + 4, s + 4 + sel.length);
  },
  link: () => {
    const s = ed.selectionStart, e = ed.selectionEnd;
    const sel = ed.value.slice(s, e) || t('ph.text');
    replaceRange(s, e, `[${sel}](https://)`, s + sel.length + 3, s + sel.length + 11);
  },
  image: () => {
    const s = ed.selectionStart, e = ed.selectionEnd;
    const sel = ed.value.slice(s, e) || t('ph.alt');
    replaceRange(s, e, `![${sel}](https://)`, s + sel.length + 4, s + sel.length + 12);
  },
  table: () => insert(
    `| ${t('ph.col', { n: 1 })} | ${t('ph.col', { n: 2 })} |\n|---|---|\n| ${t('ph.cell')} | ${t('ph.cell')} |\n`,
  ),
  hr: () => insert('\n---\n'),
};
