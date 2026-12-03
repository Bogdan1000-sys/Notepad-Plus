/** Вкладки документов. Живой документ находится в редакторе, остальные хранятся здесь снимками. */
import { el, $ } from './dom.js';
import { setText, markSaved, getSavedText, flushPending, onTitleChange, isDirty } from './editor.js';
import { newDocId } from './storage.js';
import { unlockDoc } from './locks.js';
import { initHistory, newHistory, useHistory } from './history.js';
import { t, onLangChange } from './i18n.js';

/** @type {{id, name, text, savedText, handle, mtime, scroll, pvScroll, sel}[]} */
const tabs = [];
let active = null;   // активная вкладка; null — показан экран «Недавние»
let previous = null; // куда вернуться при закрытии экрана «Недавние»
let io = { onEmpty() {}, getBinding: () => ({}), setBinding() {} }; // связь с files.js и empty-state.js
const bar = $('#tabs');

const tabDirty = (tab) => (tab === active ? isDirty() : tab.text.trim() !== '' && tab.text !== tab.savedText);
const tabName = (tab) => ((tab === active ? el.name.value : tab.name).trim() || 'untitled');

export const hasTab = (id) => tabs.some((x) => x.id === id);
export const anyDirty = () => tabs.some(tabDirty);

/** Запоминает состояние активного документа. */
function snapshot() {
  if (!active) return;
  flushPending();
  const { handle, mtime } = io.getBinding();
  Object.assign(active, {
    name: el.name.value, text: el.editor.value, savedText: getSavedText(), handle, mtime,
    scroll: el.editor.scrollTop, pvScroll: el.previewScroll.scrollTop,
    sel: [el.editor.selectionStart, el.editor.selectionEnd],
  });
  useHistory(null); // дальше текст в редакторе заменят: это не правка
}

/** Загружает вкладку в редактор. */
function load(tab) {
  active = tab;
  setText(tab.text, tab.name, tab.id);
  markSaved(tab.savedText);
  useHistory(tab.hist, el.editor.value);
  io.setBinding(tab.handle, tab.mtime);
  render();
  requestAnimationFrame(() => { // после выхода интерфейса из состояния «Недавние»
    if (active !== tab) return;
    el.editor.scrollTop = tab.scroll;
    el.previewScroll.scrollTop = tab.pvScroll;
    el.editor.setSelectionRange(...tab.sel);
    if (document.body.dataset.view !== 'view') el.editor.focus({ preventScroll: true });
  });
}

/** Открывает документ в новой вкладке (или переключается, если вкладка с таким id уже есть). */
export async function openInTab(spec) {
  if (spec.id && hasTab(spec.id)) { activate(spec.id); return; }
  snapshot();
  previous = null;
  const tab = {
    id: spec.id || newDocId(), name: spec.name, text: spec.text, savedText: spec.savedText ?? '',
    handle: spec.handle ?? null, mtime: spec.mtime ?? null, scroll: 0, pvScroll: 0, sel: [0, 0], hist: newHistory(spec.text),
  };
  tabs.push(tab);
  load(tab);
}

export function activate(id) {
  const tab = tabs.find((x) => x.id === id);
  if (!tab || tab === active) return;
  snapshot();
  load(tab);
}

/** Экран «Недавние» поверх открытых вкладок. */
export function showStart() {
  if (!active) return;
  snapshot();
  previous = active;
  active = null;
  io.onEmpty();
  render();
}

function leaveStart() {
  const back = tabs.includes(previous) ? previous : tabs[tabs.length - 1];
  if (back) load(back);
}

/** Закрывает вкладку. force — без вопроса и без записи автосохранения (для «Стереть»). */
export function closeTab(id = active?.id, { force = false } = {}) {
  const tab = tabs.find((x) => x.id === id);
  if (!tab) return false;
  if (tab === active && !force) snapshot();
  if (!force && tabDirty(tab) && !confirm(t('confirm.close'))) return false;

  const i = tabs.indexOf(tab);
  tabs.splice(i, 1);
  unlockDoc(tab.id);
  if (tab === previous) previous = null;
  if (tab === active) {
    useHistory(null);
    active = null;
    const next = tabs[i] || tabs[i - 1];
    if (next) load(next); else io.onEmpty();
  }
  render();
  return true;
}

