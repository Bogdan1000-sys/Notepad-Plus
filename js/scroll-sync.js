/** Синхронная прокрутка по карте «блок просмотра ↔ строки исходника». */
import { el } from './dom.js';
import { blockRanges } from './markdown.js';
import { layout, onLayout } from './line-numbers.js';

const ed = el.editor;
const pv = el.previewScroll;

let anchors = [];   // [{ p, e }]: позиции в px (p — в просмотре, e — в редакторе), по возрастанию
let dirty = true;   // карту нужно пересобрать
let syncing = false; // не даёт панелям гонять друг друга по кругу

const maxScroll = (box) => Math.max(1, box.scrollHeight - box.clientHeight);

/** Строит опорные точки: начало и конец каждого блока в обеих панелях. */
function buildAnchors() {
  const pvMax = maxScroll(pv);
  const edMax = maxScroll(ed);
  const points = [{ p: 0, e: 0 }];

  const blocks = blockRanges(ed.value);
  const nodes = el.preview.children;
  const { heights, paddingTop } = layout;

  // Если блоки не совпали по числу (правка в просмотре, html-вставки), остаётся пропорциональная прокрутка
  if (blocks.length && blocks.length === nodes.length && heights.length) {
    const prefix = [0];
    heights.forEach((h, i) => { prefix[i + 1] = prefix[i] + h; });
    const editorY = (line) => paddingTop + prefix[Math.min(Math.max(line, 0), heights.length)];
    const origin = pv.getBoundingClientRect().top - pv.scrollTop; // координаты внутри содержимого

    blocks.forEach((block, i) => {
      const r = nodes[i].getBoundingClientRect();
      points.push({ p: r.top - origin, e: editorY(block.start) });
      points.push({ p: r.bottom - origin, e: editorY(block.end + 1) });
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
  if (syncing || document.body.dataset.view !== 'split') return;
  if (dirty) { anchors = buildAnchors(); dirty = false; }
  syncing = true;
  target.scrollTop = map(source.scrollTop, from, to);
  requestAnimationFrame(() => { syncing = false; });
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