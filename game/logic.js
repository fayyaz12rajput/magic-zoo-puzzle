/* Magic Zoo — pure game logic (no DOM, no audio, no storage).
   Loaded by game.js in the browser and by test-logic.js under Node.
   UMD-style export at the bottom. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.MagicZooLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

/* ---------------- Tile types (36 — v1.2 variety) ----------------
   Muhammad (Dec 11, 12:00 PKT, reference screenshots): varied things,
   not all animals at the start, and each type used only 2-3 times
   (max 3 pairs per type — see buildPairs). 12 animals + 8 birds/
   flyers + 10 fruits + 6 nature/magic = 36 types. Star and Rainbow
   emoji are NOT regular tiles (they are specials below). */
var ANIMALS = [
  { key: 'lion',     name: 'Lion',     emoji: '🦁' },
  { key: 'tiger',    name: 'Tiger',    emoji: '🐯' },
  { key: 'panda',    name: 'Panda',    emoji: '🐼' },
  { key: 'elephant', name: 'Elephant', emoji: '🐘' },
  { key: 'monkey',   name: 'Monkey',   emoji: '🐵' },
  { key: 'zebra',    name: 'Zebra',    emoji: '🦓' },
  { key: 'giraffe',  name: 'Giraffe',  emoji: '🦒' },
  { key: 'bear',     name: 'Bear',     emoji: '🐻' },
  { key: 'fox',      name: 'Fox',      emoji: '🦊' },
  { key: 'rabbit',   name: 'Rabbit',   emoji: '🐰' },
  { key: 'frog',     name: 'Frog',     emoji: '🐸' },
  { key: 'turtle',   name: 'Turtle',   emoji: '🐢' }
];
var BIRDS = [
  { key: 'parrot',    name: 'Parrot',    emoji: '🦜' },
  { key: 'owl',       name: 'Owl',       emoji: '🦉' },
  { key: 'eagle',     name: 'Eagle',     emoji: '🦅' },
  { key: 'penguin',   name: 'Penguin',   emoji: '🐧' },
  { key: 'flamingo',  name: 'Flamingo',  emoji: '🦩' },
  { key: 'peacock',   name: 'Peacock',   emoji: '🦚' },
  { key: 'duck',      name: 'Duck',      emoji: '🦆' },
  { key: 'butterfly', name: 'Butterfly', emoji: '🦋' }
];
var FRUITS = [
  { key: 'strawberry', name: 'Strawberry', emoji: '🍓' },
  { key: 'watermelon', name: 'Watermelon', emoji: '🍉' },
  { key: 'cherries',   name: 'Cherries',   emoji: '🍒' },
  { key: 'grapes',     name: 'Grapes',     emoji: '🍇' },
  { key: 'lemon',      name: 'Lemon',      emoji: '🍋' },
  { key: 'apple',      name: 'Apple',      emoji: '🍎' },
  { key: 'banana',     name: 'Banana',     emoji: '🍌' },
  { key: 'orange',     name: 'Orange',     emoji: '🍊' },
  { key: 'peach',      name: 'Peach',      emoji: '🍑' },
  { key: 'pear',       name: 'Pear',       emoji: '🍐' }
];
var NATURE = [
  { key: 'moon',      name: 'Moon',      emoji: '🌙' },
  { key: 'flower',    name: 'Flower',    emoji: '🌸' },
  { key: 'gem',       name: 'Gem',       emoji: '💎' },
  { key: 'crown',     name: 'Crown',     emoji: '👑' },
  { key: 'mushroom',  name: 'Mushroom',  emoji: '🍄' },
  { key: 'sunflower', name: 'Sunflower', emoji: '🌻' }
];
var TILE_TYPES = ANIMALS.concat(BIRDS, FRUITS, NATURE); /* 36 types */
var SPECIALS = [
  { key: 'magnet',    name: 'Magnet',    emoji: '🧲' },
  { key: 'bomb',      name: 'Bomb',      emoji: '💣' },
  { key: 'star',      name: 'Star',      emoji: '⭐' },
  { key: 'lightning', name: 'Lightning', emoji: '⚡' },
  { key: 'rainbow',   name: 'Rainbow',   emoji: '🌈' }
];

/* ---------------- Helpers ----------------
   Board coordinates are in HALF-TILE units: a tile is 2 units wide and
   2 units tall, anchored at integer (x, y). Odd layers are shifted by
   1 unit (half a tile) right and down, so upper tiles straddle the
   seams of the tiles below, Mahjong-style. */
function cellKey(x, y, layer) { return x + ',' + y + ',' + layer; }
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
   when: no tile in the layer above OVERLAPS it (with the half-tile
   offset an upper tile overlaps up to 4 lower tiles — any overlap
   blocks) AND at least one long side is free (no same-layer tile
   touching its left or right side with vertical overlap).
   `occupied` is a Set of cell keys. */
