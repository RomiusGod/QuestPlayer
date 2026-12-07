# Пересборка движков emglken

В `engines/` три движка собраны из WebAssembly-интерпретаторов пакета
`emglken@0.7.2`. Каждый — не рукописный файл, а сборка из трёх частей:

1. **GlkOte + Dialog** — берутся из `engines/glulx.js`: тот же Glk-слой, что у
   Glulx и Z-machine, поэтому внешний вид и патч сейвов совпадают. В GlkOte одна
   правка (её делает `assemble.py`): контент-апдейт во время ожидания ввода —
   штатное поведение RemGlk при сохранении, поэтому пишется в лог, а не в ошибку.
2. **Клей emglken** — `<vm>-iife.js`: `build/<vm>.js` из npm-пакета, собранный
   в классический скрипт. Общие помощники (Dialog, подпись, запуск) —
   `wrapper-common.js`, контракт конкретного движка — `wrapper-<vm>.js`.
3. **`wrapper-common.js` + `wrapper-<vm>.js`** — контракт `window.<Vm>Engine`
   (`engines/README.md`).

`engines/<vm>.wasm` — сам интерпретатор из того же пакета; рядом с `<vm>.js`
его кладёт сборка.

| vm | движок | было в emglken | лицензия интерпретатора |
| --- | --- | --- | --- |
| `tads` | `tads.js` + `tads.wasm` | TADS 3.1.3 | GPL-2.0, © Michael J. Roberts |
| `hugo` | `hugo.js` + `hugo.wasm` | Hugo 3.1.06 | BSD-2-Clause, © Kent Tessman |
| `scare` | `scare.js` + `scare.wasm` | Scare 1.3.10 | GPL-2.0, © Simon Baldwin |

## Что нужно

- python 3;
- bun (или node + esbuild) для сборки `entry-<vm>.mjs` в IIFE;
- пакет `emglken@0.7.2` — из него берутся `build/<vm>.js` и `build/<vm>.wasm`.

## Шаги

```sh
cd tools/emglken-build

# 1. распаковать emglken рядом: entry-<vm>.mjs импортирует ./<vm>.js
npm pack emglken@0.7.2
tar -xf emglken-0.7.2.tgz
cp package/build/tads.js package/build/tads.wasm .     # нужный движок
cp package/build/hugo.js package/build/hugo.wasm .

# 2. ESM -> классический скрипт (убирает import/export, оставляет один IIFE)
bun build entry-hugo.mjs --format=iife --outfile hugo-iife.js

# 3. собрать модуль и положить wasm рядом с ним
python assemble.py --vm hugo
cp hugo.wasm ../../engines/hugo.wasm
```

Для TADS и Scare — то же с `--vm tads` / `--vm scare`.

`assemble.py` дополнительно заменяет `import.meta.url` на `__tqEngineBaseUrl()`:
классический скрипт не знает `import.meta`, а адрес `<vm>.wasm` движок берёт из
`window.__tqEngineFile`, который ядро кладёт перед `eval`.

Проверка после сборки — как в `engines/README.md`, раздел «Приёмка изменений»:
игра нужного формата стартует, принимает команды, сохраняется и
восстанавливается.

## Лицензии

GlkOte и Dialog — MIT (© Andrew Plotkin), emglken — MIT (© Dannii Willis).
TADS 3 — GPL-2.0 (© Michael J. Roberts), Scare — GPL-2.0 (© Simon Baldwin),
Hugo — BSD-2-Clause (© Kent Tessman). Сборки с TADS и Scare распространяются
целиком по GPL-2.0; см. `LICENSE` и `licenses/`.
