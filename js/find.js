/** Поиск в редакторе (Ctrl+F). Совпадения подсвечиваются слоем marks, текущее ярче. */
import { $, el } from './dom.js';
import { t } from './i18n.js';
import { setMarks, reveal } from './marks.js';

const ed = el.editor;
const panel = $('#find');
const input = $('#findInput');
const count = $('#findCount');
let hits = [];
let idx = 0;
let matchCase = false;
let useRegex = false;
let timer = 0;

function paint() {
  setMarks('find', hits.map((h, i) => ({ ...h, cls: i === idx ? 'm-find m-cur' : 'm-find' })));
  count.textContent = hits.length ? `${idx + 1} / ${hits.length}` : (input.value ? t('find.none') : '');
}

function select() {
  const h = hits[idx];
  if (!h) return;
  ed.setSelectionRange(h.start, h.end);
  reveal(h.start);
}

function search() {
  hits = [];
  input.classList.remove('bad');
  const q = input.value;
  if (q) {
    try {
      const re = new RegExp(useRegex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi');
      for (let m; (m = re.exec(ed.value)) && hits.length < 5000;) {
        if (!m[0]) { re.lastIndex++; continue; }
        hits.push({ start: m.index, end: m.index + m[0].length });
      }
    } catch { input.classList.add('bad'); }
  }
  idx = Math.max(0, hits.findIndex((h) => h.start >= ed.selectionStart));
  paint();
}

function go(dir) {
  if (!hits.length) return;
  idx = (idx + dir + hits.length) % hits.length;
  paint();
  select();
}

function open() {
  panel.hidden = false;
  const sel = ed.value.slice(ed.selectionStart, ed.selectionEnd);
  if (sel && !sel.includes('\n')) input.value = sel;
  input.focus();
  input.select();
  search();
  select();
}

function close() {
  panel.hidden = true;
  setMarks('find', []);
  ed.focus();
}

export function initFind() {
  input.addEventListener('input', () => { search(); select(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); go(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  $('#findNext').addEventListener('click', () => go(1));
  $('#findPrev').addEventListener('click', () => go(-1));
  $('#findClose').addEventListener('click', close);
  [['#findCase', () => (matchCase = !matchCase)], ['#findRe', () => (useRegex = !useRegex)]].forEach(([id, flip]) => {
    $(id).addEventListener('click', (e) => { e.currentTarget.classList.toggle('on', flip()); search(); select(); });
  });
  // Текст изменился при открытой панели: пересчитываем совпадения
  ['input', 'textset'].forEach((type) => ed.addEventListener(type, () => {
    if (panel.hidden) return;
    clearTimeout(timer);
    timer = setTimeout(() => { const keep = idx; search(); idx = Math.min(keep, Math.max(0, hits.length - 1)); paint(); }, 150);
  }));
  document.addEventListener('keydown', (e) => {
    const isFind = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && ['f', 'а'].includes(e.key.toLowerCase());
    if (!isFind || document.body.dataset.screen === 'empty' || document.body.dataset.view === 'view') return;
    e.preventDefault();
    open();
  });
}