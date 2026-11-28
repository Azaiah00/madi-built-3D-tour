# Madi Built Plan Spotlight: walkable 3D tour (concept)

A walk-through 3D version of the Madi Built "Plan Spotlight" two-story home (3 bed, 2.5 bath,
2-car garage). It runs in any modern phone or desktop browser: walk both levels, switch to
dollhouse view, take the guided tour, and slide from midday to night.

## What's in this folder

| Path | What it is |
| --- | --- |
| `public/` | The finished website. This is the only folder that gets published. |
| `public/index.html` | The page: welcome screen, controls, end card, share preview tags. |
| `public/js/tour.js` | The 3D app, bundled and minified (built from `source/app.mjs`). |
| `public/js/plan.js` | The floor plan data: walls, doors, windows, lights. |
| `public/assets/` | Models (`.glb`), textures, skies and baked lighting. |
| `public/og-house.jpg` | The 1200x630 picture that shows when the link is shared. |
| `source/app.mjs` | The readable source of the 3D app. Edit this, not `tour.js`. |
| `netlify.toml` | Netlify build and header settings. |

## Deploy on Netlify (first time)

1. Push this folder to GitHub (repo `Azaiah00/madibuilt-3d-tour`).
2. In Netlify: **Add new site > Import an existing project > GitHub** and pick the repo.
3. Netlify reads `netlify.toml` on its own (build `npm run build`, publish `public`). Click **Deploy**.
4. In **Site configuration > Change site name**, set it to `madibuilt-3d-tour`, so the link is
   `https://madibuilt-3d-tour.netlify.app`.

If you choose a different site name or a custom domain, change the address in the six
`og:` / `twitter:` lines near the top of `public/index.html` (search for `madibuilt-3d-tour.netlify.app`),
or the share preview picture will not show up in Instagram, text or email.

## Making changes

- Text on the welcome screen or end card: edit `public/index.html`.
- Anything in 3D (furniture, colors, tour stops): edit `source/app.mjs`, then run
  `npm install` once and `npm run build`. Netlify also runs the build on every deploy.
- Test locally: `npm run dev`, then open http://localhost:5173.
- `npm run build` also stamps a version onto the script links in `index.html` (`js/tour.js?v=...`), so phones load the new code right after each deploy instead of an old cached copy.

## Notes

- The page is set to stay out of Google (`noindex`) because it uses Madi Built's name
  and is not their official product.
- First load is about 15 MB (mostly furniture models and textures); after that it is cached.
- See `CREDITS.md` for model, panorama and library licenses.
