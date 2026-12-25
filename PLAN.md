# Tideglobe (working title): project plan

Wetrix-style terrain-and-water puzzling, on a small planet with its own gravity.
The game is original: its own name, art, music and levels. The rules follow Wetrix's style of play. Tetrisphere contributes the sphere and the mood, not its gameplay.

## 1. The two inspirations

**Wetrix (gameplay and mood).** Falling pieces raise or lower flat terrain in their own shape. You build walls, catch falling water in lakes, and score from the lakes. Water that spills off the board fills a drain, and a full drain ends the game. Too much land causes earthquakes. Bombs knock holes, fireballs evaporate water, ice freezes it.

**Tetrisphere (sphere and mood only).** Playing on the surface of a ball that you turn. Its block matching, digging, sliding, lives and magic weapons are **not** used.

## 2. The game in one paragraph

You look after a small planet. Gravity pulls everything towards its centre, so water runs downhill and around the planet instead of falling off. Pieces hover over it and you turn the planet to choose where they land. **Uppers** raise walls, **downers** cut land away, and **water** pours in. Lakes score points. Water that walls do not hold is lost into the **water bar**, and when the bar is full, the game is over.

## 3. What comes from where

| Feature | Source | In Tideglobe | When |
|---|---|---|---|
| Uppers, downers, water | Wetrix | The main loop | First version |
| Bombs, fireballs, ice, earthquakes | Wetrix | Same roles | First version |
| Rainbows and bonus events for great lakes | Wetrix | Our own versions, such as a rainbow arching over the planet | First version |
| Planet you turn under the cursor | Tetrisphere | Cursor stays centred, planet rotates | First version |
| Gravity towards the centre | New | Water flows around the whole planet | First version |
| The water bar | Wetrix | Fills with water your walls fail to hold; full means game over | First version |

## 4. Base rules

These are the default values. Section 5 makes them adjustable.

- **Board:** square cells covering the whole planet, about 600 at the default size. Each cell has a land height from 0 to 6 and an amount of water.
- **Half-square moves:** pieces move by half a checkerboard square, so walls can overlap by half. Underneath, each square is 2 x 2 smaller cells.
- **Readable terrain:** flat ground is muted; land gets brighter and paler with height, with dark edges on slopes.
- **Smooth hills:** the rules use square cells, but the terrain is drawn as rounded slopes between them.
- **Gravity:** "down" is always towards the planet's centre, everywhere on the surface.
- **Uppers:** add 1 height to every cell in the shape (line, L, T, square, corner, hollow square).
- **Downers:** remove 1 height from every cell in the shape.
- **Water:** adds water to the cells it lands on. It flows to lower neighbours.
- **Water bar:** a sphere has no edge to spill over, so water that spreads out thin because no wall holds it counts as spilled and fills the **water bar**.
- **Bomb:** punches a hole. Water next to it drains into the water bar until an upper patches it.
- **Fireball:** evaporates the lake it hits and lowers the water bar. On dry land it scorches a dent.
- **Ice:** freezes a lake for a few turns, so it cannot leak.
- **Earthquake:** total land above a limit fills a quake meter. When full, it damages random walls.
- **Score:** water held, multiplied by the number of separate lakes, with a bonus for bigger lakes.
- **Game over:** the water bar is full.

## 5. Modes and customisation

A core goal: the player gets far more control over a session than a puzzle game normally offers, starting with the size of the planet.

### Modes

| Mode | What it is |
|---|---|
| **Levels** | A campaign of designed stages, each with its own planet size, goal and hazards |
| **Classic** | Endless play on a standard planet, for high scores |
| **Custom** | The player sets everything and can save it as a preset |
| **More, to be decided** | Ideas: time attack, puzzle (fixed pieces), zen (no game over), daily planet |

A level is simply a saved set of settings plus a goal. The campaign, the other modes and Custom all run on one game engine, so a new setting works everywhere.

### Custom settings (starting list)

| Group | Settings |
|---|---|
| Planet | Size, starting terrain (flat, random hills, holes, ice), maximum height, corner peaks |
| Pieces | Which shapes appear and how often, piece size, rotation on or off, preview length |
| Water | Amount per drop, flow speed, drain rate, water bar size, starting water |
| Hazards | Each one on or off with its own frequency and strength, earthquake limit |
| Pace | Drop timer, speed-up rate, pause between pieces |
| Goals | Endless, target score, target lake, time limit, turn limit |
| Scoring | Lake size bonus, multiple lake bonus |
| Look | Theme, planet colours, water colour, camera distance, retro pixels on or off |

### What this demands

- **Nothing hard-coded.** Every number in section 4 is read from a session settings file from the first day.
- **Scaling with size.** Water bar size, earthquake limit and drop timer are set per unit of surface by default, so a huge planet and a tiny one both work.
- **Extreme values are allowed.** The game only blocks what cannot run, such as a piece bigger than the planet, and marks unusual sessions as not counting for high scores.
- **Presets and share codes,** so a player can send a session to a friend.

## 6. The sphere (the hardest part)

A sphere cannot be tiled with a perfect square grid, so there is a choice.

