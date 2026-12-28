mergeInto(LibraryManager.library, {
  LoopSound: function(name, value) {
    if (window.loopAudio) window.loopAudio(UTF8ToString(name), value);
  },
  LoopLastLevel: function() { return window.loopSave ? window.loopSave.unlocked : 1; },
  LoopInset: function(edge) { return window.loopInsets ? window.loopInsets[edge] || 0 : 0; },
  LoopStars: function(level) { return window.loopSave ? (window.loopSave.stars[level] || 0) : 0; }
});
