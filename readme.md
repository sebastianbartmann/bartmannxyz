# bartmann.xyz

Personal site: FastAPI and Jinja templates, no build step.

- Run locally: `make run` (http://127.0.0.1:2000).
- The look is the one of thirdpartycheck.com (decision 2026-11-25). `app/static/css/chrome.css`
  (fonts, `--ui-*` colour tokens, header, footer) and `site.css` are copies from the `tpc`
  repository (`tpc/site_assets/`); do not edit them here, change tpc first and copy again.
  Styles only this site needs go into `local.css`: tokens only, 4px/5px radii, no shadows.
  Templates use tpc's class names and its header and footer markup.
- Self-hosted Jersey 10 sets the wordmark and primary titles. IBM Plex from tpc handles
  prose, navigation and metadata. The tab icon (a "b" on black: `favicon.svg`,
  `favicon.ico`, `apple-touch-icon.png` in `app/static/`) is served from the root paths.
- All routes share the Jinja environment in `app/templating.py`.
- Deployed by Coolify on the Hetzner host from `main`, using the `Dockerfile`.
- The full-screen home intro keeps the shared light/dark palette with IBM Plex Mono
  and Jersey 10 lettering. Compare the default Freestyle at `/` to Downpour (`/?heads=tiny`),
  Woodcut (`/?heads=etch`) and FPV pilots (`/?heads=pilots`). Each preview loads just
  its own style script before `rain.js`. Freestyle (`/?heads=freestyle`) combines
  denser, smaller Woodcut portraits with a yaw spin, Matty flip, axial roll and
  punch-out backflip. Random cruise speeds vary the timing between maneuvers.
  During the Matty flip the quad and contact sparks use a foreground canvas
  on approach, then pass under the name and climb behind it. Rain stays behind the name.
  `app/static/scripts/rain.js` runs the canvas animation, tracks
  the name for drone routing and the links for collisions, and pauses when the intro leaves the viewport.
  `quad.js` draws the micro FPV quad. `bartsim/portraits.py` interpolates three paintings
   per look into 65 poses in each `turn-*.webp` sprite sheet. Every head in the rain
   must have a beard (full, long or braided). Keep the 6px transparent gutter
  in sync with `rain.js`. Head and quad contact uses both sprites' alpha masks. Run the command in the script
  header after editing the source art or landmarks. `/?heads=original` uses the earlier
  PNG illustrations with separate motion below the chin. Review
  the full artwork set at `/static/portraits.html`. No source photographs are needed.
  `bartsim.wasm` supplies gusts, prop wash and flight response. The compiled module ships
  with the site; only changes to the Blood source in `bartsim/` require rebuilding it.
- Posts are templates in `app/templates/blog/posts/` extending `blog/post.html`, which adds the
  way back and the date above the title. A new post sets the `post_title` and `post_date`
  blocks and gets a row in `blog/partials/overview.html` and `app/static/sitemap.xml`.
- Coolify does not deploy on push; start the deploy through its API (vault:
  `infrastructure/hetzner.md`).
