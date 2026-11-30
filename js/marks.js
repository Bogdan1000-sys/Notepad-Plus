/** Слой под текстом редактора: подсветка диапазонов и дополнительные курсоры. Копирует раскладку textarea. */
import { el, esc } from './dom.js';

const ed = el.editor;
const box = document.getElementById('marks');
const inner = box.firstElementChild;
const layers = {}; // имя слоя → [{ start, end, cls }]; start === end — курсор
let frame = 0;
const STYLES = ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'wordSpacing', 'tabSize',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'];

function build(text, ranges) {
  const cuts = [...new Set([0, text.length, ...ranges.flatMap((r) => [r.start, r.end])])].sort((a, b) => a - b);
  let out = '';
  for (let i = 0; i < cuts.length; i++) {
    const p = cuts[i];
    ranges.forEach((r) => { if (r.start === r.end && r.start === p) out += `<i class="${r.cls}"></i>`; });
    const q = cuts[i + 1];
    if (q === undefined) break;
    const cls = ranges.filter((r) => r.start < r.end && r.start <= p && r.end >= q).map((r) => r.cls).join(' ');
    const chunk = esc(text.slice(p, q));
    out += cls ? `<span class="${cls}">${chunk}</span>` : chunk;
  }
  return `${out}\n`;
}

export function draw(force = false) {
  frame = 0;
  const cs = getComputedStyle(ed);
  STYLES.forEach((p) => { inner.style[p] = cs[p]; });
  const rect = ed.getBoundingClientRect();
  Object.assign(box.style, {
    left: `${ed.offsetLeft}px`, top: `${ed.offsetTop}px`,
    width: `${rect.width - (ed.offsetWidth - ed.clientWidth)}px`, height: `${ed.clientHeight}px`,
  });
  const ranges = Object.values(layers).flat();
  inner.innerHTML = ranges.length || force ? build(ed.value, ranges) : '';
  inner.style.transform = `translateY(${-ed.scrollTop}px)`;
}

const schedule = () => { if (!frame) frame = requestAnimationFrame(() => draw()); };

export function setMarks(layer, ranges) {
  layers[layer] = ranges;
  schedule();
}

/** Элемент-метка по селектору (например, '.m-cur'). */
export const markEl = (selector) => inner.querySelector(selector);

/** Прокручивает редактор так, чтобы позиция offset была видна. */
export function reveal(offset) {
  layers.probe = [{ start: offset, end: offset, cls: 'probe' }];
  draw(true);
  const y = markEl('.probe')?.offsetTop;
  delete layers.probe;
  schedule();
  if (y == null) return;
  const line = parseFloat(getComputedStyle(ed).lineHeight) || 20;
  if (y < ed.scrollTop + line) ed.scrollTop = Math.max(0, y - ed.clientHeight / 3);
  else if (y > ed.scrollTop + ed.clientHeight - line * 2) ed.scrollTop = y - ed.clientHeight / 2;
}

/** Позиция в тексте под точкой экрана (по слою, у которого раскладка совпадает с textarea). */
export function textOffsetAt(x, y) {
  draw(true);
  ed.style.pointerEvents = 'none';
  box.style.pointerEvents = 'auto';
  let node, off;
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    node = p?.offsetNode; off = p?.offset;
  } else {
    const r = document.caretRangeFromPoint(x, y);
    node = r?.startContainer; off = r?.startOffset;
  }
  ed.style.pointerEvents = '';
  box.style.pointerEvents = '';
  if (!node || !inner.contains(node)) return null;
  const range = document.createRange();
  range.setStart(inner, 0);
  range.setEnd(node, off);
  return Math.min(range.toString().length, ed.value.length);
}

export function initMarks() {
  ['input', 'textset'].forEach((type) => ed.addEventListener(type, schedule));
  ed.addEventListener('scroll', () => { inner.style.transform = `translateY(${-ed.scrollTop}px)`; });
  new ResizeObserver(schedule).observe(ed);
  document.fonts?.addEventListener('loadingdone', schedule);
  schedule();
}