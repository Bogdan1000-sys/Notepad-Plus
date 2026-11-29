/** Крышка поверх рабочей области: прячет документ, пока он не готов, чтобы он не «дёргался». */
import { el } from './dom.js';

/** Выполняет task под крышкой. Крышка снимается в любом случае, и только когда готовый документ отрисован. */
export async function withCover(task) {
  el.main.classList.add('loading');
  try {
    return await task();
  } finally {
    // два кадра: нумерация строк и подсветка успевают измериться под крышкой, а не после неё
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    el.main.classList.remove('loading');
  }
}