| Option | How it works | Good | Bad |
|---|---|---|---|
| **A. Cube-sphere (recommended)** | Six square grids, puffed into a ball | A real planet; water can travel all the way around | 8 corners where only 3 faces meet |
| B. Wrapping flat grid | What the sources describe for Tetrisphere: a flat grid that wraps, drawn to look round | Simplest logic | Not a true sphere; you can never see the whole planet honestly |

With option A, each of the 8 corners gets a fixed rock peak that pieces cannot cover. This hides the awkward spots and gives the planet landmarks.

**Checkerboard.** Two colours cannot line up everywhere on this sphere, because three faces meet at each corner. Three colours can: each face uses two of them, and no two touching squares ever match. Every theme therefore needs three ground colours.

**Variable size.** The player types any whole number of cells per face edge, with no upper limit. If a huge planet lags or drops frames, that is the player's choice. The only lower limit is the smallest planet that can run. The sizes below are just presets.

| Size | Cells per edge | Total cells | Taken by corner peaks (24) |
|---|---|---|---|
| Tiny | 5 | 150 | 16% |
| Standard | 10 | 600 | 4% |
| Large | 20 | 2,400 | 1% |
| Huge | 50 | 15,000 | under 1% |

Tiny planets lose a lot of room to the peaks, so the peaks need a way to be switched off, with a rule for pieces that cross a corner. Huge planets need camera zoom and a good map of the far side. We do not cap size for performance. At extreme sizes the game may freeze or run out of memory, not just slow down, so the settings are saved before a session starts.

## 7. Technology

- **TypeScript + Three.js + Vite**, playable in a web browser with keyboard or gamepad.
- Game rules kept separate from drawing, so they can be tested without a screen.
- Water is simulated cell by cell at a fixed rate. No physics engine.

Godot is the alternative if you want a desktop or console-style build from the start.

## 8. Milestones

A first prototype covers milestones 1 to 4 and part of 5 and 6. It uses plain JavaScript modules with no build step; TypeScript and Vite can come in when the real build starts. Not in it yet: ice, share codes, levels, music, themes and gamepad.

| # | Milestone | Done when |
|---|---|---|
| 1 | Planet and cursor | You can pick any planet size, rotate it, and the highlighted cell follows correctly across every face edge |
| 2 | Terrain pieces | Uppers and downers rotate, preview and land correctly, including across edges |
| 3 | Water | Lakes form, level out and leak; a test shows no water appears or vanishes unaccounted |
| 4 | A full game | Water bar, drop timer, score and game over work; you can play start to finish |
| 5 | Hazards | Bombs, fireballs, ice and earthquakes |
| 6 | Custom mode | A settings screen, presets and share codes |
| 7 | Levels | Level format, goals, progression and a first set of stages |
| 8 | Feel and polish | Themes, music, sound, camera, a mini-map of the far side, tutorial |

Play it after milestone 4 and tune before adding more.

## 9. Look and sound

The mood is late-90s console: loud, colourful and a bit surreal. We take the feeling of both games, not their artwork.

| Element | Direction |
|---|---|
| Terrain | Bold three-colour checkerboard stretched over soft, rounded hills |
| Water | Bright, see-through and shiny, so the ground shows underneath |
| Pieces | Floating swarms of small objects in the shape of the piece, with a shadow showing where they land |
| Sky | Swirling painted clouds that melt into space |
| Lettering | Chunky, slanted, gradient-filled, with a thick outline |
| Gauges | Physical objects in chrome frames: a cracking quake meter, a tank that fills with lost water |
| Effects | Rainbows, smoking fireballs, splashes, droplets everywhere |
| Rendering | Optional low-resolution "retro pixels" filter |
| Music | Original 90s-style electronic and techno tracks that build as danger rises |

Each theme changes the planet colours, the sky and the music together. The first concept uses orange, violet and teal.

## 10. Risks

- **You only see half the planet.** Lakes can leak out of sight. Plan for a mini-map and off-screen leak warnings early.
- **A closed ball may be too forgiving or too harsh.** The drain rate decides this, so make it a setting and tune it by playing.
- **Curved water can be hard to read.** Keep the camera fairly close and colour water by depth.
- **So many settings can overwhelm.** Show presets first and keep the full list behind an advanced screen.
- **Combinations cannot all be tested.** Test the extremes of each setting, and accept that some custom mixes will play badly.

## 11. Open questions

1. One player only at first? (Assumed yes.)
2. Which extra modes do you want most?
3. What is a level's goal: score, lake size, survival, or a mix? (Assumed a mix.)
4. Which extra settings should come next in the menu?

## Sources

- [Wetrix, Wikipedia](https://en.wikipedia.org/wiki/Wetrix)
- [Wetrix FAQ, Neoseeker](https://www.neoseeker.com/wetrix/faqs/27456-walkthrough.html)
- [Tetrisphere, TetrisWiki](https://tetris.wiki/Tetrisphere)
- [Tetrisphere, Wikipedia](https://en.wikipedia.org/wiki/Tetrisphere)
- [Tetrisphere, Hard Drop wiki](https://harddrop.com/wiki/Tetrisphere)
