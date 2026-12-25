# Tideglobe

A terrain-and-water puzzle game on a small planet with its own gravity. Raise walls, catch water in lakes, and keep loose water out of the water bar. When the bar is full, the game is over.

It is an original game inspired by the play style of Wetrix and the spherical playfield of Tetrisphere. "Tideglobe" is a working title, and this is an early prototype.

## Run it

You need Python (or any static file server) and an internet connection, because Three.js loads from a CDN.

```
python -m http.server 8317 --bind 127.0.0.1
```

Then open http://localhost:8317/index.html

## Controls

| Action | Input |
|---|---|
| Move half a square | Arrows or WASD |
| Move a full square | Shift + move |
| Jump to a spot | Click |
| Rotate | Q and E |
| Drop | Space |
| Look around, zoom | Drag, scroll |
| Pause, mute, retro pixels | P, M, R |

## Tests

The rules run without a screen. With Node.js installed:

```
npm test
```

## Files

- `src/planet.js`: the sphere's grid, movement across faces, checkerboard
- `src/game.js`: rules, water, scoring and all settings
- `src/view.js`: 3D drawing
- `src/main.js`: menu, controls, HUD and sound
- `concept.html`: the early concept picture
- `PLAN.md`: the full design and what comes next
