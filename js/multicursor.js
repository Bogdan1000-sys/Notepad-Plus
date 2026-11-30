/**
 * Мультикурсор: Alt+клик добавляет курсор, Ctrl+D выделяет следующее совпадение, Esc сбрасывает.
 * Основной курсор — родной у textarea, остальные ({ a: якорь, h: конец }) рисуются слоем marks.
 */
import { el } from './dom.js';
import { setMarks, textOffsetAt, reveal } from './marks.js';

const ed = el.editor;
let extra = [];
let internal = false; // наша же правка: не сбрасывать курсоры

let undoStack = []; // мультикурсорные правки, которые можно откатить: позиции курсоров до/после
let redoStack = [];

const lo = (s) => Math.min(s.a, s.h);
const hi = (s) => Math.max(s.a, s.h);
const primary = () => (ed.selectionDirection === 'backward'
  ? { a: ed.selectionEnd, h: ed.selectionStart } : { a: ed.selectionStart, h: ed.selectionEnd });
const setPrimary = (s) => ed.setSelectionRange(lo(s), hi(s), s.h < s.a ? 'backward' : 'forward');

const paint = () => setMarks('cursors',
  extra.map((s) => ({ start: lo(s), end: hi(s), cls: s.a === s.h ? 'caret' : 'm-sel' })));

function clear() {
  if (!extra.length) return;
  extra = [];
  paint();
}

