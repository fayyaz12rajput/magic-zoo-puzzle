# Magic Zoo — Game Design Spec (v1.2 — reference-style board, Dec 11, 2026)

Owner: Muhammad Fayyaz. Date: 2026-12-10 (v1), redesigned 2026-12-11 (v2).
**GAME NAME (final, Muhammad Dec 10 16:58 PKT): "Magic Zoo"** — short name, his choice (not "Magic Zoo Puzzle"). Display name in the game, app launcher, and Play Store = **Magic Zoo**. Internal identifiers stay unchanged (package `com.magiczoo.puzzle`, repo `fayyaz12rajput/magic-zoo-puzzle`) — they are not user-facing.
Reference screenshots (Muhammad sent 6): `~/workspace/user/files/1000209297_0_450y.jpg` (Powerful boosters), `1000209295_1_lwlr.jpg` (Daily gift / Daily prizes, cat + treasure chest), `1000209296_2_67sh.jpg` (Hundreds of levels, blonde lady in red dress), `1000209294_3_bhqm.jpg` (Mahjong Style board), `1000209293_4_vstz.jpg` (Match 3 Tiles board), `1000209292_5_cykg.jpg` (Level 15, fruit tiles, 7-slot tray, undo/wand/shuffle buttons).
App icon (lion tile, FINAL): `~/workspace/siyara-plays/media-generation-magic-zoo-puzzle-icon-lion-0-8fe3fd39-bea7-46dc-aab8-e15c5a6c23df.webp`

## v2 REDESIGN (Dec 11, 2026 — Muhammad's feedback + corrections)
Muhammad tested v1.0 and said the tiles were **TOO FEW** and the game must be **much harder for kids**, with tiles **stacked on top of each other like bricks**. A first redesign attempt (stepped pyramid, 7-8 layers, tiles shrunk to 34-44px, 3D fairy mascot) was **REJECTED by Muhammad on Dec 11 (11:31 + 11:34 PKT)**. His corrections, now implemented:
- **Board = a proper GRID, not a pyramid, never a single line.** Minimum 3 rows x 3 cols; the grid grows **4x5 -> 6x6** across the 56 levels. **Every layer is the SAME full grid, stacked DIRECTLY on top of the layer below, like bricks** (small 4-5px up-left visual offset per layer so the stack reads as depth). The board NO LONGER draws the letter/shape/number — level NAMES are kept (L1-26 letters A-Z, L27-36 shapes, L37-56 numbers 1-20) and shown in level select.
- **Layers: 3 at the start -> 5 at the end.** L1-18: **3 layers**; L19-37: **4 layers**; L38-56: **5 layers**. (NOT 7-8.)
- **Tile size = v1.0 size, FIXED: 46px wide x 56px tall on every level, never shrunk** to fit more tiles. Max 6 columns so the board fits a 360px phone.
- **Tile counts (grid x layers, all even, non-decreasing):** L1-7: 4x5x3=**60** · L8-13: 4x6x3=**72** · L14-18: 5x6x3=**90** · L19-24: 4x6x4=**96** · L25-29: 5x6x4=**120** · L30-37: 6x6x4=**144** · L38-46: 5x6x5=**150** · L47-56: 6x6x5=**180**. Checkpoints: **L1=60, L10=72, L26=120, L30=144, L56=180**.
- **Blocking rule = the difficulty (as hard as possible):** a tile is tappable only if **nothing sits directly above it** AND at least one long side (left/right) is free. **Until the top tile is removed, the tile below CANNOT open.** With full identical layers, at level start **only the top layer's edge tiles are free (exactly 2 per row)**: L1 = 8 of 60 free (13%), L56 = 12 of 180 free (6.7%); everything else is buried under a brick or boxed in. Lifelines (Chance/Delete/Shuffle, 10 each) and the timer are the safety valves.
- **Deal:** reverse generation (start empty, add pairs onto currently-free cells; reverse of placement order is a valid removal order, so no tile is ever stranded and every level is winnable by construction). Fill the LOWEST layer first; pair-mates go in the SAME layer so they uncover together; placements are **gap-safe** (never strand an empty neighbour between two placed tiles — the one way a full-grid reverse deal can paint itself into a corner). Verified: **2,240 deals across all 56 levels, 0 fallbacks, every deal succeeds on attempt 1**; a skilled-player solver wins sampled levels (L1/L10/L26/L30/L46/L56) 20/20 seeds each (the solver has perfect lookahead and no timer — real play, especially for kids, is far harder). Tests: **140 logic + 10 UI checks pass**.
- **The Lady = transparent-background VIDEO (3D fairy CANCELLED Dec 11 11:34 PKT).** Muhammad rejected the Blender/Three.js 3D fairy ("kisi kaam ka nahi") and will send a **video of the lady**; its background is removed and the result ships as **`game/lady.webm`** (transparent WebM, muted/loop/autoplay/playsinline, wired by `game/fairy.js`). **Position (Muhammad's correction): in-game she sits at the BOTTOM of the game screen, in the free empty space below the lifeline buttons, on the side** — never floating over the board, never covering tiles. On Home she stands beside/under the title. Cheer on match = a brief scale pulse. **Until the video arrives, both slots hide gracefully** (no crash, no broken icon) and the game plays normally. The workflow sync copies `lady.webm` only if present (build never fails without it). Removing Three.js/GLTFLoader/GLB shrinks the APK by ~1 MB. (Unused files `game/three.min.js`, `game/GLTFLoader.js`, `game/fairy.glb`, `game/fairy-preview.html` remain on disk, unreferenced — delete before upload, or keep fairy.glb as a backup of Muhammad's Blender work.)
- **v1.1 build note (user instruction Dec 11 11:14 PKT): build ONLY the APK for v1.1 now; do NOT build the AAB now (AAB later).** Build is PAUSED until the lady video is in and Muhammad approves; version bumped to versionCode 2 / versionName 1.1 locally (parent), workflow is APK-only + manual dispatch.

