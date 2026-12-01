/** Диалог «Новый файл»: возвращает 'md', 'txt', своё расширение (например 'py') или null при отмене. */
import { $ } from './dom.js';

const dialog = $('#newDialog');
const input = $('#customExt');
const row = input.parentElement;
const EXT = /^[a-z0-9]{1,10}$/;

function submitCustom() {
  const ext = input.value.trim().replace(/^\.+/, '').toLowerCase();
  if (!EXT.test(ext)) { row.classList.add('bad'); input.focus(); return; }
  dialog.close(ext); // значение уйдёт в returnValue
}

$('#customCreate').addEventListener('click', submitCustom);
input.addEventListener('input', () => row.classList.remove('bad'));
input.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault(); // иначе форма «нажмёт» первую кнопку (Markdown)
  submitCustom();
});

export function askNewFileType() {
  return new Promise((resolve) => {
    input.value = '';
    row.classList.remove('bad');
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue || null), { once: true });
    dialog.showModal();
  });
}