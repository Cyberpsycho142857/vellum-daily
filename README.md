# VELLUM — Daily Cut-Paper Shadowbox Puzzle & Reddit Community Atelier

**VELLUM** is an original, tactile daily optical paper-craft puzzle and community exhibition built natively for **Reddit Devvit Web 0.15** (`React 19 + TypeScript + Tailwind CSS 4 + Hono + Devvit Redis + Devvit Scheduler`).

Inspired by **Charley Harper**, **Henri Matisse's Cut-Outs**, **Bauhaus color studies**, and **Japanese Ukiyo-e woodblocks**, players layer **translucent colored vellum**, **opaque matte gouache cardstock** (with physical layered cast shadows), and **die-cut cream window mats** inside recessed ash-wood gallery shadowboxes.

---

## Core Highlights

- **30 Hand-Illustrated Paper-Cut Artworks (Cubic Bézier + Vector Geometry)**: A curated gallery spanning wildlife, architecture, still life, and travel — from *Botanical Monstera*, *The Red Fox*, *Koi in the Lotus Pond*, *Morning Espresso*, *The Blue Whale*, *The Jazz Saxophone*, and *The Midnight Cat* to *Red Torii at Miyajima*, *Kyoto Moon-Gate Pagoda*, *The Great Horned Owl*, *Harbor Sailboat*, *Flamingo in Lagoon*, and *The Vintage Bicycle*.
- **3-Material Optical Paper Physics**:
  - **Translucent Colored Vellum** — real subtractive pigment blending (amber + cobalt = emerald, crimson + cobalt = plum, amber + crimson = persimmon, all three = obsidian).
  - **Opaque Matte Gouache Cardstock** — blocks underlying light and casts physical depth-scaled drop shadows onto lower layers.
  - **Die-Cut Cream Window Mats (`◩ Invert`)** — cuts negative-space apertures through a full-bleed matte paper frame, combined with strictly chiral **Mirror Flip (`⇄`)** and **Pigment Swap** challenges.
- **Tactile Victory Climax & 3D Exploded Layer Stack**: Reaching `100% EXACT` triggers a diagonal gallery light sweep, Pantone cut-paper motes, a synchronized wood-stamp audio cue, and a hand-stamped **Vermilion Collector Seal (`★ PAR` / `EXACT`)**. Toggle **3D Stack** on any shadowbox to inspect floating isometric paper layers in real depth, or trigger **Watch Stack** to replay your solved piece layer by layer.
- **15-Second Illustrated Stamp Workshop**: Compose your own 3–5 sheet shadowbox from **36 cut-paper stencils** — **12 hand-scissored figurative Art Stamps** (*Seated Cat*, *Curled Fox*, *Songbird*, *Koi Fish*, *Sailboat*, *Great Wave*, *Torii Gate*, *Pine Tree*, *Monstera*, *Cabin*, *Café Cup*, *Drift Cloud*) with live-colored SVG previews plus **24 architectural & chiral geometric stencils** — with live craftability and par validation, Redis-backed **Community Exhibition** publishing, deduplicated upvotes, shareable `?box=` URLs, and Reddit thread challenge comments.

---

## Game Modes

1. **Daily #XXX (6 Progressive Plates)**
   - Fresh UTC daily exhibition automatically posted at `00:00 UTC` via Devvit Scheduler (`/internal/scheduler/daily-post`), scaling from *Plate I · Light & Depth* through *Paper Cutout*, *Color Separation*, *Window Mat (`◩`)*, *Chiral Mirror (`⇄`)*, and *Exhibition Finale*.
   - Backed by Redis sorted-set leaderboards, authoritative move/par scoring, streak tracking, and spoiler-free Reddit comment stamps (`🟩` = Par, `🟨` = Crafted).
2. **Studio 18 Exhibition Series**
   - 18 permanent curated studies organized into 3 chapters (*I · Nature & Travel*, *II · Apertures*, *III · Masterworks*) with persistent local archiving.
3. **Community Exhibition & Composer**
   - 6 hand-composed signature Community studies plus player-published challenges from fellow Redditors, tracked with atomic Redis attempts, solves, and upvotes.

---

## Controls & Shortcuts

- **Rotate 90°**: Click any paper sheet directly inside `STUDIO BOX` or tap its rotate control.
- **Reorder Depth (Z-Order)**: Drag layer cards (`1:1` direct-manipulation reorder) or use layer arrows.
- **Mirror Flip (`⇄`) / Window Mat (`◩`)**: Toggle on stages where chiral mirror or negative-space aperture mechanics are unlocked.
- **`Space` (Hold)**: Pulse exact visual diff overlay against the target reference shadowbox.
- **`Z` / `Ctrl+Z`**: Unlimited Undo.
- **3D Stack / Hint / Watch Stack**: Inspect exploded isometric depth, request a single guided next move, or replay your finished assembly.

---

## Architecture

- **Frontend (`src/client/`)**: Dual-entrypoint React 19 + Tailwind CSS 4 webview (`splash.html` tall inline feed card powered by lightweight `GET /api/splash`, and `game.html` expanded atelier with Canvas 2D optical compositor + isometric 3D stack).
- **Shared Optical Engine (`src/shared/`)**: Deterministic 56×56 grid verification (`vellumEngine.ts`), normalized SVG path geometry (`artGeometry.ts`), 30 illustrated artworks (`artworks.ts`), daily/studio/community catalog (`levels.ts`, `paintings.ts`), and typed API contracts (`api.ts`).
- **Backend (`src/server/`)**: Hono server on `@devvit/web/server` with Redis sorted-set daily leaderboards, atomic hash counters + per-user dedup for Community puzzles, authoritative daily score verification, safe JSON error handling, moderator menu post creation (`/internal/menu/post-create`), idempotent `onAppInstall` trigger (`/internal/triggers/on-app-install`), and UTC midnight cron (`/internal/scheduler/daily-post`).

---

## Development & Devvit Commands

Requires **Node.js `>= 24.0.0`** and **Devvit CLI `0.15.4`**.

### Local Standalone Preview & Checks
```bash
npm install
npm run test:types      # TypeScript project build check
npm run lint            # ESLint across src/
npm run test:unit       # Unit tests (optical engine, artworks, server validation)
npm run build           # Build dist/client and dist/server via Vite + @devvit/start
npm run dev:local       # Local browser preview of /game.html with localStorage fallback
```

### Reddit Devvit Playtest & Hackathon Deployment
> **Hackathon Note:** Use `devvit upload` + `devvit install` onto a public test subreddit (`< 200` members) for judging. Do **not** run `devvit publish` (`npm run publish:post-hackathon`) during hackathon review.

```bash
npm run login                                   # Authenticate Devvit CLI
npm run deploy                                  # Typecheck, lint, build, and `devvit upload`
npm run dev                                     # Live `devvit playtest` against dev subreddit
npx devvit install <subreddit> vellum-daily     # Install uploaded version to your subreddit
```
