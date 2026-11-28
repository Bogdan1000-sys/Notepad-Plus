/** Синхронная прокрутка по карте «блок просмотра ↔ строки исходника». */
import { el } from './dom.js';
import { layout, onLayout } from './line-numbers.js';

const ed = el.editor;
const pv = el.previewScroll;

let anchors = [];   // [{ p, e }]: позиции в px (p — в просмотре, e — в редакторе), по возрастанию
let dirty = true;   // карту нужно пересобрать
let quietUntil = 0; // right after a view switch the panes are placed explicitly: no syncing until then
let saved = null;   // scroll position captured before a view switch: { line } or { ratio }
let echo = null;    // { box, top }: the scroll position we assigned to a pane ourselves; its echo event is ignored

const maxScroll = (box) => Math.max(1, box.scrollHeight - box.clientHeight);

/** Строит опорные точки: начало и конец каждого блока в обеих панелях. */
function buildAnchors() {
  const pvMax = maxScroll(pv);
  const edMax = maxScroll(ed);
  const points = [{ p: 0, e: 0 }];

  const nodes = [...el.preview.children].filter((n) => n.dataset.ls !== undefined);
  const { heights, paddingTop } = layout;

  // Блоки без номеров строк (структура разошлась): остаётся пропорциональная прокрутка
  if (nodes.length && heights.length) {
    const prefix = [0];
    heights.forEach((h, i) => { prefix[i + 1] = prefix[i] + h; });
    const editorY = (line) => paddingTop + prefix[Math.min(Math.max(line, 0), heights.length)];
    const origin = pv.getBoundingClientRect().top - pv.scrollTop; // координаты внутри содержимого

    nodes.forEach((node) => {
      const r = node.getBoundingClientRect();
      points.push({ p: r.top - origin, e: editorY(+node.dataset.ls) });
      points.push({ p: r.bottom - origin, e: editorY(+node.dataset.le + 1) });
    });
  }

  // Концы панелей всегда совпадают, поэтому точки за пределами прокрутки отбрасываем
  const result = [];
  for (const point of points) {
    const last = result[result.length - 1];
    const inRange = point.p < pvMax && point.e < edMax;
    if (inRange && (!last || (point.p > last.p && point.e > last.e))) result.push(point);
  }
  result.push({ p: pvMax, e: edMax });
  return result;
}

/** Линейная интерполяция между опорными точками. from/to: 'p' или 'e'. */
function map(value, from, to) {
  if (value <= anchors[0][from]) return anchors[0][to];
  for (let i = 1; i < anchors.length; i++) {
    if (value <= anchors[i][from]) {
      const lo = anchors[i - 1];
      const hi = anchors[i];
      return lo[to] + ((value - lo[from]) / (hi[from] - lo[from])) * (hi[to] - lo[to]);
    }
  }
  return anchors[anchors.length - 1][to];
}

function follow(source, target, from, to) {
  if (document.body.dataset.view !== 'split' || performance.now() < quietUntil) return;
  // This event is the echo of our own scrollTop assignment, not a user scroll: answering it would
  // push the other pane back by an inexact reverse mapping and the two panes would fight each other.
  if (echo && echo.box === source && Math.abs(source.scrollTop - echo.top) < 1.5) { echo = null; return; }
  echo = null;
  if (dirty) { anchors = buildAnchors(); dirty = false; }
  const before = target.scrollTop;
  target.scrollTop = map(source.scrollTop, from, to);
  if (target.scrollTop !== before) echo = { box: target, top: target.scrollTop }; // no event follows if nothing moved
}

/* ---- Keeping the reading position when the view mode changes ---------------------------------
   A hidden pane does not scroll, and a pane whose width changes reflows its text, so pixel offsets
   are meaningless across a switch. Instead the source line at the top of the visible area is
   remembered (as a fractional line number) and both visible panes are placed on it afterwards. */

