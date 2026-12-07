  /* ---------------- общее для движков emglken (engines/README.md) ---------------- */

  /* Подпись игры: размер и хеш содержимого. Одна и та же до и после запуска,
     поэтому папка сейвов не «переезжает». */
  function fnv1a(u8) {
    var h = 0x811c9dc5;
    for (var i = 0; i < u8.length; i++) {
      h ^= u8[i];
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  /* Куда движок кладёт файл — по имени видно, сейв это, транскрипт или данные. */
  function usageForName(name) {
    if (/\.(t3v|t2v|sav|glksave)$/i.test(name)) return 'save';
    if (/\.(txt|log|trs|script)$/i.test(name)) return 'transcript';
    if (/\.(cmd|command)$/i.test(name)) return 'command';
    return 'data';
  }

  function baseName(path) {
    var name = String(path == null ? '' : path).replace(/^.*[\\\/]/, '');
    return name || 'save';
  }

  /* Движок отдаёт HEAP8.subarray (знаковые байты). Dialog ждёт обычный
     массив значений 0..255 — иначе сейв не попадает в нативное хранилище. */
  function bytesToArray(bytes) {
    if (!bytes) return [];
    var out = [];
    for (var i = 0; i < bytes.length; i++) out.push(bytes[i] & 0xff);
    return out;
  }

  /* Каталоги для движка: свой рабочий каталог на игру, чтобы данные разных
     игр не смешивались. */
  function emglkenDirs(gameId) {
    var slug = String(gameId || 'game').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 40) || 'game';
    return {
      storyfile: '/',
      system_cwd: '/',
      temp: '/tmp',
      working: '/usr/' + slug
    };
  }

  /* Движки emglken зовут Dialog через await: exists/read/write/delete,
     get_dirs и (у Hugo) set_storyfile_dir. Внутри — тот же DialogClass, что
     и у остальных движков, поэтому патч сейвов ядра (window.Dialog) работает
     и здесь. */
  function makeEmglkenDialog(gameId, preload, dirs) {
    var dlg = new DialogClass();
    dlg['async'] = true;

    function refFor(path) {
      var name = baseName(path);
      return dlg.file_construct_ref(name, usageForName(name), gameId);
    }

    dlg.get_dirs = function () { return dirs; };

    /* Hugo просит каталог стори-файла: ресурсы он ищет рядом с игрой. */
    dlg.set_storyfile_dir = function (path) {
      var dir = String(path == null ? '/' : path);
      if (dir.charAt(dir.length - 1) !== '/') dir += '/';
      dirs.storyfile = dir;
      dirs.working = dir;
      return dirs;
    };

    dlg.exists = function (path) {
      if (Object.prototype.hasOwnProperty.call(preload, path)) return Promise.resolve(true);
      try { return Promise.resolve(!!dlg.file_ref_exists(refFor(path))); }
      catch (e) { return Promise.resolve(false); }
    };

    dlg.read = function (path) {
      if (Object.prototype.hasOwnProperty.call(preload, path)) return Promise.resolve(preload[path]);
      var data = null;
      try { data = dlg.file_read(refFor(path), false); } catch (e) { data = null; }
      if (!data || typeof data === 'string') return Promise.resolve(null);
      if (data instanceof Uint8Array) return Promise.resolve(data);
      try { return Promise.resolve(new Uint8Array(data)); } catch (e) { return Promise.resolve(null); }
    };

    dlg.write = function (files) {
      var list = files || {};
      for (var path in list) {
        if (!Object.prototype.hasOwnProperty.call(list, path)) continue;
        var bytes = list[path];
        if (!bytes) continue;
        try { dlg.file_write(refFor(path), bytesToArray(bytes), false); } catch (e) {}
      }
      return Promise.resolve();
    };

    dlg.delete = function (path) {
      if (Object.prototype.hasOwnProperty.call(preload, path)) {
        delete preload[path];
        return Promise.resolve();
      }
      try { dlg.file_remove_ref(refFor(path)); } catch (e) {}
      return Promise.resolve();
    };

    return dlg;
  }

  /* Запуск wasm-движка: GlkOte готов, остаётся отдать ему Dialog и дождаться
     первого апдейта — это и есть «игра стартовала». */
  function emglkenBoot(opts, factoryName, storyPath, dialog, glkote, tag) {
    var fail = function (e) {
      var msg = (e && e.message) || e || 'unknown error';
      if (opts && opts.onError) opts.onError(String(msg));
    };

    var ready = false;
    var fireReady = function () {
      if (ready) return;
      ready = true;
      if (opts && opts.onReady) opts.onReady();
    };

    if (glkote.update) {
      var origUpdate = glkote.update;
      glkote.update = function (data) {
        var res;
        try { res = origUpdate.call(glkote, data); }
        catch (e) { fail(e); return; }
        setTimeout(fireReady, 0);
        return res;
      };
    }

    var factory = window[factoryName];
    if (typeof factory !== 'function') { fail(tag + ' module is not loaded'); return; }

    factory({
      noExitRuntime: true,
      print: function (text) { if (window.console && console.log) console.log('[' + tag + '] ' + text); },
      printErr: function (text) { if (window.console && console.warn) console.warn('[' + tag + '] ' + text); }
    }).then(function (vm) {
      try {
        vm.start({ arguments: [storyPath], Dialog: dialog, GlkOte: glkote });
      } catch (e) { fail(e); }
    }, fail);
  }
