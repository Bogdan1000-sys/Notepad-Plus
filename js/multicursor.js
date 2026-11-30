/**
 * Мультикурсор: Alt+клик добавляет курсор, Ctrl+D выделяет следующее совпадение, Esc сбрасывает.
 * Основной курсор — родной у textarea, остальные ({ a: якорь, h: конец }) рисуются слоем marks.
 */
import { el } from './dom.js';
import { setMarks, textOffsetAt, reveal } from './marks.js';

const ed = el.editor;
let extra = [];
let internal = false; // наша же правка: не сбрасывать курсоры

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

/** Правка во всех курсорах сразу. kind: 'ins' | 'back' | 'fwd'. */
function applyEdit(kind, text = '') {
  const src = ed.value;
  const all = [...extra.map((s) => ({ ...s })), { ...primary(), main: true }].sort((x, y) => lo(x) - lo(y));
  let out = '', last = 0;
  for (const s of all) {
    let from = lo(s), to = hi(s);
    if (from === to && kind === 'back') from = Math.max(0, from - 1);
    if (from === to && kind === 'fwd') to = Math.min(src.length, to + 1);
    from = Math.max(from, last);
    to = Math.max(to, from);
    out += src.slice(last, from) + (kind === 'ins' ? text : '');
    s.pos = out.length;
    last = to;
  }
  out += src.slice(last);
  const top = ed.scrollTop;
  const main = all.find((s) => s.main);
  internal = true;
  ed.value = out;
  ed.setSelectionRange(main.pos, main.pos);
  ed.scrollTop = top;
  extra = dedupe(all.filter((s) => !s.main).map((s) => ({ a: s.pos, h: s.pos })), { a: main.pos, h: main.pos });
  ed.dispatchEvent(new Event('input'));
  internal = false;
  paint();
}

function step(s, key, shift, text) {
  const pos = s.h;
  const ls = text.lastIndexOf('\n', pos - 1) + 1;
  let le = text.indexOf('\n', pos);
  if (le < 0) le = text.length;
  const col = pos - ls;
  let n = pos;
  if (key === 'ArrowLeft') n = !shift && s.a !== s.h ? lo(s) : Math.max(0, pos - 1);
  else if (key === 'ArrowRight') n = !shift && s.a !== s.h ? hi(s) : Math.min(text.length, pos + 1);
  else if (key === 'Home') n = ls;
  else if (key === 'End') n = le;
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
const PASS = ['c', 'v', 'x', 'a', 'f', 's', 'o', 'с', 'м', 'ч', 'ф', 'а', 'ы', 'щ']; // эти сочетания курсоры не сбрасывают

function onKeydown(e) {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.shiftKey && !e.altKey && ['d', 'в'].includes(e.key.toLowerCase())) {
    e.preventDefault();
    e.stopImmediatePropagation();
    addNext();
    return;
  }
  if (!extra.length) return;
  if (e.key === 'Escape') { e.preventDefault(); clear(); return; }
  if (mod) { if (!PASS.includes(e.key.toLowerCase())) clear(); return; }
  const handled = e.key === 'Tab' || e.key === 'Enter' || MOVES.includes(e.key);
  if (!handled || e.altKey) return;
  e.preventDefault();
  e.stopImmediatePropagation(); // не пускаем keyboard.js: он работает только с основным курсором
  if (e.key === 'Tab') { applyEdit('ins', '  '); return; }
  if (e.key === 'Enter') { applyEdit('ins', '\n'); return; }
  const main = primary();
  [...extra, main].forEach((s) => step(s, e.key, e.shiftKey, ed.value));
  setPrimary(main);
  extra = dedupe(extra, main);
  paint();
  reveal(main.h);
}

function onBeforeInput(e) {
  if (!extra.length) return;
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
  } else {
    clear(); // отмена, вырезание и прочее: работаем как обычно, с одним курсором
  }
}

export function initMulticursor() {
  ed.addEventListener('keydown', onKeydown, { capture: true });
  ed.addEventListener('beforeinput', onBeforeInput);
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
  ed.addEventListener('input', () => { if (!internal) clear(); });
  ed.addEventListener('textset', clear);
}