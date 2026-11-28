/** Подсветка в редакторе строк, соответствующих выбранному блоку в просмотре. */
import { el, $ } from './dom.js';
import { blockRanges } from './markdown.js';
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

/** Finds the top-level block (and the list item, for lists) that contains the node. */
function locate(node, offset) {
  const root = el.preview;
  if (node === root) node = root.childNodes[Math.min(offset, root.childNodes.length - 1)];
  let top = node;
  while (top && top.parentNode !== root) top = top.parentNode;
  if (!top) return null;

  const index = topBlocks(root).findIndex((group) => group.includes(top));
  if (index < 0) return null;

  let item = -1;
  if (top.nodeType === 1 && /^(UL|OL)$/.test(top.tagName)) {
    let li = node;
    while (li && li.parentNode !== top) li = li.parentNode;
    if (li) item = [...top.children].indexOf(li);
  }
  return { index, item };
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
  const blocks = blockRanges(el.editor.value);
  const pick = (pos) => {
    const block = pos && blocks[pos.index];
    return block && ((pos.item >= 0 && block.items?.[pos.item]) || block);
  };
  const a = pick(locate(sel.anchorNode, sel.anchorOffset));
  const b = pick(locate(sel.focusNode, sel.focusOffset));
  if (!a || !b) { range = null; draw(); return; } // block not found: better no highlight than a stale one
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