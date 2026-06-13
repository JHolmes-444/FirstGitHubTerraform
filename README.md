# Vector Vanish — Arrow Logic Puzzle

A small, self-contained browser puzzle game. The grid is packed with arrows.
Tap an arrow and it **launches off the grid** in the direction it points — but
only if its straight-line lane to the edge is clear of other arrows. Clear the
whole grid to win, then keep going as the boards grow.

It's inspired by the "fire the arrows off the board" genre of logic puzzles, but
it's its own thing: original name, art, copy, and a 1–3 star rating system that
grades how cleanly you solve each board.

## Play it

No build step, no dependencies. Just open `index.html` in any modern browser:

```
# from the project folder
open index.html        # macOS
xdg-open index.html    # Linux
start index.html       # Windows
```

Or serve it locally:

```
python3 -m http.server 8000
# then visit http://localhost:8000
```

## How to play

- **Tap an arrow** to launch it off the grid in the direction it points.
- An arrow can only leave if **nothing is in its lane** between it and the edge.
- Tap a blocked arrow and it just shakes — clear its path first.
- Removing one arrow often **unblocks a chain** of others.
- Clear every arrow to finish the level. Boards get bigger and denser as you go.

### Controls

| Action            | How                          |
| ----------------- | ---------------------------- |
| Launch an arrow   | Click / tap it               |
| Hint              | 💡 button or `h`             |
| Undo              | ↺ button or `Ctrl/Cmd + Z`   |
| Restart level     | ⟳ button or `r`              |
| New random level  | ✦ button or `n`              |
| Toggle sound      | 🔊 button                    |

## Scoring

Each clear is graded:

- **★★★** — solved in par (no wasted taps)
- **★★** — a little slack
- **★** — cleared, but the long way around

## How levels stay solvable

Boards are generated **in reverse removal order**. Each arrow is placed only with
a direction whose lane to the edge is already clear of previously placed arrows.
Playing that sequence forward is therefore always a valid solution, so every
generated level can be completed.

## Project structure

```
index.html   — markup and layout
styles.css   — theme, board, animations
game.js      — game state, level generation, rules, audio
```

All progress (current level, sound preference) is saved in `localStorage`.
