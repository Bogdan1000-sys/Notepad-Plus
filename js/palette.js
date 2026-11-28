/** Colour palette picker: dropdown next to the theme button. Light/dark mode is handled by view.js. */
import { $ } from './dom.js';
import { store } from './storage.js';
import { KEYS } from './config.js';


/** id must match a [data-palette] block in css/palettes.css. */
export const PALETTES = [
  // Original palettes
  { id: 'classic',  name: 'Классика',     mood: 'Рабочий настрой' },
  { id: 'ocean',    name: 'Океан',        mood: 'Спокойствие' },
  { id: 'forest',  name: 'Хвоя',         mood: 'Фокус' },
  { id: 'sunset',  name: 'Закат',        mood: 'Тепло' },
  { id: 'sakura',  name: 'Сакура',       mood: 'Нежность' },
  { id: 'lavender',name: 'Лаванда',      mood: 'Мечтательность' },
  { id: 'coffee',  name: 'Кофе',         mood: 'Уют' },
  { id: 'sepia',   name: 'Сепия',        mood: 'Чтение' },
  { id: 'graphite',name: 'Графит',       mood: 'Строгость' },
  { id: 'neon',    name: 'Неон',         mood: 'Энергия' },

  // Nature & fresh colors
  { id: 'arctic',  name: 'Арктика',      mood: 'Свежесть' },
  { id: 'mint',    name: 'Мята',          mood: 'Лёгкость' },
  { id: 'lime',    name: 'Лайм',         mood: 'Бодрость' },
  { id: 'pine',    name: 'Сосна',        mood: 'Уединение' },
  { id: 'desert',  name: 'Пустыня',      mood: 'Безмятежность' },
  { id: 'coral',   name: 'Коралл',       mood: 'Жизнерадостность' },
  { id: 'peony',   name: 'Пион',         mood: 'Романтика' },

  // Precious materials & metals
  { id: 'ruby',    name: 'Рубин',        mood: 'Решительность' },
  { id: 'emerald', name: 'Изумруд',      mood: 'Роскошь' },
  { id: 'sapphire',name: 'Сапфир',       mood: 'Благородство' },
  { id: 'amber',   name: 'Янтарь',       mood: 'Энергичность' },
  { id: 'copper',  name: 'Медь',         mood: 'Мастерство' },
  { id: 'gold',    name: 'Золото',       mood: 'Престиж' },

  // Space & mysterious
  { id: 'abyss',   name: 'Бездна',       mood: 'Неизведанное' },
  { id: 'astral',  name: 'Астрал',       mood: 'Таинственность' },
  { id: 'aurora',  name: 'Аврора',       mood: 'Волшебство' },
  { id: 'spectrum',name: 'Спектр',       mood: 'Многогранность' },
  { id: 'moon',    name: 'Лунный свет',  mood: 'Созерцание' },
  { id: 'cosmos',  name: 'Космос',       mood: 'Бесконечность' },

  // Digital & futuristic
  { id: 'cyber',   name: 'Кибер',        mood: 'Технологичность' },
  { id: 'matrix',  name: 'Матрица',      mood: 'Цифровой мир' },
  { id: 'electric',name: 'Электрик',     mood: 'Динамика' },
  { id: 'toxic',   name: 'Токсин',       mood: 'Опасность' },

  // Classic aesthetics
  { id: 'vintage', name: 'Винтаж',       mood: 'Ностальгия' },
  { id: 'burgundy',name: 'Бордо',        mood: 'Элегантность' },
  { id: 'slate',   name: 'Сланец',       mood: 'Сдержанность' },
];

const button = $('#palette');
const menu = $('#paletteMenu');
const items = [];

function applyPalette(id) {
  document.documentElement.dataset.palette = id;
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

export function initPalette() {
  for (const { id, name, mood } of PALETTES) {
    const item = document.createElement('button');
    item.className = 'pal-item';
    item.type = 'button';
    item.dataset.palette = id;
    item.setAttribute('role', 'menuitemradio');
    item.innerHTML = '<span class="pal-sw"></span><span><span class="pal-name"></span><span class="pal-mood"></span></span>';
    item.querySelector('.pal-name').textContent = name;
    item.querySelector('.pal-mood').textContent = mood;
    item.addEventListener('click', () => applyPalette(id)); // the menu stays open: easy to compare
    menu.appendChild(item);
    items.push(item);
  }

  const saved = store.get(KEYS.palette);
  applyPalette(PALETTES.some((p) => p.id === saved) ? saved : 'classic');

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