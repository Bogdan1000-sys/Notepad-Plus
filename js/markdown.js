/** Преобразование Markdown ⇄ HTML (marked, DOMPurify, Turndown подключены в index.html). */
import { esc } from './dom.js';

const { marked, DOMPurify, TurndownService, turndownPluginGfm } = window;

/** Можно ли превращать HTML обратно в Markdown (нужно для правки в просмотре). */
export const canConvertBack = Boolean(TurndownService);

if (marked) marked.setOptions({ gfm: true, breaks: false });

let turndown = null;
if (canConvertBack) {
  turndown = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
    hr: '---',
  });
  if (turndownPluginGfm) turndown.use(turndownPluginGfm.gfm);
}

/** Markdown → безопасный HTML. */
export function mdToHtml(md) {
  if (!marked || !DOMPurify) return `<pre>${esc(md)}</pre>`;
  return DOMPurify.sanitize(marked.parse(md));
}

/** HTML → Markdown. */
export function htmlToMd(html) {
  return turndown.turndown(html);
}

/**
 * Диапазоны строк исходника для блоков верхнего уровня (в том же порядке, что и элементы просмотра).
 * Номера строк с нуля, конец включительно. Для списков дополнительно считаются диапазоны пунктов.
 */
export function blockRanges(md) {
  if (!marked) return [];
  const span = (raw, from) => ({ start: from, end: from + raw.replace(/\n+$/, '').split('\n').length - 1 });
  const blocks = [];
  let line = 0;
  for (const token of marked.lexer(md)) {
    if (token.type !== 'space' && token.type !== 'def') {
      const block = span(token.raw, line);
      if (token.type === 'list') {
        let at = line;
        block.items = token.items.map((item) => {
          const range = span(item.raw, at);
          at += item.raw.split('\n').length - 1;
          return range;
        });
      }
      blocks.push(block);
    }
    line += token.raw.split('\n').length - 1;
  }
  return blocks;
}

/** Элемент, который попадёт в Markdown. Пустые <p><br></p> из contenteditable Turndown выбрасывает. */
const isContent = (node) =>
  node.matches('hr, img, table') || node.textContent.trim() !== '' || Boolean(node.querySelector('img, input, hr'));

function setRange(node, range) {
  node.dataset.ls = range.start;
  node.dataset.le = range.end;
}

/**
 * Записывает в элементы просмотра номера строк исходника: data-ls и data-le (у пунктов списка тоже).
 * Если структура просмотра и исходника разошлась, разметка снимается: лучше без подсветки, чем с неверной.
 */
export function tagBlocks(root, md) {
  for (const node of root.children) {
    delete node.dataset.ls;
    delete node.dataset.le;
  }
  const blocks = blockRanges(md);
  const nodes = [...root.children].filter(isContent);
  if (blocks.length !== nodes.length) return false;

  nodes.forEach((node, i) => {
    setRange(node, blocks[i]);
    blocks[i].items?.forEach((range, j) => { if (node.children[j]) setRange(node.children[j], range); });
  });
  return true;
}