function cellIsFree(x, y, layer, occupied) {
  var dx, dy;
  for (dx = -1; dx <= 1; dx++)
    for (dy = -1; dy <= 1; dy++)
      if (occupied.has(cellKey(x + dx, y + dy, layer + 1))) return false;
  var leftTaken = false, rightTaken = false;
  for (dy = -1; dy <= 1; dy++) {
    if (occupied.has(cellKey(x - 2, y + dy, layer))) leftTaken = true;
    if (occupied.has(cellKey(x + 2, y + dy, layer))) rightTaken = true;
  }
  return !leftTaken || !rightTaken;
}
/* Is this cell covered by any tile in the layer above? (For rendering:
   covered faces are dimmed/hidden so the player cannot read what is
   underneath — suspense about the next card.) */
function cellIsCovered(x, y, layer, occupied) {
  for (var dx = -1; dx <= 1; dx++)
    for (var dy = -1; dy <= 1; dy++)
      if (occupied.has(cellKey(x + dx, y + dy, layer + 1))) return true;
  return false;
}

/* ---------------- Board layout: staggered styled stacks ----------------
   v1.2 (Dec 11, 2026 — Muhammad's reference screenshots: Mahjong
   "Match 3 Tiles" + fruit tile Level 15). The board is NOT a plain
   aligned rectangle: each layer is a STYLED SHAPE (row lengths vary —
   rounded / waist / hourglass silhouettes, three variants per size
   rotating by level), and odd layers are shifted HALF A TILE right
   and down so upper tiles straddle the seams below, overlapping up
   to 4 lower tiles. Until every overlapping tile above is removed,
   the tile below cannot open — that stacking IS the difficulty, and
   covered faces are dimmed so the player cannot read what is
   underneath (suspense about the next card).
   Layers: 3 at the start (L1-18), 4 in the middle (L19-37), 5 at the
   end (L38-56). Tiles keep the small v1.0 size (46x56px in
   game.js/style.css). Counts rise 60 (L1) -> 170 (L56), always even.
   Level NAMES (letters A-Z, shapes, numbers 1-20) are kept. */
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
/* Styled silhouettes: row lengths per layer (rows are centred).
   Three variants per size rotate by level so boards do not all look
   the same. Every variant sums to its size (tiles per layer). */
var SHAPE_VARIANTS = {
  20: [[3, 5, 5, 4, 3], [4, 5, 4, 5, 2], [2, 5, 5, 5, 3]],
  24: [[4, 5, 6, 5, 4], [3, 6, 6, 6, 3], [5, 6, 4, 6, 3]],
  30: [[4, 5, 6, 6, 5, 4], [3, 6, 6, 6, 6, 3], [6, 5, 4, 4, 5, 6]],
  34: [[5, 6, 6, 6, 6, 5], [6, 6, 5, 5, 6, 6], [4, 6, 6, 6, 6, 6]]
};
/* Per-level footprint bands: shape size (tiles per layer) x layers.
   HARDER from v1.5 (Muhammad, Dec 12 2026): every band one step up so
   players use more lifelines. Counts: L1=72, L10=90, L26=136,
   L30=150, L56=170 — even and non-decreasing. Max 6 cols / 6 rows so
   46px tiles plus the half-tile layer offset still fit a 360px phone. */
var LEVEL_LAYOUTS = (function () {
  var bands = [
    { to: 7,  shape: 24, layers: 3 },  /* L1-7   = 72  */
    { to: 13, shape: 30, layers: 3 },  /* L8-13  = 90  */
    { to: 18, shape: 24, layers: 4 },  /* L14-18 = 96  */
    { to: 24, shape: 30, layers: 4 },  /* L19-24 = 120 */
    { to: 29, shape: 34, layers: 4 },  /* L25-29 = 136 */
    { to: 37, shape: 30, layers: 5 },  /* L30-37 = 150 */
    { to: 46, shape: 34, layers: 5 },  /* L38-46 = 170 */
    { to: 56, shape: 34, layers: 5 }   /* L47-56 = 170 */
  ];
  var out = [];
  bands.forEach(function (b) {
    while (out.length < b.to) {
      var variants = SHAPE_VARIANTS[b.shape];
      var shape = variants[out.length % variants.length];
      var cols = Math.max.apply(null, shape);
      out.push({ rows: shape.length, cols: cols, layers: b.layers,
        shape: shape, shapeCells: b.shape, cells: b.shape * b.layers });
    }
  });
  return out;
})();
/* Build the cell list for a styled shape: `layers` copies of the same
   silhouette (layer 0 at the bottom), rows centred, odd layers
   shifted half a tile (1 half-unit) right and down. Cells are
   {row, col, layer, x, y} with x/y in half-tile units. */