## v1.2 BOARD (Dec 11, 2026 — Muhammad's reference screenshots)
Muhammad sent two reference screenshots (Mahjong "Match 3 Tiles" + fruit tile Level 15) and said the board must look/play like those. This supersedes the v2 plain-grid board and 15-type tile set above; everything else (match-2, tray, lifelines, specials, lady video, timers, names) is unchanged. **Match rule stays 2** (the references are match-3, but Muhammad did not ask to change the core rule).
- **Staggered styled stack, not a plain rectangle:** each layer is a styled silhouette (row lengths vary — rounded / waist / hourglass; three variants per size rotate by level), and **odd layers are shifted half a tile right and down** so upper tiles straddle the seams below and overlap up to 4 lower tiles, Mahjong-style. Coordinates are half-tile units; a tile is blocked if ANY tile above overlaps it, and free only if nothing overlaps above AND at least one long side is free.
- **Layers 3 -> 5** (L1-18: 3, L19-37: 4, L38-56: 5). **Counts:** L1-7: 20x3=**60** · L8-13: 24x3=**72** · L14-18: 30x3=**90** · L19-24: 24x4=**96** · L25-29: 30x4=**120** · L30-37: 34x4=**136** · L38-46: 30x5=**150** · L47-56: 34x5=**170**. Checkpoints: **L1=60, L10=72, L26=120, L30=136, L56=170**. Tile size stays small: **46x56px**; max board 315.5x380.5px, fits a 360px phone.
- **36 tile types, max 3 pairs per type:** 12 animals (lion, tiger, panda, elephant, monkey, zebra, giraffe, bear, fox, rabbit, frog, turtle) + 8 birds/flyers (parrot, owl, eagle, penguin, flamingo, peacock, duck, butterfly) + 10 fruits (strawberry, watermelon, cherries, grapes, lemon, apple, banana, orange, peach, pear) + 6 nature/magic (moon, flower, gem, crown, mushroom, sunflower). Star/Rainbow emoji are specials only, never regular tiles. Deals use as many distinct types as possible (L1: 30 types, 1 pair each — not all animals at the start; L56: all 36 types, 2-3 pairs each, never more than 3).
- **Hidden underneath:** covered tiles (overlapped from above) are greyed with the face dimmed to near-invisible, so the player cannot read what is underneath — suspense about the next card. Free tiles are bright with a white ring; side-blocked top tiles stay readable.
- **Difficulty:** at level start only the top layer's edge tiles are free (2 per row): L1 = 10/60 (16.7%), L56 = 12/170 (7.1%). Pair-mates are scattered (identity-swap post-process breaks side-by-side mates without disturbing the deal).
- **Winnable by construction:** reverse generation adapted to offset blocking (lowest layer first, gap-safe, same-layer mates) + mate-scatter swap that preserves the valid reverse removal order. Verified: 560 deals across all 56 levels (10 seeds each), 0 fallbacks, every deal on attempt 1, max 3 pairs/type; skilled solver (tray match -> free pair -> 1-ply lookahead dig, lifelines as backup) wins checkpoints L1/L10/L26/L30 40/40 seeds and L56 39/40. Tests: **142 logic + 10 UI checks pass**. Screenshots (360x806): `v12-board-check-l1.png`, `v12-board-check-l56.png`.