function dedupe(list, main) {
  const seen = new Set([`${lo(main)}:${hi(main)}`]);
  return list.filter((s) => {
    const key = `${lo(s)}:${hi(s)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Alt+клик: добавить курсор или убрать, если он уже стоит в этой точке. */
function toggleAt(offset) {
  const main = primary();
  if (lo(main) === hi(main) && lo(main) === offset) return;
  const i = extra.findIndex((s) => s.a === s.h && s.h === offset);
  if (i >= 0) extra.splice(i, 1);
  else extra.push({ a: offset, h: offset });
  extra = dedupe(extra, main);
  paint();
}

/** Ctrl+D: без выделения выделяет слово, с выделением добавляет следующее такое же. */
function addNext() {
  const text = ed.value;
  const main = primary();
  if (lo(main) === hi(main)) {
    const re = /[\p{L}\p{N}_]/u;
    let s = lo(main), e = s;
    while (s > 0 && re.test(text[s - 1])) s--;
    while (e < text.length && re.test(text[e])) e++;
    if (s < e) ed.setSelectionRange(s, e);
    return;
  }
  const needle = text.slice(lo(main), hi(main));
  const taken = [...extra, main];
  const free = [];
  for (let i = text.indexOf(needle); i !== -1; i = text.indexOf(needle, i + needle.length)) {
    if (!taken.some((s) => lo(s) < i + needle.length && hi(s) > i)) free.push(i);
  }
  const i = free.find((x) => x >= hi(main)) ?? free[0];
  if (i === undefined) return;
  extra.push(main); // прежний основной становится дополнительным
  ed.setSelectionRange(i, i + needle.length);
  paint();
  reveal(i);
}

/** Заменяет src[from, to) на text через родной undo-стек. */
function replaceRange(from, to, text) {
  ed.setSelectionRange(from, to);
  let ok = false;
  try { ok = text ? document.execCommand('insertText', false, text) : document.execCommand('delete'); } catch { /* ignore */ }
  if (!ok) { ed.setRangeText(text, from, to, 'end'); }
}

/** Правка во всех курсорах сразу. kind: 'ins' | 'back' | 'fwd'. */
function applyEdit(kind, text = '') {
  const src = ed.value;
  const before = { main: primary(), extra: extra.map((s) => ({ ...s })) };
  const all = [...extra.map((s) => ({ ...s })), { ...primary(), main: true }].sort((x, y) => lo(x) - lo(y));
  let out = '', last = 0, start = -1;
  for (const s of all) {
    let from = lo(s), to = hi(s);
    if (from === to && kind === 'back') from = Math.max(0, from - 1);
    if (from === to && kind === 'fwd') to = Math.min(src.length, to + 1);
    from = Math.max(from, last);
    to = Math.max(to, from);
    if (start < 0) start = from;
    out += src.slice(last, from) + (kind === 'ins' ? text : '');
    s.pos = out.length;
    last = to;
  }
  
  const mid = out.slice(start); // заменяет src[start, last)
  out += src.slice(last);
  if (start === last && !mid) return; // ничего не изменилось

  const top = ed.scrollTop;
  const main = all.find((s) => s.main);

  internal = true;
  replaceRange(start, last, mid); // input-событие приходит само
  ed.setSelectionRange(main.pos, main.pos);
  ed.scrollTop = top;
  extra = dedupe(all.filter((s) => !s.main).map((s) => ({ a: s.pos, h: s.pos })), { a: main.pos, h: main.pos });

  undoStack.push({
    from: start, endBefore: last, endAfter: start + mid.length,
    removed: src.slice(start, last), mid, lenBefore: src.length, lenAfter: out.length,
    before, after: { main: { a: main.pos, h: main.pos }, extra: extra.map((s) => ({ ...s })) },
  });
  if (undoStack.length > 30) undoStack.shift();
  redoStack = [];

  internal = false;
  paint();
}

const isWord = (ch) => ch !== undefined && /[\p{L}\p{N}_]/u.test(ch);

/** Граница слова: влево — начало слова, вправо — его конец. */
function wordEdge(text, pos, dir) {
  let i = pos;
  if (dir < 0) {
    while (i > 0 && !isWord(text[i - 1])) i--;
    while (i > 0 && isWord(text[i - 1])) i--;
  } else {
    while (i < text.length && !isWord(text[i])) i++;
    while (i < text.length && isWord(text[i])) i++;
  }
  return i;
}

function step(s, key, shift, text, ctrl) {
  const pos = s.h;
  const ls = text.lastIndexOf('\n', pos - 1) + 1;
  let le = text.indexOf('\n', pos);
  if (le < 0) le = text.length;
  const col = pos - ls;
  const collapse = !shift && !ctrl && s.a !== s.h;
  let n = pos;
  if (key === 'ArrowLeft') n = collapse ? lo(s) : ctrl ? wordEdge(text, pos, -1) : Math.max(0, pos - 1);
  else if (key === 'ArrowRight') n = collapse ? hi(s) : ctrl ? wordEdge(text, pos, 1) : Math.min(text.length, pos + 1);
  else if (key === 'Home') n = ctrl ? 0 : ls;
  else if (key === 'End') n = ctrl ? text.length : le;
  else if (key === 'ArrowUp') n = ls === 0 ? 0 : Math.min((ls < 2 ? 0 : text.lastIndexOf('\n', ls - 2) + 1) + col, ls - 1);
  else if (key === 'ArrowDown') {
    let ne = text.indexOf('\n', le + 1);
    if (ne < 0) ne = text.length;
    n = le === text.length ? text.length : Math.min(le + 1 + col, ne);
  }
  s.h = n;
  if (!shift) s.a = n;
}

const MOVES = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
const PASS = ['c', 'v', 'x', 'a', 'f', 's', 'o',
              'с', 'м', 'ч', 'ф', 'а', 'ы', 'щ']; // эти сочетания курсоры не сбрасывают
const MODIFIERS = ['Control', 'Shift', 'Alt', 'AltGraph', 'Meta', 'CapsLock']; // сами по себе курсоры не сбрасывают

function onKeydown(e) {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.shiftKey && !e.altKey && ['d', 'в'].includes(e.key.toLowerCase())) {
    e.preventDefault();
    e.stopImmediatePropagation();
    addNext();
    return;
  }
  if (!extra.length) return;
  if (MODIFIERS.includes(e.key)) return;
  if (e.key === 'Escape') { e.preventDefault(); clear(); return; }
  if (mod && !MOVES.includes(e.key)) return; // остальное сбросит beforeinput/input, если изменит текст
  const handled = e.key === 'Tab' || e.key === 'Enter' || MOVES.includes(e.key);
  if (!handled || e.altKey) return;
  e.preventDefault();
  e.stopImmediatePropagation(); // не пускаем keyboard.js: он работает только с основным курсором
  if (e.key === 'Tab') { applyEdit('ins', '  '); return; }
  if (e.key === 'Enter') { applyEdit('ins', '\n'); return; }
  const main = primary();
  [...extra, main].forEach((s) => step(s, e.key, e.shiftKey, ed.value, mod));
  setPrimary(main);
  extra = dedupe(extra, main);
  paint();
  reveal(main.h);
}

function onBeforeInput(e) {
  if (internal || !extra.length) return;
  const type = e.inputType;
  if (type === 'insertText' || type === 'insertFromPaste') {
    e.preventDefault();
    applyEdit('ins', e.data ?? e.dataTransfer?.getData('text/plain') ?? '');
  } else if (type === 'insertLineBreak' || type === 'insertParagraph') {
    e.preventDefault();
    applyEdit('ins', '\n');
  } else if (type === 'deleteContentBackward') {
    e.preventDefault();
    applyEdit('back');
  } else if (type === 'deleteContentForward') {
    e.preventDefault();
    applyEdit('fwd');
  } else if (!type.startsWith('history')) {
    clear(); // вырезание, перетаскивание и прочее: работаем как обычно, с одним курсором
  }
}

/** Ctrl+X: вырезает все выделения, в буфер идут через перевод строки. Пустые курсоры ничего не режут. */
function onCut(e) {
  if (!extra.length) return;
  const src = ed.value;
  const picked = [...extra, primary()]
    .sort((x, y) => lo(x) - lo(y))
    .filter((s) => lo(s) < hi(s))
    .map((s) => src.slice(lo(s), hi(s)));
  if (!picked.length) return; // выделений нет: пусть работает как обычно
  e.preventDefault();
  e.clipboardData.setData('text/plain', picked.join('\n'));
  applyEdit('cut');
}

/** После Ctrl+Z / Ctrl+Y: если откатилась именно наша правка, возвращает курсоры. */
function restoreHistory(undo) {
  const stack = undo ? undoStack : redoStack;
  const rec = stack[stack.length - 1];
  if (!rec) return false;
  const end = undo ? rec.endBefore : rec.endAfter;
  const text = undo ? rec.removed : rec.mid;
  // сверяем и длину, и сам кусок: если история разошлась с нашим стеком, ничего не трогаем
  if (ed.value.length !== (undo ? rec.lenBefore : rec.lenAfter) || ed.value.slice(rec.from, end) !== text) return false;
  stack.pop();
  (undo ? redoStack : undoStack).push(rec);
  const s = undo ? rec.before : rec.after;
  setPrimary(s.main);
  extra = dedupe(s.extra, s.main);
  paint();
  reveal(s.main.h);
  return true;
}

export function initMulticursor() {
  ed.addEventListener('keydown', onKeydown, { capture: true });
  ed.addEventListener('beforeinput', onBeforeInput);
  ed.addEventListener('cut', onCut);
  ed.addEventListener('mousedown', (e) => {
    if (e.altKey && e.button === 0) {
      e.preventDefault();
      ed.focus({ preventScroll: true });
      const off = textOffsetAt(e.clientX, e.clientY);
      if (off !== null) toggleAt(off);
    } else {
      clear();
    }
  });
  ed.addEventListener('input', (e) => {
    if (internal) return;
    const hist = e.inputType === 'historyUndo' || e.inputType === 'historyRedo';
    if (hist && restoreHistory(e.inputType === 'historyUndo')) return;
    if (!hist) redoStack = []; // новая правка делает повтор невозможным
    clear();
  });
  ed.addEventListener('textset', () => { undoStack = []; redoStack = []; clear(); });
}