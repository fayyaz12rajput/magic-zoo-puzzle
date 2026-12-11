/* Magic Zoo — pure game logic (no DOM, no audio, no storage).
   Loaded by game.js in the browser and by test-logic.js under Node.
   UMD-style export at the bottom. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.MagicZooLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

/* ---------------- Tile types ---------------- */
var ANIMALS = [
  { key: 'lion',     name: 'Lion',     emoji: '🦁' },
  { key: 'tiger',    name: 'Tiger',    emoji: '🐯' },
  { key: 'panda',    name: 'Panda',    emoji: '🐼' },
  { key: 'elephant', name: 'Elephant', emoji: '🐘' },
  { key: 'monkey',   name: 'Monkey',   emoji: '🐵' },
  { key: 'zebra',    name: 'Zebra',    emoji: '🦓' },
  { key: 'giraffe',  name: 'Giraffe',  emoji: '🦒' },
  { key: 'bear',     name: 'Bear',     emoji: '🐻' }
];
var BIRDS = [
  { key: 'parrot',   name: 'Parrot',   emoji: '🦜' },
  { key: 'owl',      name: 'Owl',      emoji: '🦉' },
  { key: 'eagle',    name: 'Eagle',    emoji: '🦅' },
  { key: 'penguin',  name: 'Penguin',  emoji: '🐧' },
  { key: 'flamingo', name: 'Flamingo', emoji: '🦩' },
  { key: 'peacock',  name: 'Peacock',  emoji: '🦚' },
  { key: 'duck',     name: 'Duck',     emoji: '🦆' }
];
var TILE_TYPES = ANIMALS.concat(BIRDS);
var SPECIALS = [
  { key: 'magnet',    name: 'Magnet',    emoji: '🧲' },
  { key: 'bomb',      name: 'Bomb',      emoji: '💣' },
  { key: 'star',      name: 'Star',      emoji: '⭐' },
  { key: 'lightning', name: 'Lightning', emoji: '⚡' },
  { key: 'rainbow',   name: 'Rainbow',   emoji: '🌈' }
];

/* ---------------- Helpers ---------------- */
function cellKey(row, col, layer) { return row + ',' + col + ',' + layer; }
function shuffle(arr, rng) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
/* Deterministic RNG for tests (mulberry32). */
function mulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* A cell is free to be REMOVED (forward play) or PLACED (reverse deal)
   when: nothing sits on top of it (layer+1 same cell empty in the set)
   AND at least one long side is free (left or right neighbour at the
   same layer not in the set). `occupied` is a Set of cell keys. */
function cellIsFree(row, col, layer, occupied) {
  if (occupied.has(cellKey(row, col, layer + 1))) return false;
  var leftTaken = occupied.has(cellKey(row, col - 1, layer));
  var rightTaken = occupied.has(cellKey(row, col + 1, layer));
  return !leftTaken || !rightTaken;
}

/* ---------------- Board layout: stacked grid (bricks) ----------------
   v2 corrected (Dec 11, 2026 — Muhammad's corrections on the redesign):
   the board is a proper GRID of rows x columns (never a single line,
   never a stepped pyramid). Every LAYER is the SAME full grid, stacked
   DIRECTLY on top of the layer below, like bricks — until the tile on
   top is removed, the tile below it cannot be opened. That stacking IS
   the difficulty. Layers: 3 at the start (L1-18), 4 in the middle
   (L19-37), 5 at the end (L38-56). Tiles keep the v1.0 size (46x56px,
   fixed in game.js/style.css — never shrunk). Tile counts rise from
   60 (L1) to 180 (L56), always even (pairs). The level NAMES (letters
   A-Z, shapes, numbers 1-20) are kept, but the board no longer draws
   the letter/shape/number — the grid + layers are the priority. */
/* Shape names/emojis for levels 27-36 (Level 30 = Star). */
var SHAPE_NAMES = [
  { name: 'Heart',     emoji: '❤️' },
  { name: 'Diamond',   emoji: '💎' },
  { name: 'Circle',    emoji: '⭕' },
  { name: 'Star',      emoji: '⭐' },
  { name: 'Butterfly', emoji: '🦋' },
  { name: 'Fish',      emoji: '🐟' },
  { name: 'Flower',    emoji: '🌸' },
  { name: 'Moon',      emoji: '🌙' },
  { name: 'Crown',     emoji: '👑' },
  { name: 'House',     emoji: '🏠' }
];
/* Per-level grid footprint: rows x cols, identical on every layer.
   Grid grows 4x5 -> 6x6 (max 6 cols so 46px tiles fit a 360px phone);
   layers grow 3 -> 4 -> 5. Counts: L1=60, L10=72, L26=120, L30=144,
   L56=180 — even and non-decreasing across all 56 levels. */
