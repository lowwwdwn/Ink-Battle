# Margin Wars

A doodle shooter that runs in the browser and works on old iPads. Everything is in one file, `index.html`.

## Modes

- **Solo:** Fly an inked rocket across graph paper and splat waves of highlighter blobs. Every 5th wave there's a boss called The Big Eraser. Stars, bubbles and hearts are power-ups.
- **Ink Battle (friends):** Everyone joins the same room code and splats each other with ink in a shared arena. Erasers and rulers block shots. It takes 3 hits to splat someone, and the first to 7 splats wins the round.

## Controls

| | iPad | Keyboard / mouse |
|---|---|---|
| Solo | Drag anywhere to fly. You fire by yourself. | Arrows or WASD, or move the mouse. P pauses. |
| Ink Battle | Left thumb moves. Hold the right side to shoot (it aims for you), or drag to aim. | WASD to move, mouse to aim, click or Space to shoot. |
| Hide | Hide button, two-finger tap (solo), three-finger tap (battle) | Esc |

Hiding switches to a plain math textbook page. Double-tap the blue lesson number, or press Esc, to come back. In Ink Battle you show as "away" while hidden, so you can't be splatted.

## Running it

- **Solo:** Open `index.html` in any browser. It works offline except for the handwriting font.
- **Ink Battle:** Multiplayer only works when the page is opened as a Claude artifact. It uses the artifact `room` capability. Players must be signed in to Claude and invited to the artifact.

## Performance notes

- Sprites and the graph paper are drawn once onto offscreen canvases, then copied each frame.
- The game caps resolution and lowers it automatically if frames run slow.
- It avoids newer JavaScript and CSS features so older iPad Safari can run it.
