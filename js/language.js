/** Выбор языка: кнопка в шапке и выпадающее меню. */
import { $ } from './dom.js';
import { LANGS, getLang, setLang, onLangChange } from './i18n.js';

const button = $('#lang');
const menu = $('#langMenu');
const items = [];

function placeMenu() {
  const r = button.getBoundingClientRect();
  const left = r.right - menu.offsetWidth; // правые края совпадают, но меню не выходит за окно
  menu.style.top = `${r.bottom + 6}px`;
  menu.style.left = `${Math.max(8, Math.min(left, innerWidth - menu.offsetWidth - 8))}px`;
}

function openMenu() {
  menu.hidden = false;
  placeMenu();
  button.setAttribute('aria-expanded', 'true');
  (items.find((i) => i.getAttribute('aria-checked') === 'true') || items[0]).focus();
}

function closeMenu(returnFocus = false) {
  if (menu.hidden) return;
  menu.hidden = true;
  button.setAttribute('aria-expanded', 'false');
  if (returnFocus) button.focus();
}

/** Подпись на кнопке и галочка в меню. */
function refresh() {
  const lang = LANGS.find((l) => l.id === getLang());
  button.textContent = lang.code;
  items.forEach((i) => i.setAttribute('aria-checked', String(i.dataset.lang === lang.id)));
}

export function initLanguage() {
  for (const { id, name, code } of LANGS) {
    const item = document.createElement('button');
    item.className = 'lang-item';
    item.type = 'button';
    item.dataset.lang = id;
    item.setAttribute('role', 'menuitemradio');
    item.innerHTML = '<span class="lang-code"></span><span class="lang-name"></span>';
    item.querySelector('.lang-code').textContent = code;
    item.querySelector('.lang-name').textContent = name;
    item.addEventListener('click', () => { setLang(id); closeMenu(true); });
    menu.appendChild(item);
    items.push(item);
  }
  refresh();
  onLangChange(refresh);

  button.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()));
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !button.contains(e.target)) closeMenu();
  });
  menu.addEventListener('keydown', (e) => {
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });
  addEventListener('resize', () => { if (!menu.hidden) placeMenu(); });
}