var LEVEL_LAYOUTS = (function () {
  var bands = [
    { to: 7,  rows: 4, cols: 5, layers: 3 },  /* L1-7   = 60  */
    { to: 13, rows: 4, cols: 6, layers: 3 },  /* L8-13  = 72  */
    { to: 18, rows: 5, cols: 6, layers: 3 },  /* L14-18 = 90  */
    { to: 24, rows: 4, cols: 6, layers: 4 },  /* L19-24 = 96  */
    { to: 29, rows: 5, cols: 6, layers: 4 },  /* L25-29 = 120 */
    { to: 37, rows: 6, cols: 6, layers: 4 },  /* L30-37 = 144 */
    { to: 46, rows: 5, cols: 6, layers: 5 },  /* L38-46 = 150 */
    { to: 56, rows: 6, cols: 6, layers: 5 }   /* L47-56 = 180 */
  ];
  var out = [];
  bands.forEach(function (b) {
    while (out.length < b.to)
      out.push({ rows: b.rows, cols: b.cols, layers: b.layers });
  });
  return out;
})();
/* Build the cell list for a stacked grid: `layers` copies of the same
   rows x cols rectangle, layer 0 at the bottom. Cells are
   {row, col, layer}. Every upper-layer cell sits DIRECTLY above the
   same (row, col) cell below it — brick on brick. */
function gridCells(rows, cols, layers) {
  var cells = [];
  for (var l = 0; l < layers; l++)
    for (var r = 0; r < rows; r++)
      for (var c = 0; c < cols; c++)
        cells.push({ row: r, col: c, layer: l });
  return cells;
}
/* ---------------- Level definitions (56) ---------------- */
function timeLimitForLevel(n) {
  if (n <= 10) return 300;   /* 5 min */
  if (n <= 26) return 600;   /* 10 min */
  if (n <= 46) return 1200;  /* 20 min */
  return 3600;               /* 60 min */
}
function specialPairsForLevel(n) {
  if (n < 3) return 0;
  if (n <= 7) return 1;
  if (n <= 46) return 2;
  return 3;
}
function typesUsedForLevel(n) {
  return Math.min(4 + Math.floor((n - 1) / 4), 15);
}
function buildLevels() {
  var levels = [];
  var letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  var i, j, k;
  for (i = 0; i < 26; i++) {
    var letter = letters[i];
    var lay = LEVEL_LAYOUTS[i];
    levels.push({ n: i + 1, section: 'letters', name: letter, emoji: letter,
      display: 'Level ' + (i + 1) + ' — ' + letter,
      rows: lay.rows, cols: lay.cols, layers: lay.layers });
  }
  for (j = 0; j < 10; j++) {
    var s = SHAPE_NAMES[j];
    var lay2 = LEVEL_LAYOUTS[26 + j];
    levels.push({ n: 27 + j, section: 'shapes', name: s.name, emoji: s.emoji,
      display: 'Level ' + (27 + j) + ' — ' + s.name,
      rows: lay2.rows, cols: lay2.cols, layers: lay2.layers });
  }
  for (k = 1; k <= 20; k++) {
    var lay3 = LEVEL_LAYOUTS[35 + k];
    levels.push({ n: 36 + k, section: 'numbers', name: String(k), emoji: String(k),
      display: 'Level ' + (36 + k) + ' — ' + k,
      rows: lay3.rows, cols: lay3.cols, layers: lay3.layers });
  }
  for (var l = 0; l < levels.length; l++) {
    var d = levels[l];
    d.specialPairs = specialPairsForLevel(d.n);
    d.typesUsed = typesUsedForLevel(d.n);
    d.timeLimit = timeLimitForLevel(d.n);
    d.cells = d.rows * d.cols * d.layers;
  }
  return levels;
}
var LEVELS = buildLevels();
function levelDef(n) { return LEVELS[n - 1]; }

/* Build the list of cells for a level: the stacked grid. */
function buildCells(def) {
  return gridCells(def.rows, def.cols, def.layers);
}