## Concept
A Mahjong-style tile-matching puzzle game with a zoo theme. Tap tiles to move them into a tray; matching tiles disappear and give points. Cute, colourful, kid-friendly.

## Core rules (Muhammad's own words, follow exactly)
- Tap a tile on the board → it moves into the **tray at the TOP** of the screen.
- The tray has **6 slots**.
- When **2 IDENTICAL tiles** are in the tray, they **automatically disappear** and turn into **points** (shown at the top). Match rule is **2, not 3**.
- If all **6 tray slots fill up** with no match, the level FAILS — unless the player uses a lifeline (Chance).
- Win a level by clearing **ALL tiles** from the board.
- Levels get harder: Level 1 = few tiles, few tile types; later levels = more tiles, more tile types, trickier layouts.

## Level structure — 56 LEVELS TOTAL (Muhammad's design, Dec 10)
**v2 correction (Dec 11): the board is no longer shaped like the level's name** — it is a stacked grid (see v2 section above). The letter/shape/number NAMES below are kept for level select and the level label. Difficulty ramps inside each section.
1. **Levels 1–26: LETTERS A–Z** (26 levels). Level 1 board is shaped like the letter **A**, Level 2 like **B**, and so on to **Z**. Difficulty rises gradually A→Z.
2. **Levels 27–36: SHAPES** (10 levels). Board layouts in fun shapes: Heart ❤️, Star ⭐, Circle ⭕, Diamond 💎, Butterfly 🦋, Fish 🐟, Flower 🌸, Moon 🌙, Crown 👑, House 🏠 (at least 10 shapes).
3. **Levels 37–56: NUMBERS 1–20** (20 levels). Board shaped like the number **1**, then **2**, up to **20**. These start a bit EASIER after the shapes, then ramp up — Level 56 (number 20) is the HARDEST level in the game.
- Total = 26 + 10 + 20 = **56 levels**. Level select shows the letter/shape/number name for each level (e.g. "Level 5 — E", "Level 30 — Star", "Level 50 — 14").
- Tile counts (v1.2): 60 tiles at L1 rising to 170 at L56 (styled shape x layers table in the v1.2 section). Special tiles appear from Level 3 onwards.
- Only tiles that are NOT covered/blocked can be tapped (Mahjong rule: a tile is free if no tile sits on top of it AND at least one long side is free). Keep layouts simple enough that this is easy to see. Highlight free tiles slightly; blocked tiles dimmed.

