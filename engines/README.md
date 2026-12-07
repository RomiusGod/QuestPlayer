# Движки QuestPlayer

Интерпретаторы живут здесь, а не в `QuestPlayer.html`. Ядро страницы не содержит
кода VM: движок лежит отдельным файлом и выполняется только когда пользователь
открыл игру его формата. До этого в памяти лежат только ядро и UI.

```
QuestPlayer.html        ядро: UI, палитра, i18n, сейвы, мост, загрузчик, реестр движков
engines/
  glulx.js              GlkOte + Quixe + Glk + Dialog + Blorb + GiDispa + GiLoad
  zmachine.js           GlkOte + Glk + Dialog + Blorb + GiDispa + GiLoad + ZVM
  tads.js               GlkOte + Dialog + TADS 3.1.3 (emglken, WebAssembly)
  tads.wasm             сам интерпретатор TADS, грузится движком рядом с собой
  hugo.js               GlkOte + Dialog + Hugo 3.1.06 (emglken, WebAssembly)
  hugo.wasm             сам интерпретатор Hugo
  scare.js              GlkOte + Dialog + Scare 1.3.10 для ADRIFT (emglken, WebAssembly)
  scare.wasm            сам интерпретатор Scare
  README.md             этот файл
```

Glk-слой (GlkOte, Glk, Dialog, Blorb, GiDispa, GiLoad) лежит в обоих файлах:
движок должен работать сам, без второго движка на странице — так и остаётся
ленивость: открыли Glulx — загружен `glulx.js`, открыли Z-игру — `zmachine.js`.

Один файл на движок. Не дробить `engines/glulx.js` на `glkote.js` + `quixe.js`:
ленивость достигается на уровне движка, а не библиотек.

## Реестр (в ядре)

Две таблицы: `FORMATS` — как узнать файл, `ENGINES` — чем его запускать.

```js
var FORMATS = {
  glulx:    { name: 'Glulx',     ext: ['gblorb', 'blorb', 'ulx', 'blb'] },
  zmachine: { name: 'Z-machine', ext: ['zblorb', 'z1', …, 'z8'] },
  tads:     { name: 'TADS',      ext: ['t3', 'gam'] },
  hugo:     { name: 'Hugo',      ext: ['hex'] },
  adrift:   { name: 'ADRIFT',    ext: ['taf'] }
};

var ENGINES = {
  glulx: [
    { id: 'quixe', file: 'engines/glulx.js', global: 'GlulxEngine',
      name: 'Glulx', version: '2.2.6' }
  ],
  zmachine: [
    { id: 'zvm', file: 'engines/zmachine.js', global: 'ZMachineEngine',
      name: 'ZVM', version: '1.1.6' }
  ],
  tads: [
    { id: 'tads', file: 'engines/tads.js', global: 'TadsEngine',
      name: 'TADS', version: '3.1.3' }
  ],
  hugo: [
    { id: 'hugo', file: 'engines/hugo.js', global: 'HugoEngine',
      name: 'Hugo', version: '3.1.06' }
  ],
  adrift: [
    { id: 'scare', file: 'engines/scare.js', global: 'ScareEngine',
      name: 'ADRIFT', version: '1.3.10' }
  ]
};
```

Ключ `ENGINES` — формат, значение — **массив**: уже сейчас, чтобы в будущем
можно было держать несколько движков одного формата (`quixe` и `git`) без смены
структуры. `cfg.preferredEngine[format]` выбирает движок из массива; если не
задан — первый.

Отсюда же берутся фильтр в выборе файла (`accept`) и текст ошибки: в сообщении
`unknownFormat` перечислены только форматы, у которых есть движок. Добавили
движок — сообщение и фильтр обновились сами, разметку и тексты править не нужно.

Определение формата — `detectFormat(u8, filename)` в ядре: сначала расширение по
`FORMATS`, потом сигнатура (Glul в первых байтах, `FORM…IFRS` + `GLUL` или
`ZCOD` внутри Blorb). Не распознано → `unknownFormat`; формат есть, движка нет →
`formatUnsupported`.

### Как добавить движок или формат