/* Build the pairs (each entry = one pair of identical tiles) for a level. */
function buildPairs(def, rng) {
  var cells = buildCells(def);
  var totalPairs = cells.length / 2;
  var animalPairs = totalPairs - def.specialPairs;
  var types = TILE_TYPES.slice(0, def.typesUsed);
  var pairs = [];
  var i;
  for (i = 0; i < animalPairs; i++) {
    var t = types[i % types.length];
    pairs.push({ kind: 'animal', key: t.key, emoji: t.emoji });
  }
  var specials = shuffle(SPECIALS.slice(), rng).slice(0, def.specialPairs);
  for (i = 0; i < specials.length; i++) {
    pairs.push({ kind: 'special', key: specials[i].key, emoji: specials[i].emoji });
  }
  return pairs;
}

/* Deal a level by REVERSE generation: start from an empty board and add
   pairs onto cells that are free right now. The reverse of the placement
   order is then a valid removal order, so the level is always winnable.
   Falls back to a random assignment if no attempt succeeds (should not
   happen; the test suite flags it). */
function dealLevel(def, rng) {
  rng = rng || Math.random;
  var cells = buildCells(def);
  var pairs = buildPairs(def, rng);
  var attempt, nextId;
  for (attempt = 0; attempt < 300; attempt++) {
    var order = shuffle(pairs, rng);
    var placed = new Map(); /* cellKey -> tile */
    var placementOrder = [];
    var ok = true;
    nextId = 1;
    for (var p = 0; p < order.length && ok; p++) {
      var pairLayer = -1; /* layer of the first tile of this pair */
      for (var half = 0; half < 2; half++) {
        var occupied = new Set(placed.keys());
        var freeCells = cells.filter(function (c) {
          return !placed.has(cellKey(c.row, c.col, c.layer)) &&
            cellIsFree(c.row, c.col, c.layer, occupied);
        });
        if (freeCells.length === 0) { ok = false; break; }
        /* Pair-together: the second tile of a pair goes in the SAME
           layer as the first (when a free cell exists there). Mates in
           the same layer are uncovered at roughly the same time, so the
           player can actually match them instead of digging through
           the layers for a mate buried far away. */
        var candidates = freeCells;
        if (half === 1 && pairLayer >= 0) {
          var sameLayer = freeCells.filter(function (c) { return c.layer === pairLayer; });
          if (sameLayer.length > 0) candidates = sameLayer;
        }
        /* Choose a cell from `pool`: LOWEST layer first (base bricks go
           down before the bricks stacked on them — a tile placed above
           an empty cell would strand that cell forever), then
           GAP-SAFE cells only, then most-constrained first.
           Gap-safe: placing a tile must never strand an empty neighbour
           (both of the neighbour's long sides blocked = it can never be
           placed). With full identical layers this is the one way a
           reverse deal can paint itself into a corner, so it is
           filtered out whenever a safe cell exists. */
        var chooseCell = function (pool) {
          var minLayer = pool[0].layer;
          for (var m = 1; m < pool.length; m++)
            if (pool[m].layer < minLayer) minLayer = pool[m].layer;
          var layerCells = pool.filter(function (c) { return c.layer === minLayer; });
          var safeCells = layerCells.filter(function (c) {
            var strandsLeft = !occupied.has(cellKey(c.row, c.col - 1, c.layer)) &&
              occupied.has(cellKey(c.row, c.col - 2, c.layer));
            var strandsRight = !occupied.has(cellKey(c.row, c.col + 1, c.layer)) &&
              occupied.has(cellKey(c.row, c.col + 2, c.layer));
            return !strandsLeft && !strandsRight;
          });
          var useCells = safeCells.length > 0 ? safeCells : layerCells;
          /* Most-constrained first: prefer a cell that already has one
             side blocked — it is about to become unplaceable if its
             other neighbour gets filled first. */
          var best = [], bestScore = -1;
          for (var f = 0; f < useCells.length; f++) {
            var cc = useCells[f];
            var occ = 0;
            if (occupied.has(cellKey(cc.row, cc.col - 1, cc.layer))) occ++;
            if (occupied.has(cellKey(cc.row, cc.col + 1, cc.layer))) occ++;
            if (occ > bestScore) { bestScore = occ; best = [cc]; }
            else if (occ === bestScore) best.push(cc);
          }
          return { cell: best[Math.floor(rng() * best.length)],
            safe: safeCells.length > 0 };
        };
        var choice = chooseCell(candidates);
        if (!choice.safe && candidates !== freeCells) {
          /* Same-layer pairing would strand a cell — better to put the
             mate in another layer than break the deal. */
          var alt = chooseCell(freeCells);
          if (alt.safe) choice = alt;
        }
        var cell = choice.cell;
        if (half === 0) pairLayer = cell.layer;
        var tile = { id: nextId++, kind: order[p].kind, key: order[p].key,
          emoji: order[p].emoji, row: cell.row, col: cell.col, layer: cell.layer };
        placed.set(cellKey(cell.row, cell.col, cell.layer), tile);
        placementOrder.push(tile.id);
      }
    }
    if (ok) {
      return { tiles: Array.from(placed.values()), placementOrder: placementOrder,
        attempts: attempt + 1, fallback: false };
    }
  }
  /* Fallback (should never happen): random assignment. */
  var shuffledCells = shuffle(cells, rng);
  var tiles = [];
  nextId = 1;
  for (var q = 0; q < pairs.length; q++) {
    for (var h = 0; h < 2; h++) {
      var cc = shuffledCells[q * 2 + h];
      tiles.push({ id: nextId++, kind: pairs[q].kind, key: pairs[q].key,
        emoji: pairs[q].emoji, row: cc.row, col: cc.col, layer: cc.layer });
    }
  }
  return { tiles: tiles, placementOrder: tiles.map(function (t) { return t.id; }),
    attempts: 300, fallback: true };
}