## Tiles (36 types — v1.2 variety)
12 animals + 8 birds/flyers + 10 fruits + 6 nature/magic = **36 tile types**, each shown as a big colourful emoji face on an ivory Mahjong-style tile (CSS-drawn tile: rounded rect, ivory gradient, thin gold border; covered tiles greyed with the face hidden):
- Animals (12): Lion 🦁, Tiger 🐯, Panda 🐼, Elephant 🐘, Monkey 🐵, Zebra 🦓, Giraffe 🦒, Bear 🐻, Fox 🦊, Rabbit 🐰, Frog 🐸, Turtle 🐢
- Birds/flyers (8): Parrot 🦜, Owl 🦉, Eagle 🦅, Penguin 🐧, Flamingo 🦩, Peacock 🦚, Duck 🦆, Butterfly 🦋
- Fruits (10): Strawberry 🍓, Watermelon 🍉, Cherries 🍒, Grapes 🍇, Lemon 🍋, Apple 🍎, Banana 🍌, Orange 🍊, Peach 🍑, Pear 🍐
- Nature/magic (6): Moon 🌙, Flower 🌸, Gem 💎, Crown 👑, Mushroom 🍄, Sunflower 🌻
- Every tile appears in PAIRS (even count), **never more than 3 pairs of one type**. Deals maximise distinct types (L1: 30 types x 1 pair; L56: 36 types x 2-3 pairs).

## Special reward tiles (5 types, on the board)
These are tiles too. When **2 identical special tiles** land in the tray, they trigger their effect and disappear:
1. **Magnet 🧲** — clears 6 random tiles from the board.
2. **Bomb 💣** — clears a cluster of tiles (one random tile + its neighbours).
3. **Star ⭐** — +50 bonus points.
4. **Lightning ⚡** — clears a full row of tiles.
5. **Rainbow 🌈 (Wild)** — matches with ANY single tile in the tray (pair it with anything to clear both).
- Special tiles appear from Level 3 onwards, a few per level.

## Lifelines (3 bottom buttons, counts start at 10 each)
Shown at the bottom with a count badge. Each use −1. At 0 the button is disabled (greyed out). On winning a level, +2 to each.
1. **Chance ↩️ (Undo)** — removes the last 2 tiles from the tray back to the board (the rescue when the tray is almost full / full). Label it "Chance".
2. **Delete ❌** — tap it, then tap any board tile to remove that tile from the board (1 tile per use).
3. **Shuffle 🔀** — reshuffles all remaining board tiles into new positions.
- Starting counts: **10 Chance, 10 Delete, 10 Shuffle** (Muhammad: "shuru mein das chance, das choose button, das reward milenge").

## Score & stars
- Pair cleared: +10 points. Star special: +50. Level win bonus: +100.
- Stars per level: 1 star = level cleared; 2 stars = cleared with ≥5 lifelines left in total; 3 stars = cleared without using any lifeline. Show stars on win screen and level select.

## Daily Gift
- Home screen "Daily Gift 🎁" button. First claim each day (localStorage date check): treasure-chest popup, grants **+3 Chance, +3 Delete, +3 Shuffle**. Button shows "Claimed ✓" after claiming that day.

