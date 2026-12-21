# Scramble Party

An Ultimate Chicken Horse-style party game. The desktop tab is the game screen (stream or cast it); every player's phone is a touchscreen controller, connected over wifi with PeerJS.

## Run it

1. On the desktop, in this folder, start any static server bound to your network:

   ```
   python3 -m http.server 8000 --bind 0.0.0.0
   ```
   (or `npx serve -l 8000`)

2. Find the desktop's wifi IP (`ipconfig` on Windows, `ifconfig` / System Settings on Mac, `ip a` on Linux), e.g. `192.168.1.23`.

3. Open `http://192.168.1.23:8000` **on the desktop** (not `localhost`) and stream/cast that tab.
   - If you do open it as `localhost`, the lobby has a "Set wifi address" button so the QR code points at the right IP.

4. Players scan the QR code on the lobby screen (same wifi), enter a name and tap **Join game**. Turn the phone sideways.

5. Press **START** (or Enter) on the host screen. While you wait the lobby is playable (see below).

PeerJS's free cloud server is used only to introduce the devices, so the desktop and phones need internet access (the in-tab debug controller below does not). The game traffic then goes directly between devices over your wifi. `lib/` contains vendored copies of PeerJS and the QR library, so no CDN is used.

## How a round plays

1. **Pick**: a shared pool of random pieces appears (players + 2). Tap one on your phone, first come first served. Unpicked players get a random leftover.
2. **Place**: everyone places at once. Drag on the phone pad to move your cursor/ghost piece on the big screen, **ROTATE** to turn it, **PLACE** to drop it. Red means the spot is blocked. Spawn and goal areas are protected (4x4 around the spawn, the flag zone plus one tile of approach at the goal).
3. **Run**: 3-2-1, then everybody races from START to the flag. Left/right pad on the left of the phone, JUMP on the right. Hold jump for a higher jump, and wall-slide/wall-jump on vertical surfaces. After the first finisher, a 10 second clock starts.
4. **Score**:
   - Finish: **+10**. Speed bonus: **+5 / +3 / +1** for 1st / 2nd / 3rd.
   - Only finisher (with 2+ players): **+10** extra.
   - Trap kill: **+2** to whoever placed the hazard (or the spinner / platform that crushed you) that killed someone else.
   - **Everyone finishes: nobody scores** (the course was too easy).
   - First to the target score wins (default 50, adjustable in the lobby). A tie at the top plays another round.

Pieces stack up round after round, so the course keeps getting weirder.

## Pieces