/* ---------------- Game state ---------------- */
function Game(def, lifelines, rng) {
  this.level = def.n;
  this.def = def;
  this.rng = rng || Math.random;
  var deal = dealLevel(def, this.rng);
  this.board = deal.tiles;
  this.placementOrder = deal.placementOrder; /* reverse = a valid win order */
  this.dealAttempts = deal.attempts;
  this.dealFallback = deal.fallback;
  this.tray = [];
  this.score = 0;
  this.status = 'playing'; /* 'playing' | 'won' | 'failed' */
  this.failReason = null;  /* 'tray' | 'time' */
  this.lifelines = { chance: lifelines.chance, delete: lifelines.delete,
    shuffle: lifelines.shuffle };
  this.lifelinesUsed = 0;
  this.deleteArmed = false;
  this.events = [];
  this.moves = 0;
}
Game.prototype.occupiedSet = function () {
  var s = new Set();
  for (var i = 0; i < this.board.length; i++)
    s.add(cellKey(this.board[i].row, this.board[i].col, this.board[i].layer));
  return s;
};
Game.prototype.isFree = function (tile) {
  return cellIsFree(tile.row, tile.col, tile.layer, this.occupiedSet());
};
Game.prototype.freeTiles = function () {
  var self = this;
  return this.board.filter(function (t) { return self.isFree(t); });
};
Game.prototype.tileById = function (id) {
  for (var i = 0; i < this.board.length; i++)
    if (this.board[i].id === id) return this.board[i];
  for (var j = 0; j < this.tray.length; j++)
    if (this.tray[j].id === id) return this.tray[j];
  return null;
};
Game.prototype.removeTiles = function (list) {
  var ids = {};
  for (var i = 0; i < list.length; i++) ids[list[i].id] = true;
  this.board = this.board.filter(function (t) { return !ids[t.id]; });
};
/* Remove tiles, then also remove any board tile left without a partner
   (its pair-mate was in the removed set). This keeps every tile type at
   an even count, so a special can never strand a tile and make the level
   unwinnable. Returns all removed tiles (blast + stranded partners). */