function shapeCells(shape, layers) {
  var cols = Math.max.apply(null, shape);
  var cells = [];
  for (var l = 0; l < layers; l++) {
    var phase = l % 2;
    for (var r = 0; r < shape.length; r++) {
      var start = (cols - shape[r]) + phase;
      for (var c = 0; c < shape[r]; c++)
        cells.push({ row: r, col: c, layer: l,
          x: start + c * 2, y: r * 2 + phase });
    }
  }
  return cells;
}
/* ---------------- Level definitions (56) ---------------- */
function timeLimitForLevel(n) {
  if (n <= 10) return 240;   /* 4 min  (v1.5 harder) */
  if (n <= 26) return 480;   /* 8 min  */
  if (n <= 46) return 900;   /* 15 min */
  return 2700;               /* 45 min */
}
function specialPairsForLevel(n) {
  if (n < 3) return 0;
  if (n <= 7) return 1;
  if (n <= 46) return 2;
  return 3;
}
function typesUsedForLevel(n) {
  /* Distinct regular types in the deal: as many as possible (variety),
     capped by the 36 types available. L1 uses 30 types (1 pair each);
     L56 uses all 36 (2-3 pairs each, never more than 3). */
  var lay = LEVEL_LAYOUTS[n - 1];
  return Math.min(TILE_TYPES.length, lay.cells / 2 - specialPairsForLevel(n));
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
      rows: lay.rows, cols: lay.cols, layers: lay.layers, shape: lay.shape });
  }
  for (j = 0; j < 10; j++) {
    var s = SHAPE_NAMES[j];
    var lay2 = LEVEL_LAYOUTS[26 + j];
    levels.push({ n: 27 + j, section: 'shapes', name: s.name, emoji: s.emoji,
      display: 'Level ' + (27 + j) + ' — ' + s.name,
      rows: lay2.rows, cols: lay2.cols, layers: lay2.layers, shape: lay2.shape });
  }
  for (k = 1; k <= 20; k++) {
    var lay3 = LEVEL_LAYOUTS[35 + k];
    levels.push({ n: 36 + k, section: 'numbers', name: String(k), emoji: String(k),
      display: 'Level ' + (36 + k) + ' — ' + k,
      rows: lay3.rows, cols: lay3.cols, layers: lay3.layers, shape: lay3.shape });
  }
  for (var l = 0; l < levels.length; l++) {
    var d = levels[l];
    d.specialPairs = specialPairsForLevel(d.n);
    d.typesUsed = typesUsedForLevel(d.n);
    d.timeLimit = timeLimitForLevel(d.n);
    d.cells = LEVEL_LAYOUTS[d.n - 1].cells;
  }
  return levels;
}
var LEVELS = buildLevels();
function levelDef(n) { return LEVELS[n - 1]; }

/* Build the list of cells for a level: the styled staggered stack. */
function buildCells(def) {
  return shapeCells(def.shape, def.layers);
}

/* Build the pairs (each entry = one pair of identical tiles) for a
   level. Variety rule (Muhammad): as many distinct types as possible
   and NEVER more than 3 pairs of one type. Types are shuffled, then
   pairs are dealt round-robin over all 36 types, so per-type pair
   counts differ by at most 1 and the cap holds by construction
   (max regular pairs is 82 at L56; ceil(82/36) = 3). Early levels
   get 1 pair per type (L1: 30 pairs, 30 distinct types). */
function buildPairs(def, rng) {
  var cells = buildCells(def);
  var totalPairs = cells.length / 2;
  var regularPairs = totalPairs - def.specialPairs;
  var types = shuffle(TILE_TYPES.slice(), rng);
  var pairs = [];
  var i;
  for (i = 0; i < regularPairs; i++) {
    var t = types[i % types.length];
    pairs.push({ kind: 'tile', key: t.key, emoji: t.emoji });
  }
  var specials = shuffle(SPECIALS.slice(), rng).slice(0, def.specialPairs);
  for (i = 0; i < specials.length; i++) {
    pairs.push({ kind: 'special', key: specials[i].key, emoji: specials[i].emoji });
  }
  return pairs;
}

/* Scatter pair-mates: reverse placement tends to deal mates side by
   side, which looks plain and plays too easy. For each block of two
   consecutive placed pairs in the same layer, swap the identities of
   the middle two slots when that reduces side-by-side mates. The
   slot sequence is unchanged, so reverse placement order is still a
   valid removal order (mates now arrive B,A,B,A — tray peaks at 3),
   and pair counts / repeat caps are untouched. */
