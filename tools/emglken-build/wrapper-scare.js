  /* ---------------- контракт движка (engines/README.md) ---------------- */

  var SCARE_VERSION = '1.3.10';

  /* Scare играет ADRIFT 3.80, 3.90 и 4.00. Версию видно по сигнатуре файла,
     поэтому она входит в подпись (вместе с размером и хешем). */
  function adriftVersion(u8) {
    if (!u8 || u8.length < 14) return 0;
    if (u8[0] !== 0x3c || u8[1] !== 0x42 || u8[2] !== 0x3f || u8[3] !== 0xc9) return 0;
    if (u8[4] !== 0x6a || u8[5] !== 0x87 || u8[6] !== 0xc2 || u8[7] !== 0xcf) return 0;
    if (u8[8] !== 0x93 || u8[9] !== 0x45) return 0;
    if (u8[11] !== 0x61 || u8[12] !== 0x39 || u8[13] !== 0xfa) return 0;
    if (u8[10] === 0x3e) return 400;
    if (u8[10] === 0x37) return 390;
    if (u8[10] === 0x36) return 380;
    return 0;
  }

  function scareSignature(u8) {
    if (!u8 || !u8.length) return '';
    var v = adriftVersion(u8);
    return 'adrift' + (v || '') + '-' + u8.length + '-' + fnv1a(u8);
  }

  window.ScareEngine = {
    id: 'scare',
    name: 'ADRIFT',
    version: SCARE_VERSION,

    getSignature: scareSignature,
    getStorySignature: scareSignature,

    init: function (opts) {
      var u8 = opts && opts.gameBytes;
      if (!u8 || !u8.length) {
        if (opts && opts.onError) opts.onError('no game data');
        return;
      }

      var storyPath = '/game.taf';
      var gameId = (opts && opts.gameId) || '';

      var glkote = new GlkOteClass();
      var dirs = emglkenDirs(gameId);

      var preload = {};
      preload[storyPath] = u8;

      var dialog = makeEmglkenDialog(gameId, preload, dirs);

      /* Ядро патчит window.Dialog — сейвы ADRIFT идут в общее хранилище игры. */
      window.GlkOte = glkote;
      window.Dialog = dialog;

      emglkenBoot(opts, '__scareModuleFactory', storyPath, dialog, glkote, 'scare');
    }
  };