Game.prototype.removeTilesPairSafe = function (list) {
  this.removeTiles(list);
  var counts = {};
  for (var i = 0; i < this.board.length; i++) {
    var k = this.board[i].kind + ':' + this.board[i].key;
    counts[k] = (counts[k] || 0) + 1;
  }
  var extra = [];
  for (var key in counts) {
    if (counts[key] % 2 === 1) {
      for (var j = 0; j < this.board.length; j++) {
        if ((this.board[j].kind + ':' + this.board[j].key) === key) {
          extra.push(this.board[j]);
          break;
        }
      }
    }
  }
  this.removeTiles(extra);
  return list.concat(extra);
};
Game.prototype.tapTile = function (id) {
  this.events = [];
  if (this.status !== 'playing') return { ok: false, reason: 'not-playing', events: this.events };
  var tile = null;
  for (var i = 0; i < this.board.length; i++)
    if (this.board[i].id === id) tile = this.board[i];
  if (!tile) return { ok: false, reason: 'not-on-board', events: this.events };
  if (this.deleteArmed) {
    /* Delete lifeline: remove ANY board tile (even a blocked one). */
    this.lifelines.delete--;
    this.lifelinesUsed++;
    this.deleteArmed = false;
    this.removeTiles([tile]);
    this.events.push({ type: 'delete', tile: tile });
    this.checkWin();
    return { ok: true, events: this.events };
  }
  if (!this.isFree(tile)) return { ok: false, reason: 'blocked', events: this.events };
  this.board = this.board.filter(function (t) { return t.id !== id; });
  this.tray.push(tile);
  this.moves++;
  this.events.push({ type: 'tap', tile: tile });
  this.resolveTray();
  if (this.status === 'playing') {
    if (this.board.length === 0) this.win();
    else if (this.tray.length >= 6) this.fail('tray');
  }
  return { ok: true, events: this.events };
};
Game.prototype.resolveTray = function () {
  var guard = 0;
  while (guard++ < 50) {
    /* 1) Identical pair first (two rainbows also just match for +10). */
    var pair = findIdenticalPair(this.tray);
    if (pair) {
      var a = this.tray[pair[0]], b = this.tray[pair[1]];
      this.tray = this.tray.filter(function (t) { return t !== a && t !== b; });
      if (a.kind === 'special' && a.key !== 'rainbow') {
        var res = this.applySpecial(a.key);
        this.score += res.points;
        this.events.push({ type: 'special', key: a.key, points: res.points, cleared: res.cleared });
      } else {
        this.score += 10;
        this.events.push({ type: 'match', tiles: [a, b], points: 10 });
      }
      continue;
    }
    /* 2) Rainbow (Wild): pairs with any single other tile in the tray. */
    var ri = -1;
    for (var i = 0; i < this.tray.length; i++)
      if (this.tray[i].kind === 'special' && this.tray[i].key === 'rainbow') { ri = i; break; }
    if (ri >= 0 && this.tray.length >= 2) {
      var otherIdx = -1;
      for (var j = this.tray.length - 1; j >= 0; j--) {
        if (j !== ri) { otherIdx = j; break; }
      }
      if (otherIdx >= 0) {
        var rainbow = this.tray[ri], other = this.tray[otherIdx];
        this.tray = this.tray.filter(function (t) { return t !== rainbow && t !== other; });
        this.score += 10;
        this.events.push({ type: 'rainbow', tiles: [rainbow, other], points: 10 });
        continue;
      }
    }
    break;
  }
};
function findIdenticalPair(tray) {
  for (var i = 0; i < tray.length; i++)
    for (var j = i + 1; j < tray.length; j++)
      if (tray[i].kind === tray[j].kind && tray[i].key === tray[j].key)
        return [i, j];
  return null;
}
Game.prototype.applySpecial = function (key) {
  var cleared = [];
  if (key === 'star') return { points: 50, cleared: [] };
  if (this.board.length === 0) return { points: 10, cleared: [] };
  if (key === 'magnet') {
    /* Clear 3 whole PAIRS (6 tiles), so no tile is left without a partner. */
    var byType = {};
    for (var m = 0; m < this.board.length; m++) {
      var mk = this.board[m].kind + ':' + this.board[m].key;
      (byType[mk] = byType[mk] || []).push(this.board[m]);
    }
    var pairTypes = Object.keys(byType).filter(function (k) { return byType[k].length >= 2; });
    pairTypes = shuffle(pairTypes, this.rng).slice(0, 3);
    cleared = [];
    pairTypes.forEach(function (k) { cleared.push(byType[k][0], byType[k][1]); });
    this.removeTiles(cleared);
    return { points: 10, cleared: cleared };
  }
  if (key === 'bomb') {
    var center = this.board[Math.floor(this.rng() * this.board.length)];
    var cluster = this.board.filter(function (t) {
      return t.layer === center.layer &&
        Math.abs(t.row - center.row) <= 1 && Math.abs(t.col - center.col) <= 1;
    });
    cleared = this.removeTilesPairSafe(cluster);
    return { points: 10, cleared: cleared };
  }
  if (key === 'lightning') {
    var rows = [];
    for (var i = 0; i < this.board.length; i++)
      if (rows.indexOf(this.board[i].row) < 0) rows.push(this.board[i].row);
    var row = rows[Math.floor(this.rng() * rows.length)];
    var rowTiles = this.board.filter(function (t) { return t.row === row; });
    cleared = this.removeTilesPairSafe(rowTiles);
    return { points: 10, cleared: cleared };
  }
  return { points: 10, cleared: [] };
};
Game.prototype.win = function () {
  this.status = 'won';
  this.score += 100;
  this.events.push({ type: 'win', bonus: 100 });
};
Game.prototype.fail = function (reason) {
  this.status = 'failed';
  this.failReason = reason;
  this.events.push({ type: 'fail', reason: reason });
};
Game.prototype.checkWin = function () {
  if (this.status === 'playing' && this.board.length === 0) this.win();
};
Game.prototype.stars = function (lifelinesLeftTotal) {
  if (this.status !== 'won') return 0;
  if (this.lifelinesUsed === 0) return 3;
  if (lifelinesLeftTotal >= 5) return 2;
  return 1;
};
/* Chance (Undo): last 2 tray tiles go back to their board cells. */
Game.prototype.useChance = function () {
  this.events = [];
  if (this.status !== 'playing') return { ok: false, reason: 'not-playing', events: this.events };
  if (this.lifelines.chance <= 0) return { ok: false, reason: 'none-left', events: this.events };
  if (this.tray.length === 0) return { ok: false, reason: 'tray-empty', events: this.events };
  this.lifelines.chance--;
  this.lifelinesUsed++;
  var n = Math.min(2, this.tray.length);
  var back = this.tray.splice(this.tray.length - n, n);
  for (var i = 0; i < back.length; i++) this.board.push(back[i]);
  this.events.push({ type: 'chance', tiles: back });
  return { ok: true, tiles: back, events: this.events };
};
/* Rescue after a tray-full fail: same as Chance, but allowed when the
   game already failed with reason 'tray'. Returns the game to 'playing'. */
