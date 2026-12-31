# Daybreak

A realistic racing game for phones. Three laps of a misty country road at sunrise, five rivals, one thumb to steer. It runs in the browser and installs to an iPhone Home Screen.

## Play

- **Steer:** drag anywhere with your thumb. The car accelerates by itself.
- **Drift:** hold while steering to slide and fill the boost. Held straight, it brakes.
- **Boost:** hold to spend it. Following close behind a rival also fills it.
- **Pause menu:** camera (chase, close, bumper), sound, graphics, and tilt steering.

| Level | What changes |
| --- | --- |
| Easy | The car brakes for bends and follows the road, so all ages can join in |
| Sport | Faster rivals, some help with braking |
| Pro | No help |

Keyboard: arrows or A and D to steer, Space for boost, Down to drift, C for camera, P to pause. Game controllers work too.

## Put it on an iPhone

1. Open the game's GitHub Pages address in Safari.
2. Tap **Share**, then **Add to Home Screen**.

It works offline after the first full load (about 7 MB).

## Files

| File | What it does |
| --- | --- |
| `index.html` | Screens and layout |
| `src/main.js` | Driving, rivals, camera, menus. Difficulty numbers are in `MODES` |
| `src/track.js` | The circuit. Move the points in `P` to reshape it |
| `src/world.js` | Road, land, grass, trees, barriers |
| `src/look.js`, `src/post.js` | Sun, sky, haze, and the camera effects |
| `src/car.js`, `src/sound.js` | The cars, and the sound, which is made live |
| `sw.js` | Offline support. Raise the cache number when adding or removing files |
| `tools/` | Scripts that prepared the files in `assets/`, kept for reference |

There's no build step. To run locally: `python3 -m http.server`, then open http://localhost:8000.

## Credits

| What | Who | Licence |
| --- | --- | --- |
| Car, changed here: logos removed, simplified, repainted | [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) by Eric Chadwick, Darmstadt Graphics Group GmbH, from a public domain model by Unity Fan | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Sky, changed here: horizon cleared, cloud added | Spruit Sunrise, Poly Haven | CC0 |
| Grass texture, changed here: evened out and recoloured | [OpenGameArt](https://opengameart.org/content/backgrounds-topdown-games), via three.js | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Trees, leaves, bark, soil | [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck | MIT |
| 3D library | [three.js](https://threejs.org) | MIT |

The car, drivers and circuit are fictional.

## Shared game shelf (`arcade.js`)

`arcade.js` links this game to the others and adds the math bonus, the skill tracker and screen breaks. The same file is in every game's repo: change one, then copy it to the rest. Progress is saved on the device only.

- **Math bonus:** five second grade questions for an in-game reward. One easy win, three on the focus skill (subtraction to start), then another win or a different skill. New steps are shown with pictures first, and a miss brings up the picture instead of the answer.
- **Questions in play:** one question at natural stops, a second chance for answering three when a run ends, and upgrades earned three questions at a time. How often is set under For grown-ups.
- **Pit stop:** after each lap, one question fills the boost tank and makes boost free for a few seconds.
- **Skill tracker:** a step is known after 4 right in a row, or 5 of the last 6, on the first try. See it under All games, For grown-ups.
- **Screen breaks:** after 20 minutes of play, a one minute break at the next natural stop. Timing can be changed under For grown-ups.
