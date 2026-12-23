# bartmann.xyz

Personal site: FastAPI and Jinja templates, no build step.

- Run locally: `make run` (http://127.0.0.1:2000).
- The look is the one of thirdpartycheck.com (decision 2026-11-25). `app/static/css/chrome.css`
  (fonts, `--ui-*` colour tokens, header, footer) and `site.css` are copies from the `tpc`
  repository (`tpc/site_assets/`); do not edit them here, change tpc first and copy again.
  Styles only this site needs go into `local.css`: tokens only, 4px/5px radii, no shadows.
  Templates use tpc's class names and its header and footer markup.
- Fonts are the self-hosted IBM Plex files from tpc in `app/static/fonts/`. There is no logo
  mark in the pages, as on thirdpartycheck.com. The tab icon (a "b" on black: `favicon.svg`,
  `favicon.ico`, `apple-touch-icon.png` in `app/static/`) is served from the root paths.
- All routes share the Jinja environment in `app/templating.py`.
- Deployed by Coolify on the Hetzner host from `main`, using the `Dockerfile`.
- Home page background: `app/static/scripts/rain.js` runs the canvas animation, tracks panel
  collisions and steers one FPV quad along a route based on the actual card positions.
  `quad.js` draws the aircraft. `beard.js` builds nine views of each portrait selected by
  `BEARDS` in `rain.js`. The PNGs in `app/static/images/bartmann/` are 512px wide; head
  width 50.8%, head centre at 50% / 35.1% of the width.
  `bartsim.wasm` supplies gusts, prop wash and flight response. The compiled module ships
  with the site; only changes to the Blood source in `bartsim/` require rebuilding it.
- Posts are templates in `app/templates/blog/posts/` extending `blog/post.html`, which adds the
  way back and the date above the title. A new post sets the `post_title` and `post_date`
  blocks and gets a row in `blog/partials/overview.html` and `app/static/sitemap.xml`.
- Coolify does not deploy on push; start the deploy through its API (vault:
  `infrastructure/hetzner.md`).