/** Fractional source line at the top edge of the editor scrolled to `top`. */
function editorLineAt(top) {
  const { heights, paddingTop } = layout;
  if (!heights.length) return null;
  if (top <= 0) return 0;
  const y = Math.max(0, top - paddingTop);
  let i = 0;
  let acc = 0;
  while (i < heights.length - 1 && acc + heights[i] <= y) acc += heights[i++];
  return i + Math.min(1, (y - acc) / heights[i]);
}

/** Editor scrollTop that puts the fractional source line `line` at the top edge. */
function editorTopFor(line) {
  const { heights, paddingTop } = layout;
  if (!heights.length) return null;
  if (line <= 0) return 0;
  const i = Math.min(Math.floor(line), heights.length - 1);
  const acc = heights.slice(0, i).reduce((sum, h) => sum + h, 0);
  return paddingTop + acc + Math.min(1, line - i) * heights[i];
}

/** Tagged preview blocks with their position in the scrolled content and their source lines [ls, le). */
function previewBlocks() {
  const origin = pv.getBoundingClientRect().top - pv.scrollTop;
  return [...el.preview.children]
    .filter((n) => n.dataset.ls !== undefined)
    .map((n) => {
      const r = n.getBoundingClientRect();
      return { ls: +n.dataset.ls, le: +n.dataset.le + 1, top: r.top - origin, bottom: r.bottom - origin };
    });
}

function previewLineAt(top) {
  const blocks = previewBlocks();
  if (!blocks.length) return null;
  if (top <= 0) return 0;
  for (const b of blocks) {
    if (top >= b.bottom) continue;
    return top <= b.top ? b.ls : b.ls + ((top - b.top) / (b.bottom - b.top)) * (b.le - b.ls);
  }
  return blocks[blocks.length - 1].le;
}

function previewTopFor(line) {
  const blocks = previewBlocks();
  if (!blocks.length) return null;
  if (line <= 0) return 0;
  for (const b of blocks) {
    if (line < b.ls) return b.top;
    if (line < b.le) return b.top + ((line - b.ls) / (b.le - b.ls)) * (b.bottom - b.top);
  }
  return blocks[blocks.length - 1].bottom;
}

/** Call BEFORE the view mode changes: remembers where the reader is. */
export function captureScroll() {
  const fromPreview = document.body.dataset.view === 'view';
  const box = fromPreview ? pv : ed;
  if (!box.clientHeight) { saved = null; return; }
  const line = fromPreview ? previewLineAt(pv.scrollTop) : editorLineAt(ed.scrollTop);
  saved = line !== null ? { line } : { ratio: box.scrollTop / maxScroll(box) };
}

/** Call right AFTER the view mode changed: puts every visible pane on the remembered position. */
export function restoreScroll() {
  const position = saved;
  saved = null;
  if (!position) return;
  quietUntil = performance.now() + 400; // do not let the first scroll events re-sync the panes

  const place = () => {
    if (ed.clientHeight) {
      const top = position.line !== undefined ? editorTopFor(position.line) : null;
      ed.scrollTop = top ?? (position.ratio ?? 0) * maxScroll(ed);
    }
    if (pv.clientHeight) {
      const top = position.line !== undefined ? previewTopFor(position.line) : null;
      pv.scrollTop = top ?? (position.ratio ?? 0) * maxScroll(pv);
    }
    dirty = true;
    echo = null;
  };
  // Layout and the line-number measurements settle a couple of frames after the switch
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(place)));
}

export function initScrollSync() {
  const invalidate = () => { dirty = true; };

  ['input', 'textset'].forEach((type) => ed.addEventListener(type, invalidate));
  onLayout(invalidate); // изменились высоты строк в редакторе
  new ResizeObserver(invalidate).observe(el.preview); // перенос строк, картинки, смена ширины
  new ResizeObserver(invalidate).observe(ed);
  new MutationObserver(invalidate).observe(el.preview, { childList: true, subtree: true, characterData: true });

  ed.addEventListener('scroll', () => follow(ed, pv, 'e', 'p'));
  pv.addEventListener('scroll', () => follow(pv, ed, 'p', 'e'));
}