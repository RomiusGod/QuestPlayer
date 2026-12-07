  /* ---------------- контракт движка (engines/README.md) ---------------- */

  var HUGO_VERSION = '3.1.06';

  /* У файлов Hugo нет магии: первый байт — требуемая версия движка
     (0x18, 0x19 у игр Hugo 3.x). Поэтому подпись — размер и хеш. */
  function hugoSignature(u8) {
    if (!u8 || !u8.length) return '';
    return 'hugo-' + u8.length + '-' + fnv1a(u8);
  }

  window.HugoEngine = {
    id: 'hugo',
    name: 'Hugo',
    version: HUGO_VERSION,

    getSignature: hugoSignature,
    getStorySignature: hugoSignature,

    init: function (opts) {
      var u8 = opts && opts.gameBytes;
      if (!u8 || !u8.length) {
        if (opts && opts.onError) opts.onError('no game data');
        return;
      }

      var storyPath = '/game.hex';
      var gameId = (opts && opts.gameId) || '';

      var glkote = new GlkOteClass();
      var dirs = emglkenDirs(gameId);

      var preload = {};
      preload[storyPath] = u8;

      var dialog = makeEmglkenDialog(gameId, preload, dirs);

      /* Ядро патчит window.Dialog — сейвы Hugo идут в общее хранилище игры. */
      window.GlkOte = glkote;
      window.Dialog = dialog;

      emglkenBoot(opts, '__hugoModuleFactory', storyPath, dialog, glkote, 'hugo');
    }
  };
