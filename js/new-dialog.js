/** Диалог «Новый файл»: возвращает имя файла с расширением (например 'notes.md') или null при отмене. */
import { $ } from './dom.js';
import { store } from './storage.js';
import { KEYS } from './config.js';

const dialog = $('#newDialog');
const nameInput = $('#newName');
const nameBox = nameInput.parentElement;
const extInput = $('#customExt');
const extBox = extInput.parentElement;
const typeButtons = dialog.querySelectorAll('[data-ext]');
const EXT = /^[a-z0-9]{1,10}$/;
const BAD_NAME = /[\\/:*?"<>|\x00-\x1f]/;

let selected = 'md'; // 'md' | 'txt' | 'custom'

function select(kind) {
  selected = kind;
  typeButtons.forEach((b) => b.classList.toggle('sel', b.dataset.ext === kind));
  extBox.classList.toggle('sel', kind === 'custom');
}

function create() {
  let ext = selected;
  if (selected === 'custom') {
    ext = extInput.value.trim().replace(/^\.+/, '').toLowerCase();
    if (!EXT.test(ext)) { extBox.classList.add('bad'); extInput.focus(); return; }
  }
  const base = nameInput.value.trim().replace(/[. ]+$/, '') || 'untitled';
  if (BAD_NAME.test(base)) { nameBox.classList.add('bad'); nameInput.focus(); return; }
  store.set(KEYS.newType, ext);
  dialog.close(`${base}.${ext}`); // значение уйдёт в returnValue
}

typeButtons.forEach((b) => b.addEventListener('click', () => select(b.dataset.ext)));
extInput.addEventListener('focus', () => select('custom'));
extInput.addEventListener('input', () => { select('custom'); extBox.classList.remove('bad'); });
nameInput.addEventListener('input', () => nameBox.classList.remove('bad'));
for (const input of [nameInput, extInput]) {
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); // иначе форма «нажмёт» кнопку «Отмена»
    create();
  });
}
$('#newCreate').addEventListener('click', create);

export function askNewFileType() {
  return new Promise((resolve) => {
    const last = store.get(KEYS.newType) || 'md'; // по умолчанию выбран тип последнего файла
    if (last === 'md' || last === 'txt') { extInput.value = ''; select(last); }
    else { extInput.value = last; select('custom'); }
    nameInput.value = 'untitled';
    nameBox.classList.remove('bad');
    extBox.classList.remove('bad');
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue || null), { once: true });
    dialog.showModal();
    nameInput.select(); // можно сразу печатать своё имя
  });
}