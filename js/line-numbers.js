/** Номера строк рядом с редактором. Учитывает перенос длинных строк. */
import { el, $ } from './dom.js';

const ed = el.editor;
const gutter = $('#gutter');
const inner = document.createElement('div'); // двигается вслед за прокруткой
gutter.appendChild(inner);

// Невидимая копия текста: по ней измеряем высоту каждой строки с учётом переноса
const mirror = document.createElement('div');
mirror.className = 'mirror';
ed.parentElement.appendChild(mirror);

const COPIED_STYLES = [
  'fontFamily', 'fontSize', 'fontWeight', 'lineHeight',
  'letterSpacing', 'tabSize', 'paddingLeft', 'paddingRight',
  'fontStyle', 'wordSpacing', 'fontVariantLigatures', 'fontFeatureSettings',
];

let frame = 0;
let lastKey = '';
let current = -1;

/** Последняя измеренная раскладка: высоты строк и верхний отступ (px). Нужна подсветке строк. */
export const layout = { heights: [], paddingTop: 0 };
const layoutListeners = [];
export function onLayout(fn) { layoutListeners.push(fn); }

/** Высота каждой строки в пикселях или null, если редактор скрыт. */
function measureLines() {
  if (!ed.clientWidth) return null;
  const cs = getComputedStyle(ed);
  COPIED_STYLES.forEach((p) => { mirror.style[p] = cs[p]; });
  
  const scrollbar = ed.offsetWidth - ed.clientWidth;
  mirror.style.width = `${ed.getBoundingClientRect().width - scrollbar}px`;

  const frag = document.createDocumentFragment();
  for (const line of ed.value.split('\n')) {
    const row = document.createElement('div');
    row.textContent = line || '\u200b'; // пустая строка тоже должна иметь высоту
    frag.appendChild(row);
  }
  mirror.textContent = '';
  mirror.appendChild(frag);
  return [...mirror.children].map((row) => row.getBoundingClientRect().height);
}

function render() {
  frame = 0;
  const heights = measureLines();
  if (!heights) return;

  const paddingTop = getComputedStyle(ed).paddingTop;
  const key = `${paddingTop}|${heights.join(',')}`;
  if (key === lastKey) return; // ничего не изменилось
  lastKey = key;

  layout.heights = heights;
  layout.paddingTop = parseFloat(paddingTop);

  const digits = Math.max(2, String(heights.length).length);
  gutter.style.width = `calc(${digits}ch + 24px)`;
  inner.style.paddingTop = paddingTop;

  const frag = document.createDocumentFragment();
  heights.forEach((h, i) => {
    const num = document.createElement('div');
    num.textContent = i + 1;
    num.style.height = `${h}px`;
    frag.appendChild(num);
  });
  inner.textContent = '';
  inner.appendChild(frag);

  current = -1;
  markCurrent();
  syncScroll();

  layoutListeners.forEach((fn) => fn());
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(render);
}

function syncScroll() {
  inner.style.transform = `translateY(${-ed.scrollTop}px)`;
}

/** Подсвечивает номер строки, где стоит курсор. */
function markCurrent() {
  const line = ed.value.slice(0, ed.selectionStart).split('\n').length - 1;
  if (line === current) return;
  inner.children[current]?.classList.remove('cur');
  inner.children[line]?.classList.add('cur');
  current = line;
}

export function initLineNumbers() {
  // 'textset' шлёт editor.js, когда текст меняется программно (открытие файла, правка в просмотре)
  ['input', 'textset'].forEach((type) => ed.addEventListener(type, schedule));
  ['keyup', 'click', 'select'].forEach((type) => ed.addEventListener(type, markCurrent));
  ed.addEventListener('scroll', syncScroll);
  gutter.addEventListener('wheel', (e) => { ed.scrollTop += e.deltaY; });

  new ResizeObserver(schedule).observe(ed); // смена ширины, режима, переноса
  document.fonts?.ready.then(schedule);     // шрифт загрузился — метрики изменились
  document.fonts?.addEventListener('loadingdone', schedule); // шрифт мог догрузиться уже после открытия файла
  schedule();
}