- **Platforms:** Plank, Long Plank, Block, Jump-Through, Moving Platform, **Spinner** / **Big Spinner** (rotating bar),
  **Pendulum** / **Big Pendulum** (a solid slab swinging from a rod; only the slab has collision, and they can't be rotated), **Piston** (punches out 3 tiles), **Ferris Wheel** (a plate circling a 6x5 area),
  **Crumbling Plank** / **Crumbling Block**.
- **Hazards:** Spikes, Spike Strip, Big Saw, Rail Saw, **Saw Block** (a normal 1x1 block with a saw orbiting it on a no-hitbox arm: stand on or beside the block and slip past the saw; it can be slimed, iced or spiked), Crossbow, **Flame Jet**, **Black Hole**, **Spike Coat** (+ Strip).
- **Helpers:** Bounce Pad, Ice, Conveyor, **Slime** (blob / strip), **Ice Coat** (+ Strip), **Cannon**, **Dash Panel**.
- **Chaos:** **Small Bomb**, **Bomb**, **Mega Bomb**. They show up in the pick pool about half the time (more at big tables).

### New piece rules

- **Coats (slime, ice, spikes)** are dropped ON existing pieces and never block anything. Only **slime glues**.
  Ice makes the surface slippery. Spike coat kills on touch (credited to its owner) and is not allowed on the start/goal ground.
- **Motors** are the mover, spinner, pendulum, piston and Ferris wheel. A glue group gets one motor; a second jams (lock icon),
  and a motor glued to the ground is locked. Everything glued to a pendulum swings, to a piston is punched out, to a Ferris wheel
  circles (without tilting). Slime can only be put on the part that moves (the arm, the piston head, the plate), not the housing or ring.
- **Crumbling platforms** shake for 0.55s after you land on them, vanish for 3.5s, then come back once nobody is inside them.
- **Flame Jet** is off at the start of the run, flickers as a warning, burns for 1.2s, 3s cycle. It is 3.5 tiles long and stops at walls.
  Glued to a spinner it sweeps. Rotate it to aim.
- **Cannon** (2x2, not solid): run into its middle and you are held for 0.55s, then fired along its current aim at speed. It aims in 8 directions like the Dash Panel.
  Glued to a spinner it fires in every direction.
- **Dash Panel** (1x1, not solid, so it floats in mid-air or sits against a wall): touching it shoves you along its arrow at 700 px/s
  for 0.17s with gravity paused (0.4s cooldown). Its extra speed fades faster than a cannon's (`DASH_BLEED`). Rotate through 8 directions (45 degree steps). Glued to a spinner, its aim rotates too.
- **Black Hole** pulls you in (radius 5 tiles, stronger closer) and kills at its centre. You can walk away from the rim.
  Placing preview shows the pull radius as a dashed ring.
- **Bombs** go off the moment they are placed, during the building phase, and are used up. The dashed circle is the blast radius
  (2 / 3.5 / 5.5 tiles). Every piece that has a cell inside it is destroyed for good, along with any coat left without a host.
  A bomb only affects what is already on the board, so order matters: pieces placed after it are safe. It can be dropped anywhere
  (even on top of things). The start and goal ground never break. The pool is still finite and first-pick-wins.

## Slime

Slime is a coating you drop **on top of an existing piece** (or on the start/goal ground). It has two jobs:

1. **Sticky to players.** Touch it and you go gloopy: slow running and a low jump when standing on it. On a wall or ceiling you *cling* instead of sliding. Walk toward a slimed wall to climb it, and jump to leap off. Players covered in goo turn green.
2. **Glues pieces together.** Any piece sitting right next to a slimed cell (up, down, left or right) is glued to the piece the slime is on. It doesn't matter who placed what first, and the glue shows as green blobs on the seams (a preview blob appears while you aim).

**Strips are forgiving.** A Slime / Ice Coat / Spike Coat *Strip* only needs one cell on a piece. It lands as separate 1x1 coats on the cells that are valid and ignores the rest; the preview paints the ignored cells red.

Glued pieces form one rigid group, so:

- Slime a **moving platform**, glue spikes / a saw / another platform to it, and they all ride along.
- Glue things to a **spinner** and they swing around with it. A **crossbow glued to a spinner fires at every angle**, because arrows leave along the crossbow's current aim. Bounce pads also launch along their current direction.
- Rotating and moving bodies carry the player with them (stand on a spinner and you get swung around) and can **crush** you against walls. The owner of the moving piece gets the +2 trap credit.
- A group can only have one motor. If two motors get glued together the first one wins and the other **jams** (a lock icon shows). Gluing a motor to the ground **locks** it in place.
- You can't slime empty air, and slime doesn't take up space, so other pieces can still be placed next to it.

Rotating a spinner picks its starting angle and spin direction (the Moving Platform's rotate picks which end it starts from). While building, everything is shown at its starting pose, because that is where slime gets placed.

## Testing without phones

These keys are deliberately not shown anywhere in the game UI. On the lobby screen press **T** to add a keyboard + mouse player (click its row to rename it); Space skips the score screen. In the lobby Space jumps, so start with Enter or the START button.

- **Run:** arrows/WASD move, Space/Up/W jump.
- **Pick:** click a piece (or press 1-9).
- **Place:** move the mouse to move your piece, **left-click** to place, **right-click or scroll wheel** to rotate. Arrow keys, **R** and **Enter** work too.

## Debug controller (no phone needed)

Press **C** on the host screen (there is no button for it any more) to open the phone controller **inside the host tab**. It joins as "Debug1" automatically and talks to the game over an in-page channel instead of PeerJS, so it works with no wifi and no internet. It runs the exact same controller code and messages as a real phone.

- Click inside the panel (or press C) to give it the keyboard. **Esc** hands the keys back to the host; **C** inside the panel hides it.
- **Run:** arrows or A/D move, Space / Up / W jump.
- **Place:** arrows or WASD move the piece, **R** rotates, Enter or Space places.
- **Pick:** keys 1-9 take that piece.
- Join a real phone as usual at the same time, or press T for the separate keyboard + mouse player.

The same keyboard controls also work if you open the join link in a normal browser tab on a desktop.

## Files

- `index.html`: one page with three modes. No parameters = **landing page** (`landing.js`: *Host a game* or *Join a game*); `?host=1` = the host screen; `?join=CODE` = the phone controller.
- `room.js`: the short game code (4 characters, no look-alikes like O/0 or I/1) and its mapping to the PeerJS id (`scramble-` + code). If a code is already taken on the shared PeerJS broker the host quietly picks another.
- `touchguard.js`: keeps phones from zooming by accident (see Phones).
- `sim.js`: physics, pieces, placement grid, scoring (also runs in Node).
- `render.js`: drawing code (flat shapes for pieces, sprites for players).
- `i18n.js` + `lang/en.json` + `lang/es.json`: translations (see Languages).
- `assets/characters/`: player art (see Characters).
- `host.js`: lobby, game flow, host screen, PeerJS host.
- `controller.js` / `style.css`: phone UI.

## Troubleshooting

- **Phone says it can't reach the game**: both devices need internet (PeerJS signaling) and must be on the same wifi. Some guest/public wifi networks isolate clients ("AP isolation"), which blocks the direct connection.
- **QR opens a page that never loads**: the host page was opened as `localhost`; open it via the wifi IP instead.
- Reload the host tab to get a fresh game code; phones that reconnect with the same browser keep their name and score.

## Giving up (softlocks)

Stuck somewhere with no way out? Hold the small **HOLD GIVE UP** ring button (top centre of the phone's run screen, or hold **G** on a
keyboard) for 1.5 seconds. A ring fills next to your character on the big screen; letting go early cancels it. The button lives in its own strip between the
left/right pad and JUMP so it never overlaps them (in portrait it moves under both). When it completes your
run ends (counts as not finishing, no trap points for anyone) and the round carries on for everyone else.

Giving up also makes the **next round's pool kinder**: for each player who gave up (up to 2 for table size) the pool gets one extra piece
and one extra plain "safe" platform (plank, long plank, block or jump-through); the chance of a bomb goes from 55% to about 75% / 95% / 100%
(a second bomb at 3+ give-ups) and bigger bombs become likelier, so the mess can be cleared. The guaranteed platform/hazard/helper mix still holds.

## Movement feel (all in `sim.js`, top of the file)

Coyote time 0.1s, jump buffer 0.12s, variable jump height (release early to cut the jump), run speed 240 px/s, wall slide and wall jump. Holding toward the wall while jumping gives a small hop (`WALL_HUG_*` in sim.js), so repeated hops climb a wall.

Momentum is acceleration-based. Tuning constants (px/s^2): `GROUND_ACC` (run-up, ~0.17s to top speed), `GROUND_TURN` (reversing),
`GROUND_DRAG` (letting go: a short ~11px skid), `AIR_ACC` / `AIR_TURN` / `AIR_DRAG` (you mostly keep your speed in the air, so running
jumps go further than standing ones) and `ICE_*`. Dash and cannon speed above the run speed bleeds off gently instead of snapping back.
Falling is deliberately lighter than rising: `FALL_G` (1650, vs `G` 2200 going up) and a `MAXFALL` of 620 px/s, so the jump arc is unchanged but there is more time to react on the way down.
Want it heavier? Lower the `GROUND_*` numbers; snappier? Raise them.

## Languages

Every device picks its own language: `?lang=es` / `?lang=en` in the URL (remembered), else the browser language. Spanish browsers get Spanish, everything else gets English, so a phone and the host screen can differ. Text lives in `lang/en.json` and `lang/es.json` (`{name}`-style placeholders; piece names and tips are `piece.<id>.name` / `.tip`). Missing keys fall back to English. To add a language, drop in `lang/xx.json` and add `xx` to `LANGS` in `i18n.js`.

## Characters and nicknames

Players are the astronauts from Kenney's *New Platformer Pack* (CC0, licence in `assets/characters/`): beige, green, pink, purple and yellow, with idle, walk, jump and wall-cling poses. The first five players get one each; from the sixth on, the same five are **recoloured by hue shift** (pixel-recoloured once and cached, so it works in every browser), so any number of players works. Each player's colour (name tags, bars, cursors) follows their character.

Everyone gets a small icon next to their nickname showing what they play on (phone, keyboard or gamepad), in the lobby and in the in-game name chips. Keyboard and gamepad players have no phone to type on, so click or tap their row in the lobby (it has a pencil icon) to rename them; those names are remembered on the host device.

Nicknames are typed when joining, remembered on the phone, and can be changed from the lobby screen of the controller. They are cleaned up (no control characters or `<>`, max 14 characters) and made unique ("Ana", "Ana 2"). On the host, clicking the keyboard test player's row in the lobby renames it.

## Update notice

Open tabs poll `version.json` (never cached) every minute and whenever the tab becomes visible again, and compare it with the version they loaded (`version.js`). If it changed, the host lobby shows a banner with a **Reload** button, phones show a banner outside of runs, and the host shows a small "reload after this game" line mid-game (it never reloads by itself, so a game in progress is safe). **When you publish a new build, run `node tools/bump-version.js`** (or `node tools/bump-version.js 1.2.0`); it updates `version.json` and `version.js` together. Serve `version.json` without long cache headers.

## Hosting from a phone (casting to a TV)

The host screen is sized to the *visible* part of the browser (not `100vh`, which includes the address bar on phones), so nothing gets cut off in landscape. The lobby has a **Full screen** button (top right) that also tries to lock landscape. iPhone Safari has no full-screen API, so there the lobby shows a hint instead: *Share > Add to Home Screen*, then open the game from the home-screen icon (`manifest.webmanifest` and the `apple-mobile-web-app-*` tags make it open without browser bars). On Android, Chrome's menu *Add to Home screen / Install app* does the same.

## Gamepads (PS4 DualShock, DualSense, Xbox...)

Pair a controller with the device that runs the **host** (Bluetooth works on Android, iOS/iPadOS 14.5+, Windows, macOS, ChromeOS; on a phone this means you can host *and* play). The browser only reveals a pad after a button press: press any button in the lobby and it joins as "Gamepad 1" (several pads = several players; click the row to rename). Plugging out mid-game drops that player like a phone disconnect; plugging back in resumes.

| | Control |
|---|---|
| Move / move the placement cursor | Left stick or D-pad |
| Jump, pick, place, continue | X (Cross) |
| Rotate | Square (or L1/R1) |
| Give up | hold Triangle |
| Pick a piece | D-pad/stick moves the highlight, X confirms |
| Start the game | Options |

It rumbles on death and at the goal where the browser allows it. It uses the browser's "standard" gamepad layout (`gamepad.js`); DS4 and DualSense report it in Chrome, Edge, Safari and Android. Firefox on some systems reports a raw layout, where the buttons can differ.

## Joining and hosting

Open the site to get the landing page. **Host a game** opens the host screen, which shows a QR code and a big 4-character **game code**. Phones either scan the QR code or open the site, tap **Join a game** and type the code (that is also how you join from a home-screen icon, where scanning would open Safari instead). Old links with `?join=uchlan-xxxxxx` still work.

## Phones: zoom

iOS Safari ignores `user-scalable=no`, so `touchguard.js` blocks pinch and double-tap zoom in JavaScript (plus `touch-action: manipulation` in CSS) and tries to snap back if the page does end up zoomed. Inputs are 16px or larger so focusing them never triggers Safari's auto-zoom. The snap-back is best effort; if a phone is ever stuck zoomed, pinching out or reloading fixes it.

## Pool rules: hiding pieces and shaped platforms

- **Hiding a piece:** add its id to `HIDDEN_FROM_POOL` at the top of `sim.js` (currently both pendulums). It never shows up in a pool, but the piece still exists, so old tests, debug tools and saved layouts keep working. Remove the id to bring it back.
- **Shaped platforms** (`bar4`, `tee`, `zig`, `zag`, `hook`, `hookr`): plain platforms made of 4 squares in different layouts. A piece with a `cells` list occupies only those squares inside its bounding box, rotation turns the squares, other pieces can use the empty notches, and bombs and coats only see the real squares. Physically each one is a few merged rectangles so you can walk across a flat top without snagging.
- **Nested pool:** they are tagged `group: 'shape'` and are *not* in the main pool one by one. The pool gets a single "shaped platform" slot, which counts like any other piece, and that slot turns into a random shape (never the same shape twice in a pool while there are others left). On average about 0.45 shaped platforms show up per pool, at most one in the pool sizes I tested, and the slot also counts as a safe platform for the kinder pools after give-ups. To add a shape, add an entry with `group: 'shape'` and a `cells` list.

## Network feel (phone controllers)
- The controller opens an **unordered JSON data channel**, so one late packet never holds up the ones behind it.
- Movement is sent on change **and repeated every ~50 ms while held** (plus ~400 ms after release), each with a sequence number. The host ignores anything older than the newest one, so a dropped or late packet heals by itself and never rewinds or teleports the character (inputs only ever change what happens next).
- A jump tap shorter than one sim step still counts (`jumpPulse`). The host also lets go of a held input if a phone goes silent for 1.2 s.
- Each phone shows a small badge with its round-trip time and route (`local`, `direct` or `relay`). The host shows the same next to each phone in the lobby. Green is under 60 ms, yellow under 120 ms, red is slower or relayed. Use it to tell wifi problems from casting delay.

## Placing and picking (TV readability)
- Cursors are big with a white outline and a pulsing halo. Each ghost piece has a name pill, a thick white-and-colour outline, a pulsing frame, and a dotted line back to its cursor when they are far apart.
- The pick list on phones never reorders: a taken piece stays in its slot, greyed out and disabled, with "Taken by NAME". Updates happen in place, so a tap can't land on a card that just moved.
- Slime, Ice and Spike coats are drawn as dashed yellow cards tagged "Goes ON a block", with a bobbing arrow dropping onto a dimmed block. While placing one, every block that can take it pulses white.
- Placing: at 6 s left the phone buzzes and PLACE pulses, and the host shows "Auto-places in N" (or "Not on a valid spot!") on each ghost. At zero, any piece sitting on a valid spot is placed there (`autoPlaceAll`). Pieces on invalid spots are discarded as before.

## Gameplay changes (v1.0.10)
- **Ferris Wheel**: four 2x1 platforms on a circle of radius 2 inside a 6x5 area (only the platforms are solid). The radius is a whole number of tiles so every plate rests exactly on grid cells (a half-tile radius could not). Rotating the piece before placing flips the spin direction. Each plate is its own thing for coats and glue: you can coat any of the four, and anything slimed to a plate rides that plate. Glue a plate to the ground and only that plate stops. Two plates glued into one group move as one (`layout.plateGroups`). Test: `node tools/test-wheel.js`.
- **Conveyor** rotates four ways. Standing up (1x4), its left and right faces run opposite ways and carry you up or down (in the air, or on the ground when you lean into it). A belt is a loop: the top runs one way, the underside the other, and the two short ends run up and down (on a flat belt the left end carries you up and the right end down when its top runs right; on a standing belt the top end pushes along and the bottom end back).
- **Ladder** (1x3, helper): hold JUMP (or the up/down keys) near it to grab, JUMP climbs, letting go slides down slowly, left/right steps off (JUMP + direction jumps off). Reaching the top pops you out.
- **Moving platform, piston, rail saw** only reserve the cells they occupy at rest, so you can build inside their path. Platform and piston stop at whatever is in the way (the swing shortens to the free tiles, `pc.lim`); the saw cuts through everything.
- **Loop times**: every kind of moving or firing hazard has its own loop time (movers, saws, spinners, pendulums, wheel, piston, flame cycle, crossbow cadence), none a simple multiple of another (checked by `test-play2.js`). Copies of the same piece share it. Everything starts in sync and falls out of step as the round goes on.
- **Scoring**: reaching the goal only pays when someone actually died (fell, was hit, gave up or dropped). If everyone makes it, or the rest are just slow, nobody scores. One-player tests still score. The sole-finisher bonus is unchanged.
- The crossbow bolt flying through the air is larger and uses the crossbow's own palette (wooden shaft, steel head, red fletching, dark outline).

## Push and slimed platforms (v1.0.13)
- **Push**: shove whoever is right in front of you (within ~20 px, the way you face). They fly away from you with a small hop and lose control for 0.3 s. 0.9 s cooldown (a miss costs the same). Phone: PUSH button above GIVE UP. Keyboard: X or Shift. Gamepad: Square or Circle during the run. Shoving gives no points by itself.
- **Slimed platforms**: about 22% of platforms (planks, blocks and shaped platforms) arrive with one random block already slimed (`SLIME_CHANCE` in host.js). The slime shows on the pick card, on the phone, and on the ghost while you place it (the mark turns with the piece). When placed, it becomes a normal slime blob on that cell, so it sticks to players and glues neighbours like any other slime.

## Playable lobby and logo

While people join, the lobby is a small arena (`LOBBY_PIECES` in `host.js`) you can run around in: floor planks with a 4-tile gap, a ladder, floating platforms, a conveyor and a flag. Everyone who joins (phone, keyboard or gamepad) spawns at START and can run, jump, climb and shove (PUSH). Falling into the gap respawns you; touching the flag throws confetti and respawns you. Nothing scores in the lobby. Phones get the usual pad, jump and PUSH buttons plus a name button (✎) to rename. Space no longer starts the game (it jumps); use Enter or START. The logo is `assets/logo.svg`, shown on the landing page, the host lobby and the phone join screen. `lobbyplay.js` style test: join, run, jump, shove, die in the gap, respawn, Enter starts.

## Connected coats, frozen slime, anvil (v1.0.15)

- **Connected coats:** neighbouring cells of the same coat (slime, ice, spikes) draw as one surface: no inner outlines, rounded corners only on the outside, drips/icicles only off free undersides, spikes only on free sides. Coats of different glued groups never join (they can move apart). Code: `coatBlob`, `coatSets`, `coatNb` in `render.js`.
- **Frozen slime:** slime on an ice platform, or slime and an ice coat on the same cell (either one first), freezes. Frozen slime still glues pieces together, but is no longer sticky to players and is slippery to stand on. It is drawn pale teal with icicles. A cell can now hold one slime and one ice coat; spikes still need a bare block. `isFrozenCell` / `frozenMapFor` in `sim.js`; zones carry `frozen`.
- **Bodies:** `Sim.bodies` are loose physical objects that obey the same rules as players: gravity, solids, riding the platform they stand on (a spinner carries them and tips them off), conveyors, ice, slime, bounce pads, dash panels, cannons, black holes. They are solid for players (you can stand on one and it carries you). Add a new kind with an entry in `BODY_KINDS`, a `makeBody` call in the piece setup and a draw case.
- **Anvil** (hazard, 1x1): falls when the round starts; deadly while moving at 230 px/s or more (so a resting anvil is a safe block). Alone it is a free body. If slime glues it to anything it hangs on as a solid block of its group instead (`Sim.heavies`) and kills what it swings into when its group moves fast. Arrows stop on it. Death cause `anvil` credits the placer.
- Test: `node tools/test-anvil.js`.

## Fan and portals (v1.0.17)

- **Ferris wheel** is now radius 2 (6x5 area); the plates still rest on whole grid cells.
- **Fan** (helper, 2x1, rotates 4 ways): two 1-tile lanes of wind leave the "up" side, up to 3 tiles, each stopped by the first solid it meets (like the flame jet). Players inside a lane are accelerated along it up to `FAN_VMAX`; loose objects get a fraction (`windK`, 0.5 for the anvil, so it nudges but cannot lift one). The wind turns with the fan's group (a fan slimed to a spinner sweeps). Preview shows the 3-tile reach while placing. Code: `Sim._fans`, `Sim._wind`.
- **Portal** (helper, 1x2 door frame, rotates 4 ways, no hitbox): needs at least two on the table, and the pool always deals them in pairs. The game links two at random (orange end and blue end) and swaps to a different pair every `PORTAL_T` (6 s), never the same pair twice in a row unless there is only one pair; the open pair flickers for the last 0.8 s. The random pick is seeded from the pieces, so tests repeat. Players and loose objects whose centre enters an open door come out of the other one, travelling the same way through it. Speed is turned with the doors: walking into a vertical door drops you out of a horizontal one, and falling into a horizontal door shoots you sideways out of a vertical one. A minimum exit speed (`PORTAL_MINV`) and a short re-entry delay (`PORTAL_CD`) stop ping-ponging. Doors glued to a spinner turn with it, and the conversion works at any angle: speed is measured relative to the entry door (so a spinning door adds its own motion), turned from the entry door's axes to the exit door's, and the exit door's motion is added back. Arrows and rockets go through too (a rocket leaves along the nearest of its four directions). All open doors glow the same blue. Code: `Sim._portalTick`, `Sim._portalTry`.
- Tests: `node tools/test-fanportal.js`, `node tools/test-wheel.js`.

## Rocket launcher (v1.0.18)

Hazard, 1x2, rotates 4 ways: a scaffold (solid, stays put, can be coated) plus a rocket in front of it. After `ROCKET_DELAY` (1.6 s) the rocket shudders, lifts off, ramps up to `ROCKET_V` and flies straight. It is a kinematic loose body: players can stand on it, ride the nose, or press against its flank to hang on (jump to hop off), and none of that changes its course. It explodes when its tip hits a solid, or when a hazard touches it (arrow, saw, flame, spike, a fast anvil, another blast). The blast kills players within `ROCKET_R` (78 px) of the nose and sets off nearby rockets; the kill credits the placer. A black hole swallows it quietly, a portal sends it out of the other door. If a group moves the scaffold, the rocket launches along that group's direction at liftoff (snapped to 4 directions). Code: `Sim.stepRocket`, `Sim._explode`. Test: `node tools/test-rocket.js`.

## Slime block (v1.0.19)
A 2x2 helper (the platform version of Ice). It has **no hitbox**: you walk into it, sink at about 46 px/s, and drop out of the bottom if nothing is under it. Inside it you run at slime speed (0.45x) and hop at slime strength (0.62x), and you can always jump out (coyote is refreshed). Loose bodies (anvils, ...) sink slowly too. It glues to everything it touches, like slime does, so a block touching the ground is part of the ground, and one touching a mover rides it and carries you. Arrows, rockets and fire pass through it. Coats can't be placed on it. Test: `node tools/test-goo.js`.

### Coats stack (v1.0.20)
- **Ice on a slime block freezes that cell** into a hard, slippery ice block (the other cells stay goo). Frozen goo is solid: rockets explode on it, players stand on it.
- **Slime on slime = super slime** (cap: two layers). Run 0.25x, jump 0.43x, climbs slower. Slime on a slime block = **super goo**: sinks at ~23 px/s.
- **Ice on ice = super ice**: ice coat on an ice platform, or two ice coats on one cell. Turns and stops far more slowly (turn x0.45, drag x0.35).
- **Spike coat** can go on a slime block (sinking into it hurts). Spikes still need a bare cell, so no spikes on slimed cells.
- Rockets fly straight through unfrozen goo (soft), and still explode on anything hard.
- Tests: `tools/test-goo2.js`.

## Tesla coil and conductive metal (v1.0.21)
- **Tesla Coil** (hazard, 1x1, 4 rotations): its own cycle of 3.7 s (1.6 s off, 0.7 s charging sparks, 1.4 s bolt). The bolt is 4 tiles long and stops at the first solid, like the flame jet. Standing in it kills.
- **Metal conducts.** Tagged `metal: true` in `PIECES`: spikes, spike strips, big saw, saw block, crossbow, conveyor, ladder, anvil, cannon, fan, rocket launcher scaffold. If the bolt reaches a metal piece it becomes electric, and so does any metal touching it (flood fill over touching cells, also across moving groups). Touching electric metal kills; plain platforms (stone) do not conduct and stop the bolt, so they also break a chain.
- A rocket caught in a bolt or touching electric metal detonates.
- The slime block is drawn with the same texture as the slime coat (two layers deep; super goo is darker).
- Tests: `tools/test-tesla.js`.

## Electricity update (v1.0.22)
- **Insulation:** a slime or ice coat on a metal cell insulates it. The bolt stops there, the cell is never electric and passes nothing on. (A piece conducts as one unit, so the uncoated cells of the same piece stay live.)
- **Spike coats are metal:** a spike coat on a stone block conducts, and is lethal when electric.
- **Overclock:** electrified machines run 1.8x for as long as current flows plus 1 s (smooth ramp). Applies to conveyors (belt speed), fans (wind force), crossbows (fire rate), saw blocks (orbit) and the motors (mover, spinner, pendulum, piston; their clocks run ahead via `group.tAdd`). Motors, and the ladder, are now tagged metal too.
- Electric glow and arcs are painted on a scratch layer and masked by the pieces' own silhouettes (no grid).
- The ladder is drawn as steel.
- Climbing a ladder uses the climb sprites (alternating while moving); shoving uses the new shove sprite.
- **Custom art lives apart from Kenney's pack:** `assets/characters-custom/` (shove SVGs, the generator script and a README). `assets/characters/` stays the unmodified pack.
- Tests: `tools/test-tesla.js` (insulation, spike coats, overclock).

## Electricity, round 3 (v1.0.23)
- **Ferris wheel** conducts as one unit (a bolt on any plate electrifies all four plates) and overclocks, every plate's clock advancing together so they stay evenly spaced.
- **Flame jets** are metal: they conduct, and an electrified jet cycles 1.8x faster (overclock, +1 s after the current stops).
- **Portals** conduct. An electrified frame of an *active* portal electrifies the other end of the pair (an inactive/lone portal only conducts locally). Portals do not overclock.
- The **ladder** is wood again and no longer conducts.
- Tests: `tools/test-tesla.js` (wheel, flame, portal, ladder).

## Beach ball (v1.0.24)
- **Beach Ball** (helper, 2x2 spot, one 44 px ball): a loose body like the anvil, but light and bouncy (restitution 0.66, low friction, wind pushes it 2.4x). Not solid-metal: **rubber, so it doesn't conduct**.
- **Pushing:** walk into it and it rolls away ahead of you (up to ~190 px/s). A shove (the Fall Guys push) punts it.
- **Knock-back:** if it is travelling at you faster than 120 px/s and the closing speed beats 170 (300 if you are pushing into it), you are shoved back like a player shove and the ball loses most of its speed. Slow balls are harmless.
- **Pops** (and a burst of colour) on spikes, saws, rail saws, flames, a fast anvil, a rocket blast and arrows (the arrow is stopped too).
- **Soft:** `soft: true` in `BODY_KINDS`. A rocket's tip does not detonate on it; a rocket hitting it head-on pushes it along ahead of its nose (at rocket speed, the ball then flies free under gravity once the rocket is gone), a flank contact brushes it aside and a mere graze slips past. Slime-style softness: the same flag is the hook for future soft things.
- Portals, conveyors, fans, ice, slime, black holes and cannons work on it like on any body.
- Electric portals kill whoever walks through (confirmed).
- Tests: `tools/test-ball.js`.

### Rocket exhaust (v1.0.26)
A flying rocket now has a small exhaust hitbox behind it (22 x 12 px, narrower than the rocket itself, only while flying; nothing before launch). It counts as fire: it kills players (credited to the rocket's owner), pops a beach ball and sets off another rocket sitting right behind it. `ROCKET_EXH_L` / `ROCKET_EXH_W` in `sim.js`. Test: `tools/test-ball.js`.

## Performance fix: electrified pieces (v1.0.27)
Benchmarked (`tools/bench-sim.js` for the sim; a headless-Chrome frame timer for the renderer): the **sim was never the problem** (an electrified spinner costs about 4-40 microseconds per step). The cost was in the renderer's electric-effect masking, which cleared, masked and composited two full-size scratch canvases several times per frame. Measured in software-rendered Chrome, frames with an electrified spinner took up to ~83 ms (p95 ~41 ms) in `drawZaps`.
Fix: every scratch operation is now limited to the bounding box of the electric cells (instead of the full canvas) and the glow and arcs share a single masked layer (the glow is one union path, so cells never stack alpha). Same look; electric frames now cost ~3 ms (max ~9 ms) in the same software-rendered test, and a 12-cell wheel scene ~4 ms on average.

## Gem (v1.0.28)
- **Gem** (helper, 1x1, no hitbox): touch it to pick it up. It is consumed for the round on pickup, whoever placed it. Reaching the goal with it pays **+5 points per gem** (`GEM_BONUS`, shown as "+N gems" on the score screen); if the carrier dies, that is it: no bonus, and nobody else can take it. It is a normal piece, so it can ride a mover or sit on any glued group.
- Gems you carry are drawn as little diamonds beside you. Gem bonus is paid on top of the normal scoring, even in a round where nobody died (so a clean-sweep round can still score gem points).
- Test: `tools/test-gem.js`.