1. Ещё один движок существующего формата (второй вариант Glulx, новый
   Z-интерпретатор): положить файл в `engines/`, зарегистрировать
   `window.<global>` по контракту ниже, дописать элемент в массив нужного
   формата в `ENGINES`. Больше ничего.
2. Новый формат: строка в `FORMATS` (`name` + `ext`) и запись в `ENGINES`.
   Пока движка нет — файл всё равно распознаётся и получает понятное
   «формат пока не поддерживается», а не «не понял, что это».

## Контракт модуля

`engines/<id>.js` — IIFE, который по загрузке регистрирует `window.<global>`
(для Glulx — `window.GlulxEngine`, для Z-machine — `window.ZMachineEngine`):

```js
window.GlulxEngine = {
  id: 'glulx',
  name: 'Glulx',
  version: '2.2.6',

  /* id папки сейвов по байтам игры. Вызывается ДО init. */
  getSignature: function (u8) { /* → 'строка' */ },

  /* Запуск игры. opts: { gameBytes, gameId, localize, onReady, onError } */
  init: function (opts) { /* …; opts.onReady() */ }
};
```

Обязательны `init` и `getSignature`. `init` обязан вызвать
`onReady` после старта игры или `onError(message)` при ошибке — ядро по
`onReady` включает патч сейвов, быстрые кнопки, автосохранение и т.п.

Модуль **не знает** про интерфейс плеера: палитру, i18n, кнопки, свои сейвы он
не трогает. Разрешённый DOM — `#gameport`/`#windowport` (через GlkOte).

Если GlkOte пишет фатальную ошибку (`glkote_error`), движок отдаёт текст
ядру через необязательный хук `window.__tqEngineError(msg)` — ядро переводит
его в понятное сообщение, показывает подсказку и убирает «Запускаю игру...».
Без хука текст остаётся только в панели ошибок GlkOte.
Строки интерфейса движка приходят в `opts.localize` (карта ключ → текст).

Если движку нужен файл рядом с собой (у TADS это `tads.wasm`), ядро перед
`eval` кладёт адрес загруженного модуля в `window.__tqEngineFile`, и движок
считает путь от него. Ассет кладётся рядом в `engines/` и попадает в APK тем же
`pack.ps1`, что и остальные ассеты.

На время работы модуль оставляет в `window` имена, которых ждёт сам GiLoad
(`GlkOteClass`, `BlorbClass`, `GiDispaClass`, инстансы `GlkOte`, `Quixe`,
`Dialog`, `Glk`, `GiLoad`) — ядро использует `Dialog` для патча сейвов и
`Quixe.get_signature()` для уточнения id игры.

## Правила

- Не ESM и не `import()`: Quixe и GlkOte — классические скрипты.
- Не подключать движки тегом `<script>` в HTML: смысл в ленивой загрузке.
- `eval` обязателен (`(0, eval)(code)`), поэтому CSP без `'unsafe-eval'` сломает загрузку.
- Не грузить все движки сразу и не забывать `engineCache` — иначе двойной `eval`.

Перезагрузка страницы нужна только для смены игры: загруженный движок в памяти
не сбросить, поэтому `reloadToPicker()` вызывается лишь когда движок уже
стартовал (`gameLoadAttempted`). Файл не того формата движка не грузит —
выбор следующего файла идёт в той же странице, без перезагрузки.

## Пример: как подключён Z-machine

1. `engines/zmachine.js` регистрирует `window.ZMachineEngine` с тем же
   контрактом (`init`, `getSignature`).
2. В `ENGINES` ядра — запись:

```js
zmachine: [
  { id: 'zvm', file: 'engines/zmachine.js', global: 'ZMachineEngine',
    name: 'ZVM', version: '1.1.6' }
]
```

Больше ничего править не нужно: `detectFormat` возвращает `zmachine`
для `.z1`–`.z8` и для Blorb с чанком `ZCOD`, `loadEngine` подхватывает id.

## Пример: как подключён TADS

TADS устроен иначе: интерпретатор — не JavaScript, а WebAssembly-сборка
(`tads.wasm`, emglken), поэтому файлов два. `engines/tads.js` — GlkOte, Dialog,
клей emglken и `window.TadsEngine`; сам движок лежит рядом.

```js
tads: [
  { id: 'tads', file: 'engines/tads.js', global: 'TadsEngine',
    name: 'TADS', version: '3.1.3' }
]
```