function scatterMates(tiles, placementOrder) {
  var byId = {};
  tiles.forEach(function (t) { byId[t.id] = t; });
  function adjacent(a, b) {
    return a.layer === b.layer && a.y === b.y && Math.abs(a.x - b.x) === 2;
  }
  for (var p = 0; p + 3 < placementOrder.length; p += 4) {
    var a1 = byId[placementOrder[p]], a2 = byId[placementOrder[p + 1]];
    var b1 = byId[placementOrder[p + 2]], b2 = byId[placementOrder[p + 3]];
    if (!(a1.layer === a2.layer && a2.layer === b1.layer && b1.layer === b2.layer))
      continue;
    var before = (adjacent(a1, a2) ? 1 : 0) + (adjacent(b1, b2) ? 1 : 0);
    var after = (adjacent(a1, b1) ? 1 : 0) + (adjacent(a2, b2) ? 1 : 0);
    if (after < before) {
      var tmp = { kind: a2.kind, key: a2.key, emoji: a2.emoji };
      a2.kind = b1.kind; a2.key = b1.key; a2.emoji = b1.emoji;
      b1.kind = tmp.kind; b1.key = tmp.key; b1.emoji = tmp.emoji;
    }
  }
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
  var allCellKeys = new Set(cells.map(function (c) { return cellKey(c.x, c.y, c.layer); }));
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
          return !placed.has(cellKey(c.x, c.y, c.layer)) &&
            cellIsFree(c.x, c.y, c.layer, occupied);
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
           placed). With staggered styled layers this is the one way a
           reverse deal can paint itself into a corner, so it is
           filtered out whenever a safe cell exists. Neighbours are
           2 half-units away (one tile width); a neighbour only counts
           if that cell exists in the shape. */
        var chooseCell = function (pool) {
          var minLayer = pool[0].layer;
          for (var m = 1; m < pool.length; m++)
            if (pool[m].layer < minLayer) minLayer = pool[m].layer;
          var layerCells = pool.filter(function (c) { return c.layer === minLayer; });
          var safeCells = layerCells.filter(function (c) {
            var strandsLeft = allCellKeys.has(cellKey(c.x - 2, c.y, c.layer)) &&
              !occupied.has(cellKey(c.x - 2, c.y, c.layer)) &&
              occupied.has(cellKey(c.x - 4, c.y, c.layer));
            var strandsRight = allCellKeys.has(cellKey(c.x + 2, c.y, c.layer)) &&
              !occupied.has(cellKey(c.x + 2, c.y, c.layer)) &&
              occupied.has(cellKey(c.x + 4, c.y, c.layer));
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
            if (occupied.has(cellKey(cc.x - 2, cc.y, cc.layer))) occ++;
            if (occupied.has(cellKey(cc.x + 2, cc.y, cc.layer))) occ++;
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
          emoji: order[p].emoji, row: cell.row, col: cell.col, layer: cell.layer,
          x: cell.x, y: cell.y };
        placed.set(cellKey(cell.x, cell.y, cell.layer), tile);
        placementOrder.push(tile.id);
      }
    }
    if (ok) {
      var tiles = Array.from(placed.values());
      scatterMates(tiles, placementOrder);
      return { tiles: tiles, placementOrder: placementOrder,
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
        emoji: pairs[q].emoji, row: cc.row, col: cc.col, layer: cc.layer,
        x: cc.x, y: cc.y });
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
    s.add(cellKey(this.board[i].x, this.board[i].y, this.board[i].layer));
  return s;
};
Game.prototype.isFree = function (tile) {
  return cellIsFree(tile.x, tile.y, tile.layer, this.occupiedSet());
};
/* Covered = any tile in the layer above overlaps this one. Covered
   faces are dimmed in the UI so the player cannot read underneath. */
Game.prototype.isCovered = function (tile) {
  return cellIsCovered(tile.x, tile.y, tile.layer, this.occupiedSet());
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
        Math.abs(t.x - center.x) <= 2 && Math.abs(t.y - center.y) <= 2;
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
  ANIMALS: ANIMALS, BIRDS: BIRDS, FRUITS: FRUITS, NATURE: NATURE,
  TILE_TYPES: TILE_TYPES, SPECIALS: SPECIALS,
  LEVELS: LEVELS, levelDef: levelDef, LEVEL_LAYOUTS: LEVEL_LAYOUTS,
  SHAPE_VARIANTS: SHAPE_VARIANTS, shapeCells: shapeCells,
  buildCells: buildCells, buildPairs: buildPairs, dealLevel: dealLevel,
  timeLimitForLevel: timeLimitForLevel,
  specialPairsForLevel: specialPairsForLevel,
  typesUsedForLevel: typesUsedForLevel,
  cellIsFree: cellIsFree, cellIsCovered: cellIsCovered,
  mulberry32: mulberry32, Game: Game
};
});
