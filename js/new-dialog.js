/** Диалог «Новый файл»: спрашивает тип и возвращает 'md', 'txt' или null при отмене. */
import { $ } from './dom.js';

const dialog = $('#newDialog');

export function askNewFileType() {
  return new Promise((resolve) => {
    dialog.returnValue = ''; // при закрытии по Esc значение не должно остаться от прошлого раза
    dialog.addEventListener('close', () => resolve(dialog.returnValue || null), { once: true });
    dialog.showModal();
  });
}