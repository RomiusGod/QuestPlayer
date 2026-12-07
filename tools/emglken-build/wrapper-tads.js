  /* ---------------- контракт движка (engines/README.md) ---------------- */

  var TADS_VERSION = '3.1.3';

  function tadsSignature(u8) {
    if (!u8 || !u8.length) return '';
    var kind = (u8[0] === 0x54 && u8[1] === 0x33) ? '3' : '2';
    return 'tads' + kind + '-' + u8.length + '-' + fnv1a(u8);
  }

  window.TadsEngine = {
    id: 'tads',
    name: 'TADS',
    version: TADS_VERSION,

    getSignature: tadsSignature,
    getStorySignature: tadsSignature,

    init: function (opts) {
      var u8 = opts && opts.gameBytes;
      if (!u8 || !u8.length) {
        if (opts && opts.onError) opts.onError('no game data');
        return;
      }

      var isT3 = (u8[0] === 0x54 && u8[1] === 0x33);
      var storyPath = isT3 ? '/game.t3' : '/game.gam';
      var gameId = (opts && opts.gameId) || '';

      var glkote = new GlkOteClass();
      var dirs = emglkenDirs(gameId);

      var preload = {};
      preload[storyPath] = u8;

      var dialog = makeEmglkenDialog(gameId, preload, dirs);

      /* Ядро патчит window.Dialog — сейвы TADS идут в общее хранилище игры. */
      window.GlkOte = glkote;
      window.Dialog = dialog;

      emglkenBoot(opts, '__tadsModuleFactory', storyPath, dialog, glkote, 'tads');
    }
  };
