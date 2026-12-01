/** Преобразование Markdown ⇄ HTML (marked, DOMPurify, Turndown подключены в index.html). */
import { esc } from './dom.js';

const { marked, DOMPurify, TurndownService, turndownPluginGfm } = window;

/** Можно ли превращать HTML обратно в Markdown (нужно для правки в просмотре). */
export const canConvertBack = Boolean(TurndownService);

if (marked) marked.setOptions({ gfm: true, breaks: false });

/** Marker text of an empty paragraph while converting HTML to Markdown (letters only: Turndown never escapes it). */
const GAP = 'NPGAPMARK';

/** Empty <p> directly in the preview root: only whitespace / <br> inside, no images or inputs. */
const isGap = (node) =>
  node.nodeName === 'P' &&
  node.parentNode?.id === 'turndown-root' &&
  node.textContent.replace(/\u00a0/g, ' ').trim() === '' &&
  !node.querySelector('img, input, hr, table');

let turndown = null;
if (canConvertBack) {
  turndown = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
    hr: '---',
    // Turndown copies this option when it is created, so it has to be passed here
    blankReplacement: (content, node) => (isGap(node) ? `\n\n${GAP}\n\n` : node.isBlock ? '\n\n' : ''),
  });
  if (turndownPluginGfm) turndown.use(turndownPluginGfm.gfm);

  // An empty top-level paragraph (extra Enter presses in the preview) is written as a marker,
  // which htmlToMd() then turns into one extra blank line.
  turndown.addRule('emptyParagraph', { filter: isGap, replacement: () => `\n\n${GAP}\n\n` });
}

/** Markdown → безопасный HTML. */
export function mdToHtml(md) {
  if (!marked || !DOMPurify) return `<pre>${esc(md)}</pre>`;
  return DOMPurify.sanitize(marked.parser(withGaps(marked.lexer(md))));
}

/**
 * Markdown collapses any run of blank lines into one separator. Here each blank line beyond that
 * single separator becomes an empty paragraph, so the preview keeps the gaps seen in the source.
 * Runs at the very start and end of the document are ignored.
 */
function withGaps(tokens) {
  const out = [];
  out.links = tokens.links;
  const last = tokens.findLastIndex((t) => t.type !== 'space');
  tokens.forEach((token, i) => {
    out.push(token);
    if (token.type === 'space' || i >= last) return;
    // Blank lines after a block: the newlines that end its own raw text (headings, tables and rules
    // swallow them) plus the following space token. Two newlines are the normal separator.
    const next = tokens[i + 1];
    const newlines = token.raw.match(/\n*$/)[0].length + (next.type === 'space' ? next.raw.split('\n').length - 1 : 0);
    for (let k = 2; k < newlines; k++) out.push({ type: 'html', raw: '', block: true, text: '<p><br></p>\n' });
  });
  return out;
}

/** HTML → Markdown. Each empty paragraph between blocks becomes one extra blank line. */
export function htmlToMd(html) {
  return turndown.turndown(html)
    .replace(new RegExp(`^(?:${GAP}\\s*)+`), '') // gaps at the start / end of the document are dropped
    .replace(new RegExp(`(?:\\s*${GAP})+$`), '')
    .replace(new RegExp(`\\n\\n${GAP}`, 'g'), '\n');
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

const BLOCK_TAG = /^(P|H[1-6]|UL|OL|PRE|BLOCKQUOTE|TABLE|HR|DIV|DETAILS)$/;

/** Оборачивает «голые» узлы верхнего уровня (первая строка пустого документа, текст после <hr>) в <p>. Курсор сохраняется. */
export function wrapLooseNodes(root) {
  const sel = getSelection();
  const keep = sel.rangeCount && root.contains(sel.anchorNode) && root.contains(sel.focusNode)
    ? { an: sel.anchorNode, ao: sel.anchorOffset, fn: sel.focusNode, fo: sel.focusOffset } : null;
  let p = null;
  for (const node of [...root.childNodes]) {
    const isBlock = node.nodeType === 1 && BLOCK_TAG.test(node.tagName);
    const blank = node.nodeType === 3 && !node.nodeValue.trim();
    if (isBlock || (blank && !p)) { p = null; continue; }
    if (!p) { p = document.createElement('p'); root.insertBefore(p, node); }
    p.appendChild(node);
  }
  if (keep && keep.an !== root && keep.fn !== root) sel.setBaseAndExtent(keep.an, keep.ao, keep.fn, keep.fo);
}