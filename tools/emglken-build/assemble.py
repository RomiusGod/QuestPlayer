# -*- coding: utf-8 -*-
"""Собирает engines/<vm>.js из трёх частей.

  engines/glulx.js   ->  GlkOte + Dialog (тот же код, без изменений)
  <vm>-iife.js       ->  клей emglken + <vm> (WebAssembly), классический скрипт
  wrapper-*.js       ->  контракт window.<Vm>Engine

<vm>-iife.js получается из entry-<vm>.mjs командой bun build — см. README.md
рядом.

    python assemble.py --vm tads             # соберёт engines/tads.js
    python assemble.py --vm hugo             # соберёт engines/hugo.js
    python assemble.py --vm scare            # соберёт engines/scare.js
    python assemble.py --vm hugo --iife X --out Y
"""

import argparse
import io
import os

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))

# Границы Glk-слоя в glulx.js: от GlkOteClass до конца Dialog.
START = "var GlkOteClass="
END = "exports.DialogClass=DialogClass;}catch(ex){};'use strict';"

GLK = """ *  GlkOte 2.3.7, Dialog — © Andrew Plotkin (MIT), взяты из этого же проекта
 *  (engines/glulx.js) без изменений. Единственная правка GlkOte: контент-
 *  апдейт во время ожидания ввода пишется в лог, а не в ошибку
 *  (так RemGlk себя ведёт при сохранении).
"""

TITLES = {
    "tads": "TADS",
    "hugo": "Hugo",
    "scare": "Scare (ADRIFT)",
}

BODIES = {
    "tads": """ *  TADS 3.1.3 — © Michael J. Roberts, сборка emglken 0.7.2
 *  (© Dannii Willis, MIT; сам TADS — GPL-2.0), WebAssembly.
 *
 *  Модуль не знает про интерфейс, палитру, i18n и свои сейвы. Подпись
 *  и запуск — через контракт window.TadsEngine (engines/README.md).
 *
 *  Рядом лежит tads.wasm — движок грузит его сам, по своему адресу.
 */""",
    "hugo": """ *  Hugo 3.1.06 — © Kent Tessman (BSD-2-Clause), сборка emglken 0.7.2
 *  (© Dannii Willis, MIT), WebAssembly.
 *
 *  Модуль не знает про интерфейс, палитру, i18n и свои сейвы. Подпись
 *  и запуск — через контракт window.HugoEngine (engines/README.md).
 *
 *  Рядом лежит hugo.wasm — движок грузит его сам, по своему адресу.
 */""",
    "scare": """ *  Scare 1.3.10 — © Simon Baldwin (GPL-2.0), сборка emglken 0.7.2
 *  (© Dannii Willis, MIT), WebAssembly. ADRIFT — © Campbell Wild.
 *  Сборка со Scare распространяется целиком по GPL-2.0.
 *
 *  Модуль не знает про интерфейс, палитру, i18n и свои сейвы. Подпись
 *  и запуск — через контракт window.ScareEngine (engines/README.md).
 *
 *  Рядом лежит scare.wasm — движок грузит его сам, по своему адресу.
 */""",
}

HELPER = """
  /* Эмуляция import.meta.url: классический скрипт его не знает. Ядро кладёт
     адрес загруженного движка в window.__tqEngineFile, и __VM__.wasm берётся
     рядом с ним. */
  function __tqEngineBaseUrl() {
    try {
      if (globalThis.__tqEngineFile) return new URL(globalThis.__tqEngineFile, location.href).href;
      return new URL('engines/__VM__.js', location.href).href;
    } catch (e) {
      return 'engines/__VM__.js';
    }
  }
"""


def read(path):
    return io.open(path, encoding="utf-8").read()


def extract_libs(glulx):
    start = glulx.find(START)
    if start < 0:
        raise SystemExit("glulx.js: не найден %r" % START)
    end = glulx.find(END, start)
    if end < 0:
        raise SystemExit("glulx.js: не найден %r" % END)
    return glulx[start:end + len(END)]


# RemGlk присылает контент-апдейт во время ожидания ввода; GlkOte из Quixe
# считает это ошибкой. Для движков emglken это штатное поведение (SAVE),
# поэтому единственная правка Glk-слоя — запись в лог вместо ошибки.
GLKOTE_OLD = ("if(win.input&&win.input.type=='line'){glkote_error('Got content update "
              "for window '+arg.id+', which is awaiting line input.');return;}")
GLKOTE_NEW = ("if(win.input&&win.input.type=='line'){glkote_log('content update while "
              "awaiting line input in window '+arg.id);}")


def main():
    parser = argparse.ArgumentParser(description="Собрать engines/<vm>.js")
    parser.add_argument("--vm", default="tads", choices=sorted(TITLES),
                        help="какой интерпретатор собираем")
    parser.add_argument("--iife", default=None,
                        help="путь к <vm>-iife.js (по умолчанию рядом)")
    parser.add_argument("--out", default=None,
                        help="куда положить модуль (по умолчанию engines/<vm>.js)")
    args = parser.parse_args()

    vm = args.vm
    iife = args.iife or os.path.join(HERE, vm + "-iife.js")
    out = args.out or os.path.join(REPO, "engines", vm + ".js")

    if not os.path.exists(iife):
        raise SystemExit(
            "нет %s — сначала соберите его из entry-%s.mjs (см. README.md)" % (iife, vm))

    libs = extract_libs(read(os.path.join(REPO, "engines", "glulx.js")))
    if libs.count(GLKOTE_OLD) != 1:
        raise SystemExit("GlkOte: не найдено место для правки контент-апдейта")
    libs = libs.replace(GLKOTE_OLD, GLKOTE_NEW)

    bundle = read(iife)
    wrap = (read(os.path.join(HERE, "wrapper-common.js")).strip() + "\n\n" +
            read(os.path.join(HERE, "wrapper-" + vm + ".js")).strip())

    # import.meta.url не существует в классическом скрипте
    bundle = bundle.replace("import.meta.url", "__tqEngineBaseUrl()")
    if "import.meta" in bundle:
        raise SystemExit("в бандле остался import.meta")

    # вставляем помощник сразу после открытия IIFE бандла
    if "(() => {\n" not in bundle:
        raise SystemExit("бандл: не найдено начало IIFE")
    bundle = bundle.replace("(() => {\n", "(() => {\n" + HELPER.replace("__VM__", vm), 1)

    head = ("/*! QuestPlayer — модуль движка %s.\n *\n" % TITLES[vm]) + GLK + BODIES[vm]
    head += "\n\n(function () {\n'use strict';\n\n"

    text = head + libs.strip() + "\n\n" + bundle.strip() + "\n\n" + wrap + "\n})();\n"
    io.open(out, "w", encoding="utf-8", newline="\n").write(text)
    print("wrote", out, os.path.getsize(out), "bytes")


if __name__ == "__main__":
    main()