## The Lady (transparent-background video)
- **Muhammad will send a video of the lady; its background is removed** and it ships in the game as `game/lady.webm` (transparent WebM — she dances over the game's own background with nothing behind her). The 3D fairy model was cancelled by Muhammad (Dec 11, 2026). Video not yet received as of Dec 11 11:34 PKT; slots hide gracefully until it is added.
- Home screen: the lady stands beside/under the title, dancing (video loop).
- During play: **at the bottom of the screen, in the free empty space below the lifeline buttons, on the side** — never over the board, never covering tiles. She does a happy pulse whenever a pair is cleared.

## Screens
1. **Home**: Title "Magic Zoo", lion icon, dancing lady, big PLAY button, level select grid (levels 1–56, locked ones greyed, progress saved in localStorage), Daily Gift button, How to Play (short: tap tiles, match 2 same animals, don't fill the 6-slot tray).
2. **Level**: top bar (Level no., Score, stars progress), 6-slot tray, board (centred staggered styled stack), lifeline bar (Chance / Delete / Shuffle with counts), lady video in the free space at the bottom (side).
3. **Win popup**: stars, score, "Next Level" + "Replay" + "Home".
4. **Fail popup** (tray full): "Tray full!" — "Use Chance" (if any left) or "Try Again" + "Home".
5. Sound: tiny click/pop via WebAudio on tap/match (no audio files needed). Mute toggle on home.

## Tech & delivery
- Game = **HTML5 (index.html + style.css + logic.js + game.js + fairy.js)** with all logic in JS. Must work fully OFFLINE (no CDN, no external assets — the lady video `lady.webm` and icon are local files in the game folder; emoji for tiles).
- Android app = **Kotlin WebView app** (same pattern as the Morph APK companion app: WebView loading a LOCAL game from `assets/game/index.html`, no internet needed). Package `com.magiczoo.puzzle`, minSdk 24, targetSdk 36, signed release, Play-safe. Launcher icon = the lion icon (convert webp → PNG, all densities). App name: "Magic Zoo". No loading spinner.
- Repo: new GitHub repo `fayyaz12rajput/magic-zoo-puzzle` (GitHub connector CANNOT create repos — create via browser on github.com, same as past work). CI: GitHub Actions workflow building a signed release APK on push/manual dispatch (same pattern as morph-apk CI). New keystore for this app (create with keytool, store as CI secrets via browser; NEVER commit the keystore; keep its password in a chmod-600 file in the workspace and never quote it).
- Verify: the APK must install and the game must be PLAYABLE (tap tiles → tray → match-2 clears → points → win/fail popups → lifelines work). Report the release APK link + SHA-256.
- v1 scope is the above ONLY. **v1 has NO ads (first variant)** — but **banner ads WILL be added in a later variant** (Muhammad will set up the ads system himself, AdMob). The game is how he earns money. **Design the layout so a banner ad can be added at the bottom later without breaking the UI** (keep the bottom area flexible / reserve space for a banner above the lifeline bar). Do not add accounts or in-app purchases in v1.

## Time limit, Pause, Exit, Music (Muhammad, Dec 10 16:54 PKT)
- **Time limit per level** (countdown timer shown on the level screen; if it hits 0:00 the level FAILS):
  - Levels 1–10: **5 minutes**
  - Levels 11–26: **10 minutes**
  - Levels 27–46: **20 minutes**
  - Levels 47–56 (top levels): **60 minutes (1 hour)**
- **Pause button** (on the level screen): stops/freezes the timer AND the game so the player can take a break. A pause overlay shows "Paused — take a break" with Resume and Exit buttons. Timer does not run while paused.
- **Exit button** (on the level screen and pause overlay): leaves the current level and goes back to the Home screen (asks "Exit to Home?" first; current-level progress is lost, completed levels stay saved).
- **Background music**: cheerful gentle KIDS' music (music-box / nursery style, like doll/kids songs) playing on home + during levels. Implement with **WebAudio oscillators only** (a pleasant looping music-box melody — no audio files, must work offline). Music on/off toggle on home screen and pause overlay. Sound effects (tap/pop/match) are separate from music and have their own mute toggle.

## Forced update + Offline/Online (Muhammad, Dec 10 16:56 PKT)
- **Game works OFFLINE and ONLINE.** Internet is NOT required to play. If the player has no internet, the game plays fully offline (all assets are bundled in the APK). Internet is used ONLY (when available) to check for a new version.
- **Forced update mechanism (must be built into v1):** When Muhammad uploads a new version (variant) in the future, players must be told automatically and forced to update.
  - A `version.json` file lives in the GitHub repo (`fayyaz12rajput/magic-zoo-puzzle`, raw URL `https://raw.githubusercontent.com/fayyaz12rajput/magic-zoo-puzzle/main/version.json`) with: `{ "versionCode": 1, "versionName": "1.0", "apkUrl": "<release APK download link>", "forceUpdate": true }`. Muhammad updates this file + uploads the new APK whenever he releases a new variant.
  - On app start AND on resume, the app tries to fetch `version.json` with a **short timeout (3 seconds)**. If the fetch fails (offline / no internet) → **play normally, nothing is blocked**.
  - If the fetch succeeds and `versionCode` in the file is **higher** than the installed app's versionCode → show a **blocking full-screen update dialog** (game behind it is NOT playable, dialog cannot be dismissed): "🎉 New version available! (vX.Y) — Install karein" with an **"Update Now"** button that opens `apkUrl` in the browser.
  - If the player refuses / presses back instead of updating → the **game closes automatically** (show "Please install the new version to continue playing" and exit the app). They must install the new version from the internet to play again.
  - Implement the exit/open-URL via a small JavaScript bridge in the WebView (`Android.openUrl(url)`, `Android.exitApp()`), or natively in Kotlin — whichever is more reliable. The version check itself may live in JS or Kotlin, but it MUST fail gracefully to offline play (never block the game when there is no internet or the check errors).

## Play Store readiness — SDK 36 + Privacy Policy (Muhammad, Dec 10 16:57 PKT)
- **targetSdk 36 (Android 16, API level 36) — CONFIRMED.** The app is built with targetSdk 36 and minSdk 24 (same as New Flex / Morph app). This is the current Play Store requirement, so a future Play upload will NOT be rejected for the target SDK.
- **CI builds BOTH: signed release APK (for the install link / sideload) AND signed release AAB (for Google Play Store upload).** Both from the same code.
- **Privacy Policy (must exist so Play never rejects us):**
  - Create a `privacy-policy.html` page in the repo and publish it via **GitHub Pages** (so it has a public URL for the Play Console listing). Also link it INSIDE the game (Home screen → "Privacy Policy" button opens the page).
  - The policy must be honest and simple, matching what the app actually does: the game **collects NO personal data, NO accounts, NO ads, NO tracking, NO location, NO contacts**. It works fully offline. The ONLY network use is the version check (fetches `version.json` when online, sends nothing) and opening the update link when the player taps "Update Now".
  - The game must show the Privacy Policy link on the Home screen AND the policy must be reachable without playing.
- **Data safety (Play Console, when the time comes):** declare "No data collected" — because the app collects nothing. No data-safety rejection risk.
- **Update mechanism + Play Store:** the `version.json` `apkUrl` field can point to the **Play Store listing URL** once the app is on Play (instead of an APK file link). That way updates go through Play itself — no sideloading prompt, no policy issue. While the app is distributed by APK link, `apkUrl` points to the GitHub release APK. Muhammad chooses which URL is in version.json.
- **Ads (earning) — planned, NOT in v1:** Muhammad WILL run banner ads (AdMob) in the game — that is how he earns from it. He will set up the ads system himself in a later variant. v1 ships WITHOUT ads so the game can be tested fully first. When ads are added later: use AdMob properly (banner at the bottom, no interstitial on every tap, no misleading ad placement), and UPDATE the privacy policy + Play data safety to disclose AdMob (AdMob collects advertising ID / device info — the policy must say so then). v1 privacy policy correctly says no ads / no data collection (true for v1).
- **No rejection risks by design (v1):** no ads, no in-app purchases, no accounts, no personal-data collection, no misleading claims, no copyrighted assets (animals are emoji, lady + icon are AI-generated originals), targetSdk 36, signed release, Play-safe package name. Before the actual Play submission, double-check the game name "Magic Zoo" is not already taken on Play (rename only if it clashes — ask Muhammad first).
