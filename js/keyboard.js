/** Горячие клавиши: поведение textarea и глобальные сочетания. */
import { el } from './dom.js';
import { textActions, replaceRange, lineRange } from './text-actions.js';
import { openFile, save, saveAs } from './files.js';
import { isEmpty } from './empty-state.js';

const ed = el.editor;
const LIST_ITEM = /^(\s*)([-*+]\s(?:\[[ x]\]\s)?|(\d+)\.\s|>\s)/;
export const TAB_CHAR = '\u3164';

/** Tab / Shift+Tab: отступ для строки или выделенных строк. */
function handleTab(e) {
  e.preventDefault();
  const [s, end] = lineRange();
  const multi = ed.selectionStart !== ed.selectionEnd;
  if (multi || e.shiftKey) {
    const lines = ed.value.slice(s, end).split('\n');
    const out = lines.map((l) => (e.shiftKey ? l.replace(new RegExp(`^(${TAB_CHAR}| {1,2}|\\t)`), '') : '  ' + l)).join('\n');
    replaceRange(s, end, out, s, s + out.length);
  } else {
    const p = ed.selectionStart;
    replaceRange(p, p, TAB_CHAR, p + 1, p + 1);
  }
}

/** Enter в списке или цитате продолжает разметку; на пустом пункте — выходит из списка. */
function handleEnter(e) {
  const p = ed.selectionStart;
  const lineStart = ed.value.lastIndexOf('\n', p - 1) + 1;
  const line = ed.value.slice(lineStart, p);
  const m = line.match(LIST_ITEM);
  if (!m) return;
  e.preventDefault();
  if (line.trim() === m[2].trim()) {
    replaceRange(lineStart, p, '', lineStart, lineStart);
    return;
  }
  const marker = (m[3] ? `${+m[3] + 1}. ` : m[2]).replace('[x]', '[ ]');
  const text = '\n' + m[1] + marker;
  replaceRange(p, p, text, p + text.length, p + text.length);
}

function editorShortcuts(e) {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.shiftKey && !e.altKey) {
    const key = e.key.toLowerCase();
    // русская раскладка: и = b, ш = i, л = k
    if (key === 'b' || key === 'и') { e.preventDefault(); textActions.bold(); return; }
    if (key === 'i' || key === 'ш') { e.preventDefault(); textActions.italic(); return; }
    if (key === 'k' || key === 'л') { e.preventDefault(); textActions.link(); return; }
  }
  if (e.key === 'Tab') { handleTab(e); return; }
  if (e.key === 'Enter' && !e.shiftKey && !mod && ed.selectionStart === ed.selectionEnd) handleEnter(e);
}

function globalShortcuts(e) {
  if (!(e.ctrlKey || e.metaKey)) return;
  const key = e.key.toLowerCase();
  if (key === 's' || key === 'ы') {
    e.preventDefault();
    if (isEmpty()) return; // пока нечего сохранять
    if (e.shiftKey) saveAs(); else save();
  } else if (!e.shiftKey && (key === 'o' || key === 'щ')) {
    e.preventDefault();
    openFile();
  }
}

export function initKeyboard() {
  ed.addEventListener('keydown', editorShortcuts);
  document.addEventListener('keydown', globalShortcuts);
}
