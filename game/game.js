/* Magic Zoo — UI, audio, timer, screens. Pure DOM glue on top of logic.js.
   Works fully offline. No external URLs except the Privacy Policy link
   (opened in the external browser by the app) and the version check
   (done natively by the Android app, not here). */
(function () {
  'use strict';
  var L = window.MagicZooLogic;
  var PRIVACY_URL = 'https://fayyaz12rajput.github.io/magic-zoo-puzzle/privacy-policy.html';

  /* ---------------- Save data ---------------- */
  var SAVE_KEY = 'magiczoo.save.v1';
  function defaultSave() {
    return { unlocked: 1, stars: {}, lifelines: { chance: 10, delete: 10, shuffle: 10 },
      musicOn: true, sfxOn: true, dailyGiftDate: null };
  }
  function loadSave() {
    try {
      var s = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (s && typeof s === 'object') return s;
    } catch (e) { /* corrupted save: start fresh */ }
    return defaultSave();
  }
  var save = loadSave();
  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }

  /* ---------------- Audio: SFX + music box (WebAudio only) ---------------- */
  var AC = window.AudioContext || window.webkitAudioContext;
  var actx = null, masterGain = null, musicGain = null;
  function ensureAudio() {
    if (!AC) return false;
    if (!actx) {
      actx = new AC();
      masterGain = actx.createGain();
      masterGain.gain.value = 0.9;
      masterGain.connect(actx.destination);
      musicGain = actx.createGain();
      musicGain.gain.value = save.musicOn ? 0.5 : 0;
      musicGain.connect(masterGain);
    }
    if (actx.state === 'suspended') actx.resume();
    return true;
  }
  function noteFreq(name) {
    var semis = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    var m = /^([A-G])(#?)(\d)$/.exec(name);
    if (!m) return 440;
    var midi = 12 * (parseInt(m[3], 10) + 1) + semis[m[1]] + (m[2] ? 1 : 0);
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  /* Music-box pluck: triangle + octave-up sine, fast attack, long decay. */
  function pluck(freq, when, dur, vol, dest) {
    var o1 = actx.createOscillator(), o2 = actx.createOscillator();
    var g = actx.createGain(), g2 = actx.createGain();
    o1.type = 'triangle'; o1.frequency.value = freq;
    o2.type = 'sine'; o2.frequency.value = freq * 2;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    g2.gain.setValueAtTime(0, when);
    g2.gain.linearRampToValueAtTime(vol * 0.35, when + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, when + dur * 0.6);
    o1.connect(g); g.connect(dest || masterGain);
    o2.connect(g2); g2.connect(dest || masterGain);
    o1.start(when); o1.stop(when + dur + 0.05);
    o2.start(when); o2.stop(when + dur + 0.05);
  }
  function sfx(name) {
    if (!save.sfxOn || !ensureAudio()) return;
    var t = actx.currentTime;
    if (name === 'tap') pluck(noteFreq('E5'), t, 0.15, 0.25);
    else if (name === 'match') { pluck(noteFreq('E5'), t, 0.25, 0.3); pluck(noteFreq('G5'), t + 0.07, 0.35, 0.3); }
    else if (name === 'special') { pluck(noteFreq('C6'), t, 0.3, 0.3); pluck(noteFreq('E6'), t + 0.08, 0.3, 0.3); pluck(noteFreq('G6'), t + 0.16, 0.4, 0.3); }
    else if (name === 'win') { ['C5', 'E5', 'G5', 'C6'].forEach(function (n, i) { pluck(noteFreq(n), t + i * 0.12, 0.5, 0.3); }); }
    else if (name === 'fail') { pluck(noteFreq('A3'), t, 0.4, 0.25); pluck(noteFreq('F3'), t + 0.18, 0.4, 0.25); pluck(noteFreq('D3'), t + 0.36, 0.6, 0.25); }
    else if (name === 'click') pluck(noteFreq('G5'), t, 0.12, 0.2);
    else if (name === 'gift') { ['C5', 'E5', 'G5', 'C6', 'E6'].forEach(function (n, i) { pluck(noteFreq(n), t + i * 0.09, 0.4, 0.28); }); }
  }
  /* ---- Music box loop: gentle kids' lullaby in C major (original tune) ---- */
  var MELODY = [ /* [note, beats] */
    ['C5', 1], ['E5', 1], ['G5', 1], ['E5', 1],
    ['A5', 1], ['G5', 1], ['E5', 1], ['C5', 1],
    ['D5', 1], ['F5', 1], ['A5', 1], ['F5', 1],
    ['G5', 1], ['E5', 1], ['D5', 1], ['C5', 1],
    ['E5', 1], ['G5', 1], ['A5', 1], ['G5', 1],
    ['F5', 1], ['E5', 1], ['D5', 1], ['E5', 1],
    ['C5', 1], ['E5', 1], ['G5', 1], ['E5', 1],
    ['D5', 1], ['C5', 2], ['G4', 1]
  ];
  var BASS = ['C3', 'A2', 'D3', 'G2', 'C3', 'F2', 'C3', 'G2']; /* one per bar */
  var BEAT = 0.5; /* seconds per beat */
  var musicTimer = null, musicStep = 0, musicNextTime = 0;
  function musicTick() {
    if (!actx || !save.musicOn) return;
    var ahead = actx.currentTime + 0.6;
    while (musicNextTime < ahead) {
      var step = MELODY[musicStep % MELODY.length];
      var freq = noteFreq(step[0]);
      pluck(freq, musicNextTime, 1.1, 0.16, musicGain);
      /* bass note at the start of each 4-beat bar */
      var barPos = 0;
      for (var i = 0; i < musicStep; i++) barPos += MELODY[i % MELODY.length][1];
      if (barPos % 4 === 0) {
        var bar = Math.floor(barPos / 4) % BASS.length;
        pluck(noteFreq(BASS[bar]), musicNextTime, 1.8, 0.12, musicGain);
      }
      musicNextTime += step[1] * BEAT;
      musicStep++;
    }
  }
  function startMusic() {
    if (!ensureAudio() || musicTimer) return;
    musicNextTime = actx.currentTime + 0.1;
    musicTimer = setInterval(musicTick, 150);
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }
  function setMusicOn(on) {
    save.musicOn = on; persist();
    if (musicGain) musicGain.gain.value = on ? 0.5 : 0;
    if (on) startMusic(); else stopMusic();
    updateAudioButtons();
  }
  function setSfxOn(on) {
    save.sfxOn = on; persist();
    updateAudioButtons();
  }
  /* App background/foreground (Muhammad, Dec 12 2026): music must STOP
     when the player leaves the app and only play inside it. The Android
     wrapper calls these from onPause/onResume; visibilitychange is a
     backup for browsers. */
  window.MagicZooPauseAudio = function () {
    stopMusic();
    if (actx && actx.suspend) actx.suspend();
  };
  window.MagicZooResumeAudio = function () {
    if (actx && actx.resume) actx.resume();
    if (save.musicOn) startMusic();
  };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) window.MagicZooPauseAudio();
    else window.MagicZooResumeAudio();
  });

  /* First tap anywhere unlocks audio (autoplay policy) + starts music. */
  document.addEventListener('pointerdown', function once() {
    ensureAudio();
    if (save.musicOn) startMusic();
    document.removeEventListener('pointerdown', once);
  });

  /* ---------------- DOM helpers ---------------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function show(id) { $(id).classList.remove('hidden'); }
  function hide(id) { $(id).classList.add('hidden'); }

  /* ---------------- Game state ---------------- */
  var game = null;       /* current L.Game instance */
  var currentLevel = 1;
  var timerInterval = null;
  var remainingSeconds = 0;
  var paused = false;
  var popupOpen = null;  /* name of the open popup, if any */

  function fmtTime(s) {
    var m = Math.floor(s / 60), ss = s % 60;
    return m + ':' + (ss < 10 ? '0' : '') + ss;
  }
  function updateTimerDisplay() {
    var t = $('timer');
    t.textContent = fmtTime(Math.max(0, remainingSeconds));
    t.parentElement.classList.toggle('low', remainingSeconds <= 30);
  }
  function startTimer() {
    stopTimer();
    remainingSeconds = L.timeLimitForLevel(currentLevel);
    updateTimerDisplay();
    timerInterval = setInterval(function () {
      if (paused || !game || game.status !== 'playing') return;
      remainingSeconds--;
      updateTimerDisplay();
      if (remainingSeconds <= 0) {
        stopTimer();
        game.fail('time');
        sfx('fail');
        showFailPopup('time');
      }
    }, 1000);
  }
  function stopTimer() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  }
  function resumeTimer() {
    if (!timerInterval && game && game.status === 'playing') {
      updateTimerDisplay();
      timerInterval = setInterval(function () {
        if (paused || !game || game.status !== 'playing') return;
        remainingSeconds--;
        updateTimerDisplay();
        if (remainingSeconds <= 0) {
          stopTimer();
          game.fail('time');
          sfx('fail');
          showFailPopup('time');
        }
      }, 1000);
    }
  }

  /* ---------------- Screens ---------------- */
  function showHome() {
    stopTimer();
    game = null;
    paused = false;
    hide('levelScreen');
    show('homeScreen');
    hide('overlay');
    popupOpen = null;
    renderLevelGrid();
    updateDailyGiftButton();
    updateAudioButtons();
  }
  function startLevel(n) {
    currentLevel = n;
    var def = L.levelDef(n);
    game = new L.Game(def, {
      chance: save.lifelines.chance,
      delete: save.lifelines.delete,
      shuffle: save.lifelines.shuffle
    });
    paused = false;
    hide('homeScreen');
    hide('overlay');
    popupOpen = null;
    show('levelScreen');
    $('levelLabel').textContent = def.display;
    renderAll();
    startTimer();
  }
  function renderAll() {
    renderScore();
    renderTray();
    renderBoard();
    renderLifelines();
  }
  function renderScore() {
    $('score').textContent = game ? game.score : 0;
  }
  function renderTray() {
    var tray = $('tray');
    tray.innerHTML = '';
    for (var i = 0; i < 6; i++) {
      var slot = el('div', 'tray-slot');
      var tile = game && game.tray[i];
      if (tile) {
        var t = tileEl(tile, true);
        t.classList.add('pop-in');
        slot.appendChild(t);
      }
      tray.appendChild(slot);
    }
  }
  function tileEl(tile, inTray, state) {
    var d = el('div', 'tile' + (tile.kind === 'special' ? ' special' : ''));
    d.dataset.id = tile.id;
    var face = el('span', 'tile-face', tile.emoji);
    d.appendChild(face);
    if (!inTray && game) {
      var free = state ? state.free : game.isFree(tile);
      var covered = state ? state.covered : game.isCovered(tile);
      /* Covered = overlapped from above: face dimmed/hidden so the
         player cannot read what is underneath (suspense). A tile that
         is only side-blocked (top layer interior) stays readable. */
      if (covered) d.classList.add('covered');
      if (!free) d.classList.add('blocked');
      else d.classList.add('free');
      if (game.deleteArmed) d.classList.add('deletable');
    }
    return d;
  }
  function renderBoard() {
    var board = $('board');
    board.innerHTML = '';
    if (!game) return;
    var def = game.def;
    /* Small tiles (46x56px) in a STAGGERED styled stack (v1.2):
       tile.x/tile.y are half-tile units; odd layers sit half a tile
       right and down, straddling the seams below, Mahjong-style.
       Board extent includes that half-tile offset. z-index puts
       higher layers on top. */
    var TILE_W = 46, TILE_H = 56, PITCH_X = 49, PITCH_Y = 59;
    board.style.width = ((def.cols - 0.5) * PITCH_X + TILE_W) + 'px';
    board.style.height = ((def.rows - 0.5) * PITCH_Y + TILE_H) + 'px';
    board.classList.toggle('delete-mode', game.deleteArmed);
    var occupied = game.occupiedSet();
    game.board.forEach(function (tile) {
      var d = tileEl(tile, false, {
        free: L.cellIsFree(tile.x, tile.y, tile.layer, occupied),
        covered: L.cellIsCovered(tile.x, tile.y, tile.layer, occupied)
      });
      d.style.width = TILE_W + 'px';
      d.style.height = TILE_H + 'px';
      d.style.left = (tile.x / 2 * PITCH_X) + 'px';
      d.style.top = (tile.y / 2 * PITCH_Y) + 'px';
      d.style.fontSize = '30px';
      d.style.zIndex = tile.layer * 100 + tile.row;
      d.addEventListener('click', function () { onTileTap(tile.id); });
      board.appendChild(d);
    });
  }
  function renderLifelines() {
    if (!game) return;
    var ll = game.lifelines;
    setLifeBtn('chanceBtn', ll.chance, game.deleteArmed);
    setLifeBtn('deleteBtn', ll.delete, game.deleteArmed);
    setLifeBtn('shuffleBtn', ll.shuffle, game.deleteArmed);
    $('deleteHint').classList.toggle('hidden', !game.deleteArmed);
  }
  function setLifeBtn(id, count, deleteArmed) {
    var b = $(id);
    b.querySelector('.count').textContent = count;
    b.classList.toggle('disabled', count <= 0);
    b.classList.toggle('armed', id === 'deleteBtn' && deleteArmed);
  }
  function renderLevelGrid() {
    var grid = $('levelGrid');
    grid.innerHTML = '';
    L.LEVELS.forEach(function (def) {
      var b = el('button', 'level-btn');
      var locked = def.n > save.unlocked;
      b.classList.toggle('locked', locked);
      var stars = save.stars[def.n] || 0;
      b.innerHTML = '<span class="lv-num">' + def.n + '</span>' +
        '<span class="lv-name">' + def.emoji + ' ' + def.name + '</span>' +
        '<span class="lv-stars">' + (locked ? '🔒' : '★'.repeat(stars) + '☆'.repeat(3 - stars)) + '</span>';
      if (!locked) b.addEventListener('click', function () { sfx('click'); startLevel(def.n); });
      grid.appendChild(b);
    });
  }
  function updateDailyGiftButton() {
    var claimed = save.dailyGiftDate === todayStr();
    var b = $('dailyGiftBtn');
    b.textContent = claimed ? '🎁 Daily Gift — Claimed ✓' : '🎁 Daily Gift';
    b.classList.toggle('claimed', claimed);
  }
  function updateAudioButtons() {
    $('musicToggle').textContent = save.musicOn ? '🎵 Music: On' : '🎵 Music: Off';
    $('sfxToggle').textContent = save.sfxOn ? '🔊 Sound: On' : '🔊 Sound: Off';
  }

  /* ---------------- Ads (native bridge, v1.5) ----------------
     Banner is native, below the WebView. Interstitial: every 3rd
     level end (win or fail). Rewarded: home button, +3 lifelines. */
  function maybeShowInterstitial() {
    try {
      var n = (parseInt(localStorage.getItem('magicZooLevelEnds') || '0', 10) || 0) + 1;
      localStorage.setItem('magicZooLevelEnds', String(n));
      if (n % 3 === 0 && window.AndroidAds && AndroidAds.showInterstitial) {
        AndroidAds.showInterstitial();
      }
    } catch (e) { /* ads never break the game */ }
  }
  window.MagicZooReward = function () {
    save.lifelines.chance += 3;
    save.lifelines.delete += 3;
    save.lifelines.shuffle += 3;
    if (game) {
      game.lifelines.chance += 3;
      game.lifelines.delete += 3;
      game.lifelines.shuffle += 3;
    }
    persist();
    renderLifelines();
    sfx('win');
  };
  function showInfoPopup(text) {
    var box = el('div', 'popup-box');
    box.appendChild(popupTitle(text));
    var row = el('div', 'popup-row');
    row.appendChild(popupBtn('OK', 'primary', function () { closePopup(); }));
    box.appendChild(row);
    popupOpen = 'info';
    openPopup(box);
  }
  window.MagicZooRewardUnavailable = function () {
    showInfoPopup('📺 No ad available right now. Please try again in a little while.');
  };

  /* ---------------- Gameplay actions ---------------- */
  function syncLifelinesToSave() {
    if (!game) return;
    save.lifelines.chance = game.lifelines.chance;
    save.lifelines.delete = game.lifelines.delete;
    save.lifelines.shuffle = game.lifelines.shuffle;
    persist();
  }
  function handleEvents(events) {
    var matched = false, special = false;
    events.forEach(function (ev) {
      if (ev.type === 'match' || ev.type === 'rainbow') matched = true;
      if (ev.type === 'special') special = true;
      if (ev.type === 'tap') sfx('tap');
    });
    if (special) sfx('special');
    else if (matched) { sfx('match'); }
  }
  function onTileTap(id) {
    if (!game || game.status !== 'playing' || paused) return;
    var r = game.tapTile(id);
    if (!r.ok) {
      if (r.reason === 'blocked') {
        var d = document.querySelector('.tile[data-id="' + id + '"]');
        if (d) { d.classList.add('shake'); setTimeout(function () { d.classList.remove('shake'); }, 400); }
      }
      return;
    }
    syncLifelinesToSave();
    handleEvents(r.events);
    renderAll();
    if (game.status === 'won') { stopTimer(); onWin(); }
    else if (game.status === 'failed') { stopTimer(); sfx('fail'); showFailPopup('tray'); }
  }
  function onWin() {
    sfx('win');
    var totalLeft = game.lifelines.chance + game.lifelines.delete + game.lifelines.shuffle;
    var stars = game.stars(totalLeft);
    /* progress + rewards */
    if (currentLevel < 56) save.unlocked = Math.max(save.unlocked, currentLevel + 1);
    save.stars[currentLevel] = Math.max(save.stars[currentLevel] || 0, stars);
    save.lifelines.chance += 1;
    save.lifelines.delete += 1;
    save.lifelines.shuffle += 1;
    persist();
    showWinPopup(stars);
    maybeShowInterstitial();
  }
  function doChance() {
    if (!game) return;
    var r;
    if (game.status === 'failed' && game.failReason === 'tray') {
      r = game.rescueWithChance();
      if (r.ok) {
        sfx('click');
        syncLifelinesToSave();
        closePopup();
        renderAll();
        resumeTimer();
      }
      return;
    }
    r = game.useChance();
    if (r.ok) {
      sfx('click');
      syncLifelinesToSave();
      renderAll();
    }
  }
  function doDelete() {
    if (!game || game.status !== 'playing') return;
    var r = game.useDelete();
    if (r.ok) { sfx('click'); renderAll(); }
  }
  function doShuffle() {
    if (!game || game.status !== 'playing') return;
    var r = game.useShuffle();
    if (r.ok) {
      sfx('click');
      syncLifelinesToSave();
      renderAll();
    }
  }

  /* ---------------- Popups ---------------- */
  function openPopup(html) {
    var ov = $('overlay');
    $('popup').innerHTML = '';
    $('popup').appendChild(html);
    ov.classList.remove('hidden');
  }
  function closePopup() {
    $('overlay').classList.add('hidden');
    $('popup').innerHTML = '';
    popupOpen = null;
  }
  function popupTitle(text) {
    var h = el('h2', 'popup-title', text);
    return h;
  }
  function popupBtn(label, cls, fn) {
    var b = el('button', 'popup-btn ' + (cls || ''), label);
    b.addEventListener('click', function () { sfx('click'); fn(); });
    return b;
  }
  function showWinPopup(stars) {
    popupOpen = 'win';
    var box = el('div');
    box.appendChild(popupTitle('🎉 Level Complete!'));
    var st = el('div', 'big-stars', '★'.repeat(stars) + '☆'.repeat(3 - stars));
    box.appendChild(st);
    box.appendChild(el('p', 'popup-text', 'Score: ' + game.score + '  •  +100 win bonus included!'));
    box.appendChild(el('p', 'popup-text', '🎁 +2 Chance, +2 Delete, +2 Shuffle earned!'));
    var row = el('div', 'popup-row');
    if (currentLevel < 56) row.appendChild(popupBtn('▶ Next Level', 'primary', function () { closePopup(); startLevel(currentLevel + 1); }));
    row.appendChild(popupBtn('🔄 Replay', '', function () { closePopup(); startLevel(currentLevel); }));
    row.appendChild(popupBtn('🏠 Home', '', function () { closePopup(); showHome(); }));
    box.appendChild(row);
    openPopup(box);
  }
  function showFailPopup(reason) {
    maybeShowInterstitial();
    popupOpen = 'fail';
    var box = el('div');
    box.appendChild(popupTitle(reason === 'time' ? '⏰ Time\'s Up!' : '😢 Tray Full!'));
    box.appendChild(el('p', 'popup-text',
      reason === 'time'
        ? 'The timer ran out. Try again — you can do it!'
        : 'All 6 tray slots are full with no match. Use Chance to take 2 tiles back!'));
    var row = el('div', 'popup-row');
    if (reason === 'tray' && game && game.lifelines.chance > 0) {
      row.appendChild(popupBtn('↩️ Use Chance (' + game.lifelines.chance + ' left)', 'primary', function () { doChance(); }));
    }
    row.appendChild(popupBtn('🔄 Try Again', 'primary', function () { closePopup(); startLevel(currentLevel); }));
    row.appendChild(popupBtn('🏠 Home', '', function () { closePopup(); showHome(); }));
    box.appendChild(row);
    openPopup(box);
  }
  function showPausePopup() {
    popupOpen = 'pause';
    paused = true;
    stopTimer();
    var box = el('div');
    box.appendChild(popupTitle('⏸ Paused — take a break'));
    box.appendChild(el('p', 'popup-text', 'The timer is frozen. Rest a little, then keep playing! 🦁'));
    var row = el('div', 'popup-row');
    row.appendChild(popupBtn('▶ Resume', 'primary', function () {
      closePopup(); paused = false; resumeTimer();
    }));
    var musicBtn = popupBtn('🎵 Music: ' + (save.musicOn ? 'On' : 'Off'), '', function () {
      setMusicOn(!save.musicOn);
      musicBtn.textContent = '🎵 Music: ' + (save.musicOn ? 'On' : 'Off');
    });
    row.appendChild(musicBtn);
    row.appendChild(popupBtn('✖ Exit to Home', '', function () { showExitConfirm(); }));
    box.appendChild(row);
    openPopup(box);
  }
  function showExitConfirm() {
    popupOpen = 'exit';
    var box = el('div');
    box.appendChild(popupTitle('Exit to Home?'));
    box.appendChild(el('p', 'popup-text', 'Your progress in this level will be lost. Finished levels stay saved.'));
    var row = el('div', 'popup-row');
    row.appendChild(popupBtn('Yes, Exit', 'primary', function () { closePopup(); showHome(); }));
    row.appendChild(popupBtn('Keep Playing', '', function () {
      closePopup();
      if (game && game.status === 'playing') { paused = false; resumeTimer(); }
    }));
    box.appendChild(row);
    openPopup(box);
  }
  function showDailyGiftPopup() {
    popupOpen = 'gift';
    var box = el('div');
    box.appendChild(popupTitle('🎁 Daily Gift!'));
    box.appendChild(el('div', 'gift-chest', '👑💰🎁'));
    box.appendChild(el('p', 'popup-text', 'A treasure chest for you! Claim to get:'));
    box.appendChild(el('p', 'popup-text', '↩️ +3 Chance   •   ❌ +3 Delete   •   🔀 +3 Shuffle'));
    var row = el('div', 'popup-row');
    row.appendChild(popupBtn('🎁 Claim Gift', 'primary', function () {
      save.lifelines.chance += 3;
      save.lifelines.delete += 3;
      save.lifelines.shuffle += 3;
      save.dailyGiftDate = todayStr();
      persist();
      sfx('gift');
      closePopup();
      updateDailyGiftButton();
    }));
    row.appendChild(popupBtn('Later', '', function () { closePopup(); }));
    box.appendChild(row);
    openPopup(box);
  }
  function showHowPopup() {
    popupOpen = 'how';
    var box = el('div');
    box.appendChild(popupTitle('❓ How to Play'));
    var lines = [
      '👆 Tap a bright tile to move it into the tray on top. Dim tiles are covered — remove the tiles above them first!',
      '🎯 When 2 IDENTICAL tiles are in the tray, they disappear and you score points!',
      '🧺 The tray has only 6 slots — if it fills up with no match, the level fails (use Chance to rescue it).',
      '🏆 Clear ALL tiles from the board to win the level.',
      '🧲💣⭐⚡🌈 Special tiles: match 2 identical ones for a bonus power!',
      '↩️ Chance takes 2 tiles back • ❌ Delete removes a tile • 🔀 Shuffle mixes the board.',
      '⏱ Beat the timer — it runs out, the level fails. Pause anytime to rest!',
      '📺 Need more lifelines? Tap Watch Ad on the home screen for +3 of each!'
    ];
    var ul = el('ul', 'how-list');
    lines.forEach(function (t) { ul.appendChild(el('li', '', t)); });
    box.appendChild(ul);
    var row = el('div', 'popup-row');
    row.appendChild(popupBtn('Got it! 👍', 'primary', function () { closePopup(); }));
    box.appendChild(row);
    openPopup(box);
  }

  /* ---------------- Wiring ---------------- */
  function init() {
    $('playBtn').addEventListener('click', function () {
      sfx('click');
      startLevel(Math.min(save.unlocked, 56));
    });
    $('dailyGiftBtn').addEventListener('click', function () {
      if (save.dailyGiftDate === todayStr()) return;
      sfx('click');
      showDailyGiftPopup();
    });
    $('howBtn').addEventListener('click', function () { sfx('click'); showHowPopup(); });
    $('rewardedBtn').addEventListener('click', function () {
      sfx('click');
      if (window.AndroidAds && AndroidAds.showRewarded) AndroidAds.showRewarded();
      else showInfoPopup('📺 Ads are only available in the Magic Zoo app.');
    });
    $('privacyBtn').addEventListener('click', function () {
      sfx('click');
      window.open(PRIVACY_URL, '_blank');
    });
    $('musicToggle').addEventListener('click', function () { setMusicOn(!save.musicOn); });
    $('sfxToggle').addEventListener('click', function () { setSfxOn(!save.sfxOn); sfx('click'); });
    $('pauseBtn').addEventListener('click', function () {
      if (!game || game.status !== 'playing' || paused) return;
      sfx('click');
      showPausePopup();
    });
    $('exitBtn').addEventListener('click', function () {
      if (!game) return;
      sfx('click');
      showExitConfirm();
    });
    $('chanceBtn').addEventListener('click', function () { doChance(); });
    $('deleteBtn').addEventListener('click', function () { doDelete(); });
    $('shuffleBtn').addEventListener('click', function () { doShuffle(); });
    $('overlay').addEventListener('click', function (e) {
      /* Tapping the dimmed area closes only the How-to popup. */
      if (e.target === $('overlay') && popupOpen === 'how') closePopup();
    });
    window.addEventListener('resize', function () { if (game) renderBoard(); });
    showHome();
    if (save.musicOn) { /* music starts on first tap (autoplay policy) */ }
  }

  /* Android back button hook (called by the Kotlin app):
     returns 'handled' if the game dealt with the press, 'exit' if the
     app should close. */
  window.MagicZooBack = function () {
    if (popupOpen === 'pause' || popupOpen === 'how' || popupOpen === 'gift') {
      closePopup();
      if (popupOpen === null && game && game.status === 'playing') { paused = false; resumeTimer(); }
      return 'handled';
    }
    if (popupOpen === 'exit') { closePopup(); if (game && game.status === 'playing') { paused = false; resumeTimer(); } return 'handled'; }
    if (popupOpen) return 'handled'; /* win/fail popups: back does nothing */
    if (game) { showExitConfirm(); return 'handled'; }
    return 'exit';
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
