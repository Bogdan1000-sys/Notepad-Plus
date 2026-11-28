/** Локализация интерфейса. Словари: js/lang/*.js. В HTML строки помечаются data-i18n*, в JS берутся через t(). */
import { store } from './storage.js';
import { KEYS } from './config.js';
import { ru } from './lang/ru.js';
import { en } from './lang/en.js';

export const LANGS = [
  { id: 'ru', name: 'Русский', code: 'RU', dict: ru },
  { id: 'en', name: 'English', code: 'EN', dict: en },
];
const FALLBACK = 'ru';

let current = FALLBACK;
const listeners = [];

export const getLang = () => current;

/** Подписка на смену языка (для динамических строк, которые HTML-атрибутами не покрыть). */
export const onLangChange = (fn) => listeners.push(fn);

/** Перевод по ключу. {name} заменяется значением из params. Нет ключа → русский → сам ключ. */
export function t(key, params) {
  const dict = LANGS.find((l) => l.id === current).dict;
  const value = dict[key] ?? ru[key] ?? key;
  if (typeof value !== 'string' || !params) return value; // массивы (палитры) отдаются как есть
  return Object.entries(params).reduce((text, [k, v]) => text.replaceAll(`{${k}}`, v), value);
}

/** Меняет первый непустой текстовый узел, не трогая вложенные элементы (<span> внутри кнопки). */
function setFirstText(node, text) {
  const first = [...node.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim());
  if (first) first.nodeValue = text;
  else node.prepend(text);
}

const ATTRS = {
  'data-i18n-title': 'title',
  'data-i18n-aria': 'aria-label',
  'data-i18n-placeholder': 'placeholder',
};

/** Переводит всё, что помечено в HTML. */
export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((n) => setFirstText(n, t(n.dataset.i18n)));
  for (const [dataAttr, attr] of Object.entries(ATTRS)) {
    root.querySelectorAll(`[${dataAttr}]`).forEach((n) => n.setAttribute(attr, t(n.getAttribute(dataAttr))));
  }
}

export function setLang(id, { save = true } = {}) {
  current = LANGS.some((l) => l.id === id) ? id : FALLBACK;
  document.documentElement.lang = current;
  // Текст подсказки при перетаскивании файла живёт в CSS (layout.css: .drop::after)
  document.documentElement.style.setProperty('--drop-text', JSON.stringify(t('drop')));
  applyStatic();
  if (save) store.set(KEYS.lang, current);
  listeners.forEach((fn) => fn(current));
}

/** Сохранённый язык → язык браузера → русский. */
export function initI18n() {
  const browser = (navigator.language || '').slice(0, 2);
  const saved = store.get(KEYS.lang);
  setLang(saved || (LANGS.some((l) => l.id === browser) ? browser : FALLBACK), { save: false });
}