/* ---------- отрисовка ---------- */
function paint(node, tab) {
  const text = `${tabDirty(tab) ? '• ' : ''}${tabName(tab)}`;
  node.title = tabName(tab);
  node.querySelector('.tab-name').textContent = text;
}

function makeTab(tab, isStart = false) {
  const node = document.createElement('div');
  node.className = `tab${isStart || tab === active ? ' active' : ''}${isStart ? ' tab-start' : ''}`;
  node.setAttribute('role', 'tab');
  node.draggable = !isStart; // вкладку «Недавние» не перетаскиваем
  node.innerHTML = '<span class="tab-name"></span><button class="tab-x" tabindex="-1">×</button>';
  node.querySelector('.tab-x').setAttribute('aria-label', t('tabs.close'));
  if (isStart) node.querySelector('.tab-name').textContent = t('tabs.start');
  else { node.dataset.id = tab.id; paint(node, tab); }
  return node;
}

function render() {
  bar.hidden = tabs.length === 0;
  const nodes = tabs.map((tab) => makeTab(tab));
  if (!active && tabs.length) nodes.push(makeTab(null, true));
  const add = document.createElement('button');
  add.className = 'tab-add';
  add.textContent = '+';
  add.title = t('tabs.add');
  bar.replaceChildren(...nodes, add);
  bar.querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** Имя и «•» активной вкладки обновляются без перерисовки всей полосы. */
function refreshActive() {
  if (!active) return;
  const node = bar.querySelector(`.tab[data-id="${CSS.escape(active.id)}"]`);
  if (node) paint(node, active);
}

function onTabClick(e, middle = false) {
  if (e.target.closest('.tab-add')) { if (!middle) showStart(); return; }
  const node = e.target.closest('.tab');
  if (!node) return;
  if (node.classList.contains('tab-start')) { if (middle || e.target.closest('.tab-x')) leaveStart(); return; }
  if (middle || e.target.closest('.tab-x')) closeTab(node.dataset.id);
  else activate(node.dataset.id);
}

/* ---------- перетаскивание вкладок ---------- */
let dragId = null;

/** Индекс вставки по положению курсора. */
function dropIndex(e) {
  const nodes = [...bar.querySelectorAll('.tab[data-id]')];
  const i = nodes.findIndex((n) => { const r = n.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; });
  return i < 0 ? nodes.length : i;
}

function clearDrop() {
  bar.querySelectorAll('.drop-before, .drop-after').forEach((n) => n.classList.remove('drop-before', 'drop-after'));
}

function endDrag() {
  dragId = null;
  clearDrop();
  bar.querySelector('.dragging')?.classList.remove('dragging');
}

function initDrag() {
  bar.addEventListener('dragstart', (e) => {
    const node = e.target.closest?.('.tab[data-id]');
    if (!node) return;
    dragId = node.dataset.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
    node.classList.add('dragging');
  });
  bar.addEventListener('dragover', (e) => {
    if (!dragId) return;
    e.preventDefault();
    clearDrop();
    const nodes = [...bar.querySelectorAll('.tab[data-id]')];
    const i = dropIndex(e);
    if (i < nodes.length) nodes[i].classList.add('drop-before');
    else nodes[nodes.length - 1]?.classList.add('drop-after');
    const r = bar.getBoundingClientRect(); // автопрокрутка у краёв полосы
    if (e.clientX < r.left + 40) bar.scrollLeft -= 14;
    else if (e.clientX > r.right - 40) bar.scrollLeft += 14;
  });
  bar.addEventListener('dragleave', (e) => { if (!bar.contains(e.relatedTarget)) clearDrop(); });
  bar.addEventListener('drop', (e) => {
    if (!dragId) return;
    e.preventDefault();
    const from = tabs.findIndex((x) => x.id === dragId);
    let to = dropIndex(e);
    if (from >= 0) {
      if (to > from) to--;
      tabs.splice(to, 0, ...tabs.splice(from, 1));
    }
    endDrag();
    render();
  });
  bar.addEventListener('dragend', endDrag);
}

export function initTabs(adapters) {
  io = adapters;
  initHistory();
  onTitleChange(refreshActive);
  onLangChange(render);
  bar.addEventListener('click', (e) => onTabClick(e));
  bar.addEventListener('auxclick', (e) => { if (e.button === 1) onTabClick(e, true); });
  bar.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // без автопрокрутки
  bar.addEventListener('wheel', (e) => { if (e.deltaY) { bar.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  initDrag();
  render();
}