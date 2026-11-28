/** Доступ к DOM: селекторы, ссылки на ключевые элементы, мелкие утилиты. */
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const el = {
  main: $('#main'),
  editor: $('#ed'),
  preview: $('#out'),
  previewScroll: $('#pv'),
  name: $('#name'),
  toolbar: $('#tb'),
  fileInput: $('#file'),
  pos: $('#pos'),
  stats: $('#stats'),
  bound: $('#bound'),
  state: $('#state'),
  toast: $('#toast'),
};

/** Экранирует &, < и > для вставки текста в HTML. */
export const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

let toastTimer;
/** Показывает короткое уведомление внизу окна. */
export function toast(message) {
  el.toast.textContent = message;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1600);
}
