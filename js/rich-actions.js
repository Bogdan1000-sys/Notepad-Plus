/** Действия панели форматирования для окна просмотра (contenteditable). */
import { el, esc } from './dom.js';
import { t } from './i18n.js';

const run = (command, value) => {
  if (document.activeElement !== el.preview) el.preview.focus();
  document.execCommand(command, false, value);
};

/** Включает/выключает блочный тег (h1, blockquote…). */
function toggleBlock(tag) {
  const current = (document.queryCommandValue('formatBlock') || '').toLowerCase().replace(/[<>]/g, '');
  run('formatBlock', `<${current === tag ? 'p' : tag}>`);
}

/** Спрашивает адрес и возвращает выделение на место (prompt его сбрасывает). */
function askUrl(message, apply) {
  const sel = getSelection();
  const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
  const url = prompt(message, 'https://');
  if (!url) return;
  if (range) { sel.removeAllRanges(); sel.addRange(range); }
  apply(url);
}

export const richActions = {
  bold: () => run('bold'),
  italic: () => run('italic'),
  strike: () => run('strikeThrough'),
  code: () => run('insertHTML', `<code>${esc(getSelection().toString() || t('ph.code'))}</code>`),
  h1: () => toggleBlock('h1'),
  h2: () => toggleBlock('h2'),
  h3: () => toggleBlock('h3'),
  ul: () => run('insertUnorderedList'),
  ol: () => run('insertOrderedList'),
  task: () => run('insertHTML', `<ul><li><input type="checkbox"> ${t('ph.task')}</li></ul>`),
  quote: () => toggleBlock('blockquote'),
  codeblock: () => run('insertHTML', `<pre><code>${t('ph.code')}</code></pre><p><br></p>`),
  link: () => askUrl(t('prompt.link'), (url) => run('createLink', url)),
  image: () => askUrl(t('prompt.image'), (url) => run('insertImage', url)),
  table: () => run('insertHTML',
    `<table><thead><tr><th>${t('ph.col', { n: 1 })}</th><th>${t('ph.col', { n: 2 })}</th></tr></thead>` +
    `<tbody><tr><td>${t('ph.cell')}</td><td>${t('ph.cell')}</td></tr></tbody></table><p><br></p>`),
  hr: () => run('insertHorizontalRule'),
};
