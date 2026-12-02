/** Подсветка в редакторе строк, соответствующих выбранному блоку в просмотре. */
import { el, $ } from './dom.js';
import { layout, onLayout } from './line-numbers.js';

const bar = document.createElement('div');
bar.className = 'hl';
$('#hl').appendChild(bar);

let range = null; // { start, end } — номера строк с нуля
let frame = 0;

const BLOCK_TAG = /^(P|H[1-6]|UL|OL|PRE|BLOCKQUOTE|TABLE|HR|DIV|DETAILS)$/;

/** Empty paragraph (extra Enter presses): Markdown turns it into blank lines, not into a block. */
const isEmptyBlock = (node) =>
  !node.textContent.trim() && !node.querySelector('img, hr, input, table, pre');

/**
 * Splits the preview content into top-level blocks the same way Markdown counts them.
 * When typing into an empty document the browser puts the first line as a bare text node
 * (no <p>), so consecutive text/inline nodes are grouped into one paragraph block.
 */
function topBlocks(root) {
  const groups = [];
  let inline = null;
  for (const node of root.childNodes) {
    const isBlock = node.nodeType === 1 && BLOCK_TAG.test(node.tagName);
    if (isBlock) {
      inline = null;
      if (!isEmptyBlock(node)) groups.push([node]); // empty paragraphs are not Markdown blocks
    } else if (node.nodeType === 3 && !node.nodeValue.trim()) {
      if (inline) inline.push(node); // whitespace between nodes of one paragraph
    } else if (node.nodeType === 3 || node.nodeType === 1) {
      if (!inline) groups.push(inline = []);
      inline.push(node);
    }
  }
  return groups;
}

/** Диапазон строк блока (или пункта списка), в котором лежит узел. Берётся из data-ls/data-le. */
function rangeAt(node, offset) {
  const root = el.preview;
  if (node === root) {
    const kids = [...root.childNodes];
    const isEl = (n) => n.nodeType === 1;
    const prev = kids.slice(0, offset).reverse().find(isEl);
    node = prev?.tagName === 'HR' ? prev : kids.slice(offset).find(isEl) ?? prev;
  }
  let block = node;
  while (block && block.parentNode !== root) block = block.parentNode;
  if (!block || block.nodeType !== 1) return null;

  let target = block;
  if (/^(UL|OL)$/.test(block.tagName)) {
    let li = node;
    while (li && li.parentNode !== block) li = li.parentNode;
    if (li?.dataset?.ls !== undefined) target = li;
  }
  if (target.dataset.ls === undefined) return null;
  return { start: +target.dataset.ls, end: +target.dataset.le };
}

/** Узел и смещение границ выделения. Край, стоящий на самой границе блока, в блок не входит и сдвигается к соседнему. */
function trimmedEdges(r) {
  let [sNode, sOff, eNode, eOff] = [r.startContainer, r.startOffset, r.endContainer, r.endOffset];
  if (r.collapsed) return [sNode, sOff, eNode, eOff];
  const top = (node) => {
    let b = node;
    while (b && b.parentNode !== el.preview) b = b.parentNode;
    return b?.nodeType === 1 ? b : null;
  };
  const first = top(sNode);
  const last = top(eNode);
  if (!first || !last || first === last) return [sNode, sOff, eNode, eOff];

  const probe = document.createRange();
  probe.setStart(sNode, sOff);
  probe.setEnd(first, first.childNodes.length);
  if (!probe.toString().trim()) { // начало стоит в самом конце блока
    let next = first.nextElementSibling;
    while (next && next !== last && isEmptyBlock(next)) next = next.nextElementSibling;
    if (next) [sNode, sOff] = [next, 0];
  }

  probe.setStart(last, 0);
  probe.setEnd(eNode, eOff);
  if (!probe.toString().trim()) { // конец стоит в самом начале блока
    let prev = last.previousElementSibling;
    while (prev && prev !== first && isEmptyBlock(prev)) prev = prev.previousElementSibling;
    if (prev) [eNode, eOff] = [prev, prev.childNodes.length];
  }
  return [sNode, sOff, eNode, eOff];
}

function draw() {
  const { heights, paddingTop } = layout;
  if (!range || !heights.length) { bar.style.display = 'none'; return; }
  const sum = (from, to) => {
    let total = 0;
    for (let i = from; i < to; i++) total += heights[i] || 0;
    return total;
  };
  bar.style.display = 'block';
  bar.style.height = `${sum(range.start, range.end + 1)}px`;
  bar.style.transform = `translateY(${paddingTop + sum(0, range.start) - el.editor.scrollTop}px)`;
}

function update() {
  frame = 0;
  const sel = getSelection();
  if (!sel.anchorNode || !el.preview.contains(sel.anchorNode) || !el.preview.contains(sel.focusNode)) {
    draw();
    return;
  }
  const [sNode, sOff, eNode, eOff] = trimmedEdges(sel.getRangeAt(0));
  const a = rangeAt(sNode, sOff);
  const b = rangeAt(eNode, eOff);
  if (!a || !b) { range = null; draw(); return; }
  range = { start: Math.min(a.start, b.start), end: Math.max(a.end, b.end) };
  draw();
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(update);
}

export function initLineHighlight() {
  onLayout(draw);
  document.addEventListener('selectionchange', schedule);
  el.editor.addEventListener('scroll', draw);
  el.editor.addEventListener('focus', () => { range = null; draw(); });
  // Текст заменили. Если пользователь не печатает в просмотре, старая подсветка уже неверна
  el.editor.addEventListener('textset', () => {
    if (document.activeElement !== el.preview) range = null;
    schedule();
  });
}