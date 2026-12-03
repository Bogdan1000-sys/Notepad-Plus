/** Режимы отображения, тема и синхронная прокрутка. */
import { el, $, $$ } from './dom.js';
import { store } from './storage.js';
import { KEYS } from './config.js';

import { flushPending } from './editor.js';
import { isEmpty } from './empty-state.js';
import { anyDirty } from './tabs.js';
import { captureScroll, restoreScroll } from './scroll-sync.js';

let ready = false; // пока не закончилась initView, ширину не пересчитываем
let heldPx = 0; // ширина текста в просмотре в px, которую нужно сохранять
let preferred = 'split'; // режим, который выбрал пользователь (действует для .md)

const PERIOD_WIDTH = [35, 80];
const LOCK_WIDTH = { view: 38, split: 80 }; // ширина, которую удерживает замок

let widthLock = store.get(KEYS.widthLock) === '1';

/** Ширина контентной области окна просмотра в px (0, если панель скрыта). */
function previewContentWidth() {
  const box = el.previewScroll;
  const cs = getComputedStyle(box);
  return Math.max(0, box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
}

/** Пересчитывает проценты так, чтобы текст остался прежней ширины в px. */
function keepPixelWidth(px) {
  const available = previewContentWidth(); // читаем после смены режима, браузер пересчитает раскладку
  if (available) setWidth((px / available) * 100);
}

export function setView(view, { remember = true } = {}) {
  if (ready) captureScroll(); // remember the reading position while the old layout is still there
  const prevHadPreview = document.body.dataset.view !== 'edit';
  // Запоминаем ширину только если просмотр был виден. В режиме «Редактор» значение остаётся прежним
  if (ready && prevHadPreview) heldPx = el.preview.getBoundingClientRect().width;

  document.body.dataset.view = view;
  $$('[data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === view));
  if (remember) { preferred = view; store.set(KEYS.view, view); } // принудительный режим для .txt не запоминаем

  // Пересчитываем только при включении «Просмотр» или «Вместе»
  if (view !== 'edit') {
    if (widthLock) setWidth(LOCK_WIDTH[view], false);
    else if (ready && heldPx) keepPixelWidth(heldPx);
  }
  if (ready) restoreScroll();
}

function applyTheme(theme, el) {
  document.documentElement.dataset.theme = theme;
  el.textContent = theme == 'dark' ? "☽" : "✴︎";
  store.set(KEYS.theme, theme);
}

function toggleTheme(el) {
  const current = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
  applyTheme(current === 'dark' ? 'light' : 'dark', el);  
}

function setWidth(percent, save = true) {
  const value = Math.min(PERIOD_WIDTH[1], Math.max(PERIOD_WIDTH[0], percent));
  document.documentElement.style.setProperty('--md-width', `${value}%`);
  $('#width').value = Math.round(value);
  $('#widthOut').textContent = `${Math.round(value)}%`;
  if (save) store.set(KEYS.width, value.toFixed(2)); // навязанную замком ширину не запоминаем
}

function applyLockedWidth() {
  const w = LOCK_WIDTH[document.body.dataset.view];
  if (widthLock && w) setWidth(w, false);
}

function paintLock() {
  const btn = $('#widthLock');
  btn.setAttribute('aria-pressed', String(widthLock));
  btn.textContent = widthLock ? '🔒' : '🔓';
  $('#width').disabled = widthLock;
}

function setLock(on) {
  widthLock = on;
  store.set(KEYS.widthLock, on ? '1' : '0');
  if (on) applyLockedWidth();
  else {
    const saved = Number(store.get(KEYS.width)); // возвращаем выбранную вручную ширину
    if (saved >= PERIOD_WIDTH[0] && saved <= PERIOD_WIDTH[1]) setWidth(saved);
  }
  paintLock();
}

function initWidth() {
  const saved = Number(store.get(KEYS.width));
  setWidth(saved >= PERIOD_WIDTH[0] && saved <= PERIOD_WIDTH[1] ? saved : Number($('#width').value));
  $('#width').addEventListener('input', (e) => setWidth(Number(e.target.value)));
  $('#widthLock').addEventListener('click', () => setLock(!widthLock));
  paintLock();
  applyLockedWidth();
}

export function initLeaveGuard() {
  window.addEventListener('beforeunload', (e) => {
    if (isEmpty()) return;
    flushPending();
    if (!anyDirty()) return;
    e.preventDefault();
    e.returnValue = '';
  });
}

/** Markdown — это .md, .markdown и имя без расширения (оно сохраняется как .md). Всё остальное — простой текст. */
const docType = (name) => {
  const n = name.trim();
  return /\.[^.\s]*$/.test(n) && !/\.(md|markdown)$/i.test(n) ? 'txt' : 'md';
};

function applyType() {
  const type = isEmpty() ? 'md' : docType(el.name.value);
  document.body.dataset.type = type;
  const view = type === 'txt' ? 'edit' : preferred;
  if (document.body.dataset.view !== view) setView(view, { remember: false });
}

export function initView() {
  const theme = store.get(KEYS.theme) ||
  (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
  applyTheme(theme, $('#theme'));

  const saved = store.get(KEYS.view);
  setView(saved || (matchMedia('(max-width:700px)').matches ? 'edit' : 'split'));

  $$('[data-v]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.v)));
  $('#theme').addEventListener('click', function() {
    toggleTheme($('#theme'))
  });
  initWidth();
  ready = true;

  el.name.addEventListener('change', applyType); // срабатывает по Enter или при уходе из поля
  el.name.addEventListener('keydown', (e) => { if (e.key === 'Enter') el.name.blur(); });
  el.name.addEventListener('namechange', applyType);
  applyType();
}
