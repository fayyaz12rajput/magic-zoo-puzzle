/* Magic Zoo — the Lady (transparent-background video mascot).
   Muhammad cancelled the 3D fairy (Dec 11, 2026) and will supply a
   VIDEO of the lady; the parent removes its background and saves it as
   game/lady.webm (transparent WebM). This file wires the lady slots
   (Home beside the title + in-game at the bottom free space) to play
   that video: muted, looped, inline, no controls, transparent — she
   dances over the game's own background with nothing behind her.
   Cheer on match = a brief scale pulse on the slot.

   TODO (parent): lady video goes here — game/lady.webm, supplied by
   the parent from Muhammad's video with the background removed.
   Until the file exists, the slots hide gracefully (no crash, no
   broken icon) and the game plays normally without her.

   API: window.createLady(container) -> { ok, cheer(), dispose() } */
(function () {
  'use strict';

  var LADY_VIDEO = 'lady.webm'; /* transparent-background lady video */

  function createLady(container) {
    var stub = { ok: false, cheer: function () {}, dispose: function () {} };
    if (!container || typeof document === 'undefined') return stub;
    try {
      var video = document.createElement('video');
      video.src = LADY_VIDEO;
      video.muted = true;
      video.loop = true;
      video.autoplay = true;
      video.playsInline = true;
      video.setAttribute('muted', '');
      video.setAttribute('loop', '');
      video.setAttribute('autoplay', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('preload', 'auto');
      video.style.width = '100%';
      video.style.height = '100%';
      video.style.objectFit = 'contain';
      video.style.display = 'block';
      video.style.background = 'transparent';
      video.style.pointerEvents = 'none';

      var failed = false;
      function hideSlot() {
        /* Video missing/unplayable: hide the slot, never break the game. */
        failed = true;
        try { container.style.display = 'none'; } catch (e) {}
      }
      video.addEventListener('error', hideSlot);
      /* A missing file can also surface as NETWORK_NO_SOURCE without an
         'error' event on the element in some WebViews — check shortly
         after load if nothing arrived. */
      setTimeout(function () {
        if (!failed && video.readyState === 0 && video.networkState === 3)
          hideSlot();
      }, 2500);

      container.appendChild(video);

      function tryPlay() {
        if (failed) return;
        try {
          var p = video.play();
          if (p && p.catch) p.catch(function () { /* needs a gesture; retried below */ });
        } catch (e) {}
      }
      tryPlay();
      /* If autoplay was blocked (WebView gesture policy), start her on
         the first tap anywhere. */
      var gestureStart = function () {
        tryPlay();
        document.removeEventListener('pointerdown', gestureStart);
        document.removeEventListener('touchstart', gestureStart);
      };
      document.addEventListener('pointerdown', gestureStart);
      document.addEventListener('touchstart', gestureStart);

      var cheerTimer = null;
      return {
        ok: true,
        cheer: function () {
          if (failed) return;
          tryPlay(); /* also nudges playback if it was paused */
          try {
            container.classList.remove('lady-cheer');
            /* restart the CSS pulse animation */
            void container.offsetWidth;
            container.classList.add('lady-cheer');
            if (cheerTimer) clearTimeout(cheerTimer);
            cheerTimer = setTimeout(function () {
              container.classList.remove('lady-cheer');
            }, 650);
          } catch (e) {}
        },
        dispose: function () {
          try { video.pause(); } catch (e) {}
          try { container.removeChild(video); } catch (e) {}
        }
      };
    } catch (e) {
      return stub;
    }
  }

  window.createLady = createLady;
})();