`detectFormat` узнаёт TADS по `T3-image` (TADS 3) и `TADS2 bin` (TADS 2), а также
по расширениям `.t3` и `.gam`. Сейвы TADS — свой формат (`TADS2 save`,
`T3-state`), а не Quetzal, поэтому ядро проверяет файл сейва с оглядкой на
формат игры. Файлы движок читает и пишет через тот же `Dialog`, что и остальные,
так что папка сейвов, «Данные игр» и экспорт работают без отдельного кода.

Лицензии: GlkOte и Dialog — MIT (© Andrew Plotkin), клей emglken — MIT
(© Dannii Willis), сам TADS 3 — GPL-2.0 (© Michael J. Roberts). Поэтому сборка с
TADS распространяется целиком по GPL-2.0; см. `LICENSE` и
`licenses/GPL-2.0.txt`. Скрипты пересборки движка — `tools/emglken-build/`.

## Пример: как подключены Hugo и ADRIFT 4

Оба — такие же сборки emglken, что и TADS: GlkOte, Dialog, клей и
`window.<Vm>Engine` в одном файле, интерпретатор — рядом в `.wasm`.

```js
hugo: [
  { id: 'hugo', file: 'engines/hugo.js', global: 'HugoEngine',
    name: 'Hugo', version: '3.1.06' }
],
adrift: [
  { id: 'scare', file: 'engines/scare.js', global: 'ScareEngine',
    name: 'ADRIFT', version: '1.3.10' }
]
```

- **Hugo** узнаётся по расширению `.hex`: магии в файле нет, первый байт —
  требуемая версия движка. Поэтому `detectFormat` для Hugo опирается только на
  расширение, а `getSignature` строит id папки сейвов из размера и хеша файла.
  Сейв Hugo — свой формат («IS» и дата компиляции), его узнаёт `isHugoSave`.
- **ADRIFT 4** узнаётся по сигнатуре в первых 14 байтах (версии 4.00, 3.90 и
  3.80) и по расширению `.taf`. Пятая версия Scare не поддерживается — ядро
  говорит об этом отдельным сообщением до запуска движка. Сейв Scare —
  zlib-поток без магии.

Лицензии: Hugo — BSD-2-Clause (© Kent Tessman), Scare — GPL-2.0
(© Simon Baldwin), ADRIFT — © Campbell Wild. Сборка со Scare, как и с TADS,
распространяется целиком по GPL-2.0; текст BSD-2-Clause для Hugo —
`licenses/BSD-2-Clause-hugo.txt`.

## Приёмка изменений

- До запуска игры: `window.GlulxEngine === undefined`, `window.Quixe === undefined`.
- `.gblorb` → грузится `engines/glulx.js`, игра стартует.
- Повторный запуск в той же сессии не делает второй `fetch` движка.
- `.z5` и `.zblorb` → грузится `engines/zmachine.js`, игра стартует и принимает команды.
- `.t3` и `.gam` → грузятся `engines/tads.js` и `engines/tads.wasm`, игра стартует,
  принимает команды, сохраняется и восстанавливается.
- `.hex` → грузятся `engines/hugo.js` и `engines/hugo.wasm`, игра стартует,
  принимает команды, сохраняется и восстанавливается.
- `.taf` от ADRIFT 4 (3.80–4.00) → грузятся `engines/scare.js` и
  `engines/scare.wasm`, игра стартует и принимает команды; `.taf` от ADRIFT 5
  даёт понятное сообщение об ошибке.
- `.txt` даёт понятную ошибку, без краша.
- `window.__tqGameId` для той же игры совпадает с прежним (иначе поедут сейвы).
- В `QuestPlayer.html` нет `QuixeClass`, `GlkOteClass`, `DialogClass`,
  `BlorbClass`, `GlkClass`, `GiDispaClass`, `GiLoadClass`.

Проверка в браузере: `python -m http.server` в корне проекта, открыть
`QuestPlayer.html`, выбрать игру и сыграть пару команд. Для реального WebView —
`assets/engines/glulx.js` в APK отдаётся тем же `WebViewAssetLoader`, что и
`assets/index.html` (адрес `https://appassets.local/engines/glulx.js`).
