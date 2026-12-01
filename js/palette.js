/** Colour palette picker: dropdown next to the theme button. Light/dark mode is handled by view.js. */
import { $ } from './dom.js';
import { store } from './storage.js';
import { KEYS } from './config.js';
import { t, onLangChange } from './i18n.js';


/** id must match a [data-palette] block in css/palettes.css. Names and moods: js/lang/*.js, keys palette.<id>. */
export const PALETTES = [
  // Original palettes
  'classic', 'ocean', 'forest', 'sunset', 'sakura', 'lavender', 'coffee', 'sepia', 'graphite', 'neon',
  // Nature & fresh colors
  'arctic', 'mint', 'lime', 'pine', 'desert', 'coral', 'peony',
  // Precious materials & metals
  'ruby', 'emerald', 'sapphire', 'amber', 'copper', 'gold',
  // Space & mysterious
  'abyss', 'astral', 'aurora', 'spectrum', 'moon', 'cosmos',
  // Digital & futuristic
  'cyber', 'matrix', 'electric', 'toxic',
  // Classic aesthetics
  'vintage', 'burgundy', 'slate',
];

const button = $('#palette');
const menu = $('#paletteMenu');
const items = [];

/** Иконка вкладки под палитру: res/favicons/<id>.png. Ссылку пересоздаём: так её подхватывают все браузеры. */
function setFavicon(id) {
  const link = document.createElement('link');
  link.rel = 'icon';
  link.type = 'image/png';
  link.href = `res/favicons/${id}.png`;
  document.querySelector('link[rel~="icon"]')?.remove();
  document.head.appendChild(link);
}

function applyPalette(id) {
  document.documentElement.dataset.palette = id;
  setFavicon(id);
  items.forEach((item) => item.setAttribute('aria-checked', String(item.dataset.palette === id)));
  store.set(KEYS.palette, id);
}

function placeMenu() {
  const r = button.getBoundingClientRect();
  const left = r.right - menu.offsetWidth; // right edges aligned, but never leave the window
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

/** Подписывает пункты меню на текущем языке. */
function labelItems() {
  for (const item of items) {
    const [name, mood] = t(`palette.${item.dataset.palette}`);
    item.querySelector('.pal-name').textContent = name;
    item.querySelector('.pal-mood').textContent = mood;
  }
}

export function initPalette() {
  for (const id of PALETTES) {
    const item = document.createElement('button');
    item.className = 'pal-item';
    item.type = 'button';
    item.dataset.palette = id;
    item.setAttribute('role', 'menuitemradio');
    item.innerHTML = '<span class="pal-sw"></span><span><span class="pal-name"></span><span class="pal-mood"></span></span>';
    item.addEventListener('click', () => applyPalette(id)); // the menu stays open: easy to compare
    menu.appendChild(item);
    items.push(item);
  }

  labelItems();
  onLangChange(labelItems);

  const saved = store.get(KEYS.palette);
  applyPalette(PALETTES.includes(saved) ? saved : 'classic');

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