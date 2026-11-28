# Walkthrough-tour kit

Reusable tools for turning a builder's floor plan into a walkable 3D tour like this one.
The Madi Built tour in this repo is the reference build: copy this repo as the starting point.

| File | What it does |
| --- | --- |
| `plan.py` | The floor plan, traced in feet: walls, doors, windows, lights, room outlines, stairs. Run it to write `plan.json` (for the bake) and `public/js/plan.js` (for the tour). |
| `bake.py` | Bakes window daylight and lamp light into `public/assets/vol_*.png`. Re-run after any wall, door or window change. |
| `blender_scene.py` | Builds the exterior in Blender (`pip install bpy`) and renders photoreal stills. Args: `-- --out file.png --res 1920 --sam 110 --cam hero\|angle\|card [--dusk] [--aspect 0.525]`. |
| `card/` | Link-preview card: render `--cam card --aspect 0.525 --res 1200` to `card/bg.png`, edit `card.html` text, run `shoot.py`, save as `public/og-card.jpg`. |
| `test_shots.py` | Headless screenshots of chosen camera poses plus tour-path validation. |
| `test_controls.py` | Checks the phone sticks, keyboard, floor switching and controls panel. |
| `test_inapp.py` | Loads the tour as Instagram, Facebook and Safari to check the open-in-browser panel and lite mode. |

Run tests against `python3 -m http.server 8770` started inside `public/`.
