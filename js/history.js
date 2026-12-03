/** Своя история правок редактора: у каждой вкладки свой стек, поэтому отмена переживает переключение вкладок. */
import { el } from './dom.js';
import { flushPending, renderPreview } from './editor.js';

const MAX = 500;
const ed = el.editor;
let h = null;          // история активной вкладки; null — идёт смена документа, правки не пишем
let applying = false;

export const newHistory = (text) => ({ undo: [], redo: [], text });

export function useHistory(hist, text) {
  h = hist;
  if (h && text !== undefined) h.text = text;
}

/** Склеивает подряд набранные буквы (и удаление Backspace) в один шаг отмены. */
function merge(top, p) {
  if (p.t - top.t > 700 || p.kind !== top.kind || /\s/.test(p.inserted)) return false;
  if (p.kind === 'insertText' && !p.removed && !top.removed && p.pos === top.pos + top.inserted.length) top.inserted += p.inserted;
  else if (p.kind === 'deleteContentBackward' && !p.inserted && !top.inserted && p.pos + p.removed.length === top.pos) {
    top.pos = p.pos;
    top.removed = p.removed + top.removed;
  } else return false;
  top.t = p.t;
  return true;
}

/** Записывает правку: патч считается по общему началу и концу старого и нового текста. */
function record(text, kind = '') {
  if (!h || applying || text === h.text) return;
  const old = h.text;
  const max = Math.min(old.length, text.length);
  let p = 0;
  while (p < max && old.charCodeAt(p) === text.charCodeAt(p)) p++;
  let q = 0;
  while (q < max - p && old.charCodeAt(old.length - 1 - q) === text.charCodeAt(text.length - 1 - q)) q++;
  const patch = { pos: p, removed: old.slice(p, old.length - q), inserted: text.slice(p, text.length - q), kind, t: Date.now() };
  h.text = text;
  h.redo.length = 0;
  const top = h.undo[h.undo.length - 1];
  if (top && merge(top, patch)) return;
  h.undo.push(patch);
  if (h.undo.length > MAX) h.undo.shift();
}

function apply(undo) {
  if (!h) return;
  const from = undo ? h.undo : h.redo;
  const p = from.pop();
  if (!p) return;
  const cur = undo ? p.inserted : p.removed;
  const next = undo ? p.removed : p.inserted;
  if (ed.value.slice(p.pos, p.pos + cur.length) !== cur) { h.undo.length = h.redo.length = 0; return; } // история разошлась с текстом
  (undo ? h.redo : h.undo).push(p);
  applying = true;
  ed.setRangeText(next, p.pos, p.pos + cur.length, 'end');
  h.text = ed.value;
  ed.dispatchEvent(new InputEvent('input', { inputType: undo ? 'historyUndo' : 'historyRedo', bubbles: true }));
  applying = false;
}

function placeCaret(node, off) {
  const r = document.createRange();
  r.setStart(node, off);
  r.collapse(true);
  el.preview.focus({ preventScroll: true });
  const sel = getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
  (node.parentElement ?? el.preview).scrollIntoView({ block: 'nearest' });
}

/** Позиция курсора в просмотре как смещение в тексте (-1, если курсора там нет). */
function previewOffset() {
  const sel = getSelection();
  if (!sel.rangeCount || !el.preview.contains(sel.anchorNode)) return -1;
  const r = document.createRange();
  r.selectNodeContents(el.preview);
  r.setEnd(sel.anchorNode, sel.anchorOffset);
  return r.toString().length;
}

function restoreOffset(off) {
  const walker = document.createTreeWalker(el.preview, NodeFilter.SHOW_TEXT);
  let left = Math.max(0, off);
  let last = null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    last = n;
    if (left <= n.nodeValue.length) { placeCaret(n, left); return; }
    left -= n.nodeValue.length;
  }
  if (last) placeCaret(last, last.nodeValue.length);
}

/** Отмена/повтор. Если фокус в просмотре, ищем место правки по разнице видимого текста до и после. */
function step(undo, node) {
  if (node === ed) { apply(undo); return; }
  flushPending();
  const saved = previewOffset();
  const oldText = el.preview.textContent;
  const before = ed.value;
  apply(undo);
  if (ed.value === before) return; // откатывать было нечего
  flushPending(); // сбрасывает отложенный рендер: он бы стёр курсор
  renderPreview();
  const newText = el.preview.textContent;
  if (saved < 0) return;
  if (oldText === newText) { restoreOffset(saved); return; } // поменялось только форматирование
  const max = Math.min(oldText.length, newText.length);
  let p = 0;
  while (p < max && oldText.charCodeAt(p) === newText.charCodeAt(p)) p++;
  // при повторяющихся символах выбираем вариант, ближайший к прежнему курсору
  p = Math.min(p, Math.max(0, saved - Math.max(0, oldText.length - newText.length)));
  let q = 0;
  while (q < max - p && oldText.charCodeAt(oldText.length - 1 - q) === newText.charCodeAt(newText.length - 1 - q)) q++;
  restoreOffset(newText.length - q); // курсор в конец изменившегося куска
}

export function initHistory() {
  ed.addEventListener('input', (e) => { if (!e.inputType?.startsWith('history')) record(ed.value, e.inputType); });
  ed.addEventListener('textset', () => record(ed.value)); // правка из просмотра тоже отменяется
  for (const node of [ed, el.preview]) {
    node.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.code !== 'KeyZ' && e.code !== 'KeyY')) return;
      e.preventDefault();
      step(e.code === 'KeyZ' && !e.shiftKey, node);
    });
    node.addEventListener('beforeinput', (e) => { // меню «Отменить» и прочие пути
      if (e.inputType !== 'historyUndo' && e.inputType !== 'historyRedo') return;
      e.preventDefault();
      step(e.inputType === 'historyUndo', node);
    });
  }
}