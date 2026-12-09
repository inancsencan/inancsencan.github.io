# NeuralField: p5.js/WebGL comparison

Independent reimplementation of `neuralfield2_backup8.rar` `prototype.html`, `prototype.css`, and `prototype.js`. **No changes to the original Three.js project** and **no LLM connection**.

## Run

Open `index.html` in Chrome, or use VS Code Live Server / `python -m http.server 8001` in this folder and visit http://localhost:8001. Requires internet access for p5.js CDN and fonts. Press **START FIELD**, then use the original controls. Drag on the dark background to orbit, mouse wheel to zoom; press **H** to hide the interface.

## What is reproduced

- Original velocity field with seeded vortices and corruption curl field.
- Seeded jittered grid for the baseline 200 paths and seeded clustered additions of 20 paths.
- Streamline integration, boundary stopping, velocity-dependent Z field.
- Centripetal Catmull–Rom sampling for 3D path rendering; 4-sided 0.009-radius tubes with 216 longitudinal segments by default.
- Indexed GPU buffers created once per batch; GPU animation and fragment clipping for growth, sway, wave and hot-color mixing.
- Growth time, corruption slider, Add Lines, auto-corruption, controls, reset, boundary, orbit/zoom.

## Differences / limitations

- p5.js owns canvas and animation loop, while a custom raw WebGL program draws indexed tube buffers on its WEBGL drawing context. This is **p5.js + WebGL**, not a pure high-level `beginShape` implementation.
- Shader lighting approximates the Three.js HemisphereLight, directional lights and ACES tone mapping; pixel-exact matching is not expected.
- Original Three.js tube frames are parallel-transported; this port uses projected previous frames and may differ in local tube twist.
- Geometry-building time and FPS will vary; high line counts and long paths can be expensive.
- No audio, no Python connection, no inference/LLM functionality, by design.
- Automated visual/browser validation was not possible in this environment. Source syntax checked with `node --check`.

## Suggested controlled comparison

Run original `prototype.html` alongside this `index.html` at the same window resolution. Keep seed=806, vortex count=3, vortex strength=1, line count=200, line length=1. Compare the field after 12 seconds. Set corruption=0.5 and click Add Lines once, then compare again.
