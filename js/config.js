/** Ключи localStorage. */
export const KEYS = {
  doc: 'mdedit:doc',
  docs: 'mdedit:docs',
  view: 'mdedit:view',
  theme: 'mdedit:theme',
  width: 'mdedit:width',
  palette: 'mdedit:palette',
  lang: 'mdedit:lang',
  toolbar: 'mdedit:toolbar',
  widthLock: 'mdedit:widthLock',
  newType: 'mdedit:newType',
};

/** Текст, который показывается при первом запуске. */
export const SAMPLE = `# Добро пожаловать

Это **Markdown-редактор** с живым просмотром. Пишите слева — результат появляется справа.

## Что умеет

- Панель форматирования и горячие клавиши (*Ctrl+B*, *Ctrl+I*, *Ctrl+K*)
- Правка прямо в окне просмотра (попробуйте напечатать что-нибудь справа)
- Ctrl+S сохраняет в тот же файл, который вы открыли
- Автосохранение в браузере
- Продолжение списков по Enter, Tab для отступа
- Светлая и тёмная тема

## Пример

> Хороший редактор не мешает писать.

\`\`\`js
function hello(name){
  return \`Привет, \${name}!\`;
}
\`\`\`

| Клавиша  | Действие        |
|----------|-----------------|
| Ctrl+S   | Сохранить файл  |
| Ctrl+O   | Открыть файл    |

- [x] Написать редактор
- [ ] Написать что-нибудь в нём
`;
