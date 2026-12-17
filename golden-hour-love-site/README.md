# Golden Hour — a little love website

A lightweight, responsive, no-build static website. Open `index.html` directly, or serve this folder with any static web server.

## Run locally
- Double-click `index.html`, or
- From this folder run: `python -m http.server 8000`
- Visit `http://localhost:8000`

## Performance notes
- Canvas 2D only; no framework, WebGL, video, or runtime dependencies.
- Animation is rendered at a reduced internal resolution and capped around 30 FPS.
- Device pixel ratio is capped to limit fill-rate on low-end phones.
- Particle count is capped; rendering pauses while the tab is hidden.
- Respects the operating system's reduced-motion preference.

The fonts are loaded from Google Fonts when online; system fallbacks are included.
