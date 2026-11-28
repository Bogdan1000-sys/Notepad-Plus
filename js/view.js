/** Режимы отображения, тема и синхронная прокрутка. */
import { el, $, $$ } from './dom.js';
import { store } from './storage.js';
import { KEYS } from './config.js';

import { flushPending } from './editor.js';
import { isEmpty } from './empty-state.js';

let ready = false; // пока не закончилась initView, ширину не пересчитываем
let heldPx = 0; // ширина текста в просмотре в px, которую нужно сохранять
let peroid = [35, 80];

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

export function setView(view) {
  const prevHadPreview = document.body.dataset.view !== 'edit';
  // Запоминаем ширину только если просмотр был виден. В режиме «Редактор» значение остаётся прежним
  if (ready && prevHadPreview) heldPx = el.preview.getBoundingClientRect().width;

  document.body.dataset.view = view;
  $$('[data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === view));
  store.set(KEYS.view, view);

  // Пересчитываем только при включении «Просмотр» или «Вместе»
  if (ready && view !== 'edit' && heldPx) keepPixelWidth(heldPx);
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

function setWidth(percent) {
  const value = Math.min(peroid[1], Math.max(peroid[0], percent));
  document.documentElement.style.setProperty('--md-width', `${value}%`);
  $('#width').value = Math.round(value);
  $('#widthOut').textContent = `${Math.round(value)}%`;
  store.set(KEYS.width, value.toFixed(2));
}

function initWidth() {
  const saved = Number(store.get(KEYS.width));
  setWidth(saved >= peroid[0] && saved <= peroid[1] ? saved : Number($('#width').value));
  $('#width').addEventListener('input', (e) => setWidth(Number(e.target.value)));
}

export function initLeaveGuard() {
  window.addEventListener('beforeunload', (e) => {
    if (isEmpty()) return;
    flushPending();
    if (!el.editor.value.trim()) return;
    e.preventDefault();
    e.returnValue = '';
  });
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
}