Game.prototype.rescueWithChance = function () {
  this.events = [];
  if (this.status !== 'failed' || this.failReason !== 'tray')
    return { ok: false, reason: 'not-tray-fail', events: this.events };
  if (this.lifelines.chance <= 0) return { ok: false, reason: 'none-left', events: this.events };
  if (this.tray.length === 0) return { ok: false, reason: 'tray-empty', events: this.events };
  this.lifelines.chance--;
  this.lifelinesUsed++;
  var n = Math.min(2, this.tray.length);
  var back = this.tray.splice(this.tray.length - n, n);
  for (var i = 0; i < back.length; i++) this.board.push(back[i]);
  this.status = 'playing';
  this.failReason = null;
  this.events.push({ type: 'chance', tiles: back });
  return { ok: true, tiles: back, events: this.events };
};
/* Delete: arm (tap a board tile next) / disarm. Count is spent only when
   a tile is actually removed (see tapTile). */
Game.prototype.useDelete = function () {
  this.events = [];
  if (this.status !== 'playing') return { ok: false, reason: 'not-playing', events: this.events };
  if (this.lifelines.delete <= 0) return { ok: false, reason: 'none-left', events: this.events };
  if (this.board.length === 0) return { ok: false, reason: 'board-empty', events: this.events };
  this.deleteArmed = !this.deleteArmed;
  this.events.push({ type: this.deleteArmed ? 'delete-armed' : 'delete-disarmed' });
  return { ok: true, armed: this.deleteArmed, events: this.events };
};
Game.prototype.useShuffle = function () {
  this.events = [];
  if (this.status !== 'playing') return { ok: false, reason: 'not-playing', events: this.events };
  if (this.lifelines.shuffle <= 0) return { ok: false, reason: 'none-left', events: this.events };
  if (this.board.length < 2) return { ok: false, reason: 'too-few', events: this.events };
  this.lifelines.shuffle--;
  this.lifelinesUsed++;
  var identities = this.board.map(function (t) {
    return { kind: t.kind, key: t.key, emoji: t.emoji };
  });
  identities = shuffle(identities, this.rng);
  for (var i = 0; i < this.board.length; i++) {
    this.board[i].kind = identities[i].kind;
    this.board[i].key = identities[i].key;
    this.board[i].emoji = identities[i].emoji;
  }
  this.events.push({ type: 'shuffle' });
  return { ok: true, events: this.events };
};

return {
  ANIMALS: ANIMALS, BIRDS: BIRDS, TILE_TYPES: TILE_TYPES, SPECIALS: SPECIALS,
  LEVELS: LEVELS, levelDef: levelDef, LEVEL_LAYOUTS: LEVEL_LAYOUTS,
  gridCells: gridCells,
  buildCells: buildCells, buildPairs: buildPairs, dealLevel: dealLevel,
  timeLimitForLevel: timeLimitForLevel,
  specialPairsForLevel: specialPairsForLevel,
  typesUsedForLevel: typesUsedForLevel,
  cellIsFree: cellIsFree, mulberry32: mulberry32, Game: Game
};
});
