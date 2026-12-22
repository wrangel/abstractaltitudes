# Abstract Altitudes

Capturing aerial imagery through drone flights, showcasing landscapes & cityscapes, and unique perspectives from above.

## Table of Contents

- [Features](#features)
- [Technologies Used](#technologies-used)
- [Prerequisites](#prerequisites)
- [Environment Variables](#environment-variables)
- [Installation](#installation)
- [Usage / Scripts](#usage--scripts)
- [Media Upload Folder Layout](#media-upload-folder-layout)
- [Contributing](#contributing)
- [License](#license)
- [Contact](#contact)
- [Acknowledgments](#acknowledgments)

## Features

- **Image Gallery** – high-resolution stills
- **Interactive Map** – every shot geotagged
- **Pano Viewer** – 360° spherical images via Marzipano
- **Responsive Design** – desktop, tablet & mobile
- **PWA ready** – installable offline app

## Technologies Used

- **Frontend**: React 19 + Vite
- **Backend**: Node.js 26 + Express
- **DB**: MongoDB Atlas (collection `abstractaltitudes`)
- **Object Storage**: Cloudflare R2 bucket, served at `media.abstractaltitudes.com` (S3-compatible API)
- **CDN / Delivery**: BunnyCDN pulls from R2 (thumbnails, images, pano tiles; resizing via `?width=`)
- **Image Processing**: Sharp
- **Reverse Geocoding**: Mapbox
- **Containerisation**: Docker / Docker Compose

## Prerequisites

1. MongoDB Atlas cluster + database with a collection named `abstractaltitudes`
2. Cloudflare R2 bucket + an R2 API token (*Object Read & Write*, scoped to that bucket)
3. Mapbox account (https://mapbox.com) – enable **Geocoding API**
4. Google Cloud account – enable **Maps JavaScript API** (key reserved for future use)
5. Node ≥ 26 & pnpm ≥ 11
6. Docker Desktop (only if you run the containerised version)

## Environment Variables

The table below shows every key you must supply.  
Put them in `.env` (local dev) **and** `env.production` (build time) unless the **Scope** column says otherwise. Storage keys are needed only by the `pnpm manage` scripts on the Mac — production never talks to the bucket.

| Variable                   | Example / Hint                    | Scope         | Purpose                                                |
| -------------------------- | --------------------------------- | ------------- | ------------------------------------------------------ |
| `MONGODB_SERVER`           | `host-00-00.xxx.mongodb.net:27017,host-00-01.xxx.mongodb.net:27017,host-00-02.xxx.mongodb.net:27017` | both | MongoDB Atlas replica-set hosts (comma-separated, with port) |
| `MONGODB_DB`               | `abstractaltitudes`               | both          | database name                                          |
| `MONGODB_DB_USER`          | `dbUser`                          | both          | Atlas DB user                                          |
| `MONGODB_DB_PASSWORD`      | `superSecretPw`                   | both          | Atlas DB password                                      |
| `R2_ENDPOINT`              | `https://<account-id>.r2.cloudflarestorage.com` | `.env` only | R2's S3-compatible endpoint                      |
| `R2_BUCKET`                | `abstractaltitudes-media`         | `.env` only   | bucket Bunny pulls from                                |
| `R2_ACCESS_KEY_ID`         | from the R2 API token             | `.env` only   | Object Read & Write, this bucket only                  |
| `R2_SECRET_ACCESS_KEY`     | from the R2 API token             | `.env` only   | its secret                                             |
| `MAPBOX_SECRET_TOKEN`      | `sk.eyJ1Ijoi……`                   | **prod only** | server-side reverse-geocoding                          |
| `VITE_MAPBOX_PUBLIC_TOKEN` | `pk.eyJ1Ijoi……`                   | both          | browser-side tiles & fonts                             |
| `VITE_GOOGLE_MAPS_API_KEY` | `AIzaSyA……`                       | both          | Google services (reserved)                             |
| `VITE_API_URL`             | `http://localhost:8081/api`       | **dev only**  | front-end → back-end route                             |
| `VITE_API_URL`             | `/api`                            | **prod only** | same route, root-relative                              |
| `VITE_BUNNYCDN_BASE_URL`   | `https://yourzone.b-cdn.net`      | both          | BunnyCDN pull zone base URL for tiles & thumbnails     |
| `CORS_ORIGINS`             | `https://abstractaltitudes.com`   | both          | comma-separated allowed CORS origins                   |
| `VITE_GOOGLE_MAPS_MAP_ID`  | `abc123def456`                    | both          | Google Maps Map ID for styled map                      |

---

The table below shows every key you must supply.  
Put them in `.env` (local dev) **only** for the following new folder paths used in media management and archiving:

| Variable            | Example / Hint           | Scope        | Purpose                                                      |
| ------------------- | ------------------------ | ------------ | ------------------------------------------------------------ |
| `INPUT_DIRECTORY`   | `/Users/me/DroneUploads` | **dev only** | Base folder containing media folders to ingest and process.  |
| `OUTPUT_DIRECTORY`  | `/Users/me/DroneJPGs`    | **dev only** | Destination folder for converted high-res JPEG images.       |
| `ARCHIVE_DIRECTORY` | `/Users/me/DroneArchive` | **dev only** | Folder where processed media folders are moved after upload. |

> **Note:** These directories are used by the backend management scripts for organizing, converting, archiving, and uploading drone media content locally during ingestion before cloud upload. They must be properly configured on your local system but should _not_ be defined in production environment files or build-time configs.

---

### Why these variables matter

- **`INPUT_DIRECTORY`** is where the uploader scans for new drone media uploads (original RAW, TIFF, panoramas, etc).
- **`OUTPUT_DIRECTORY`** is where your conversion script exports high-quality JPEGs from TIFF or panorama sources for downstream use.
- **`ARCHIVE_DIRECTORY`** is where processed media folders are moved after successful upload and conversion, preventing duplicate processing.

---

Add these entries with appropriate absolute paths to your `.env` file only, as they represent local file system paths used during development and batch ingestion.

&gt; [!IMPORTANT]  
&gt; Never commit `.env` or `env.production`; they are already listed in `.gitignore`.

## Installation

```bash
git clone https://github.com/wrangel/abstractaltitudes.git
cd abstractaltitudes
pnpm install
```

Create the two env-files in the root (see table above) and fill in the values.

## Usage / Scripts

| Command       | Purpose                                                                                |
| ------------- | -------------------------------------------------------------------------------------- |
| `pnpm dev`      | Start backend + Vite frontend locally (no Docker)                                      |
| `pnpm test:unit`| Unit tests for `src/shared/` (node:test, no framework)                                 |
| `pnpm test`     | Build & run the full stack locally in Docker                                           |
| `pnpm prod`     | Build images and push `wrangel/abstractaltitudes-{frontend,backend}:2.1` to Docker Hub |

### Keeping things up to date

Two separate concerns, deliberately not one command:

| What                 | How                                                             |
| -------------------- | --------------------------------------------------------------- |
| Project dependencies | Renovate PRs (`.github/renovate.json5`) — CI runs the tests      |
| Homebrew / this Mac  | A weekly launchd agent, outside this repo (see below)            |

Homebrew used to be upgraded by `./scripts/update-mac.sh` here. That script is
gone: a machine chore does not belong in a project repository, where it ends up
on the NAS, in Docker build context and in every clone. It now lives at
`~/SynologyDrive/Matthias/Programming/automation/homebrew-update.sh` on the Mac
and runs itself Mondays at 09:00 via `com.matthias.homebrew-update.plist`,
logging to `~/Library/Logs/homebrew-update.log`. Pass `--dry-run` to see what
would change without upgrading.

`pnpm dev -u` used to do both. It deleted `pnpm-lock.yaml` and ran
`pnpm up --latest`, which mattered because `Dockerfile.*` and CI install with
`--frozen-lockfile` — so the lockfile decides what ships, and regenerating it
unreviewed meant production got whatever was newest that morning. The flag now
just prints where to go instead.

Renovate runs Monday mornings: minor and patch updates arrive as two grouped PRs,
majors one PR each, GitHub Actions and Docker base images monthly. Security
fixes skip the schedule. Only versions at least 3 days old are proposed, and
Renovate merges the PR itself when `test` and `build` pass — except npm majors,
which wait for you. The **Dependency Dashboard** issue lists what is
pending and anything that failed, so check it if the PRs stop coming. CI does
not run `frontend:build` (see the note in `ci.yml`), so a major bump to Vite,
React or the viewers still wants a local `pnpm test` before merging.

Why not Dependabot: it supports pnpm 7–10, and on pnpm 12 every run failed
without opening a PR. The same upgrade also hid our dependencies from GitHub's
dependency graph, which is what `pmOnFail: ignore` in `pnpm-workspace.yaml`
fixes, and CI checks that it stays fixed.

To change pnpm version, edit `packageManager` in `package.json` (Renovate
proposes this too). The Dockerfiles read it from there. Don't use
`pnpm self-update`: it rewrites that field as a side effect.

### Production on the NAS

`.github/workflows/images.yml` builds and pushes the images on every merge to
`main`; the Synology NAS only pulls and restarts them with
`scripts/prod-deploy.sh` (kept out of git, synced to the NAS by Synology Drive).

The NAS runs **`docker-compose.nas.yml`**, not `docker-compose.yml`: both
containers use the host network and listen on `127.0.0.1` only (nginx on 3000,
the backend on 8081), and the Cloudflare tunnel reaches nginx at
`localhost:3000`. The project's Docker bridge network broke three times after a
deploy (no DNS out of the containers, no traffic between them), which host
networking rules out. `docker-compose.yml` stays the file for building and for
local `pnpm test`; the nginx image takes its listen and backend addresses from
`NGINX_LISTEN` / `BACKEND_UPSTREAM` (defaults `80` and `backend:8081`), so one
image serves both. CI runs the image both ways.

An hourly workflow (`.github/workflows/uptime.yml`) opens an issue labelled
`outage` if the gallery stops working for visitors.

### Database backups

The database is on MongoDB Atlas's free tier, which keeps **no backups**, and
Atlas admits only the home IP. So the NAS backs it up: DSM Task Scheduler runs
`scripts/backup-db.sh` weekly as root. It exports every collection from inside
the backend container (`src/backend/tools/exportDb.mjs`) to
`backups/db/atlas-YYYY-MM-DD.json.gz` in this project folder and keeps the
newest 12. Synology Drive copies them to the Mac, and Time Machine from there.
`backups/` is gitignored. A database with fewer than 50 documents is treated as
a failure, so a broken export never replaces a good backup.

The file is canonical Extended JSON — readable in a text editor, and exact on
restore (ObjectIds, dates and number types survive). To restore, on the NAS:

```bash
# 1. Look first: restore into a separate database, inspect it in Atlas.
gunzip -c backups/db/atlas-2026-11-23.json.gz | docker exec -i \
  -e MONGODB_URI='mongodb://USER:PASSWORD@HOSTS/restore_check?tls=true&authSource=admin' \
  abstractaltitudes-backend-1 node src/backend/tools/restoreDb.mjs

# 2. The real thing. Without --replace it refuses to touch non-empty collections.
gunzip -c backups/db/atlas-2026-11-23.json.gz | docker exec -i \
  abstractaltitudes-backend-1 node src/backend/tools/restoreDb.mjs --replace
```

`--replace` drops each collection in the backup and restores it — click counts
gathered since the backup are lost. CI tests export, guard, pruning and restore
against a real MongoDB on every build.

### Atlas access list (dynamic home IP)

Atlas admits only the home IP, which is dynamic. `scripts/atlas-ip-sync.sh`
runs hourly on the NAS (DSM Task Scheduler, root) and keeps the access-list
entry commented **"Home (NAS + Mac)"** on the current IP: when the IP changes it
adds the new one, waits until Atlas reports it active, then removes the old
one. Other entries are never touched, and the new IP must be confirmed by two
independent services first. Logic: `src/backend/tools/atlasAccess.mjs`.

It uses an Atlas **service account** with only *Project Network Access Manager*
on this project; its credentials are in `env.atlas` (gitignored, next to
`env.production`, so the backend server never sees them):

```
ATLAS_PROJECT_ID=…
ATLAS_CLIENT_ID=…
ATLAS_CLIENT_SECRET=…
```

### AI crawlers

Search engines and archives may crawl; AI training, AI search and AI assistants
may not. The decisions live in `config/ai-crawlers.json` and are enforced in
places that tests keep in step: `public/robots.txt`, Cloudflare
**AI Crawl Control → Security** (crawlers Cloudflare lists), and two Cloudflare
WAF custom rules whose expressions `node scripts/check-ai-crawlers.mjs --waf` prints:

1. **Block unverified bots** — zero trust, as on viaprima.ch: anything calling
   itself a bot that Cloudflare has not verified by origin (`cf.client.bot`) is
   blocked, so new crawlers and fake Googlebots need no list. Exceptions are the
   allowed crawlers Cloudflare does not verify (archives, Bravebot, link
   previews). Scoped to `abstractaltitudes.com`, never `media.`.
2. **Block AI crawlers not in AI Crawl Control** — the block list, for verified
   AI bots that rule 1 lets through.

Don't switch Cloudflare's category-wide *Training: Block* back on: it blocks
Googlebot too.

`.github/workflows/ai-crawlers.yml` runs weekly and opens an issue labelled
`ai-crawlers` when a bot visits that has no decision yet. It needs the repo secret
`CLOUDFLARE_RADAR_TOKEN` (Zone → Analytics → Read, User → User Details → Read).

Management helpers:

```bash
pnpm manage keep-books   # sync DB ↔ storage (removes bucket folders with no DB entry)
pnpm manage handle-media # ingest new imagery
pnpm manage:dry handle-media -n # ingest new imagery, but upload nothing to storage or MongoDB
```

## Per-photo pages (SEO)

Each photo is addressable at `/photo/<slug>/`. Opening the viewer pushes that
URL; Back closes it. Nothing unmounts — the URL and the React tree are
independent, which is what keeps `ViewerPanorama`'s WebGL context alive.

`pnpm frontend:build` runs `scripts/prerender-photos.mjs` after Vite. It fetches
`$VITE_API_URL/combined-data` and writes a static
`build/photo/<slug>/index.html` per photo, with title, description, Open Graph
tags and `ImageObject` JSON-LD baked in, plus `build/sitemap.xml`. nginx's
existing `try_files` serves them — no nginx or backend change involved.

It also writes `/places/` hub pages — an index, one per country, and one per
region — linked from the gallery footer so crawlers have a path down to the
photo pages. These are standalone static documents that deliberately do **not**
boot the SPA: React replaces `#root` on mount, which would discard any
server-rendered markup placed there. A place needs at least
`MIN_PHOTOS_PER_PAGE` (3) photos to get its own page, so thin doorway pages
never get generated; grids cap at `MAX_PHOTOS_PER_GRID` (48), with full
coverage guaranteed by the sitemap. Both knobs live in
`src/shared/placePages.mjs`.

The social share card (`og:image` — what Slack, WhatsApp, LinkedIn and X show
when the link is pasted; it never appears on the site itself) is regenerated on
every build into `build/og-image.jpg` from the **newest non-panorama** photo.
Panoramas are skipped because an equirectangular frame cropped to a 1.9:1 card
shows a distorted middle band. Per-photo pages use their own photo instead, so
this file only backs the site root and the `/places/` hubs.

`public/og-image.jpg` is the committed fallback, used when a build cannot reach
the API or sharp fails — the build warns and keeps it rather than shipping a
broken `og:image`. Refresh that fallback with
`node scripts/generate-og-image.mjs [filter]`.

**Dev note:** `/places/` pages are build artifacts. A Vite dev plugin
(`servePrerenderedPlaces` in `vite.config.mjs`) serves them from `build/` so the
footer link works in `pnpm dev` too — but it shows whatever the last
`pnpm frontend:build` produced, and 404s with instructions if you have not built
yet. To exercise the real thing end to end, use
`pnpm exec vite preview --port 3001` (port 3001 is in `CORS_ORIGINS`; the
default 4173 is not, so the API call would be blocked).

### Where the build gets its data

`data/photos.json` is a **committed snapshot** of the fields the prerender
needs. The build prefers the live API when it can reach it, and silently falls
back to the snapshot when it cannot — so builds work offline, during an
outage, and on a Synology whose router will not hairpin its own domain.

```bash
pnpm data:refresh   # re-fetch from $VITE_API_URL, then commit the result
```

Run that after adding photos, otherwise a build that cannot reach the API will
prerender the previous set. The prerender warns when the snapshot is over 30
days old, and `git diff` makes staleness visible.

This snapshot exists because the build once fetched live and hard-failed: an
API outage then blocked building the very fix for that outage, and even a local
`pnpm test` stack depended on the production host being up.

Other things to know:

- **New photos need `pnpm data:refresh` plus a frontend rebuild** to get their
  own page. Until then they still load and work, just with the generic
  site-wide metadata.
- **Deploy the backend before refreshing the snapshot.** Slugs and place fields
  come from the API; against an older backend the refresh refuses rather than
  writing slugless data.
- `REQUIRE_PRERENDER=0` is an emergency opt-out (`REQUIRE_PRERENDER=0 pnpm prod`)
  that ships without photo/places pages. Only reachable if the snapshot is
  missing too.

Metadata defaults live between the `<!-- seo:start -->` / `<!-- seo:end -->`
markers in `index.html` — that block is what gets replaced per photo, so keep
anything the photo pages also need (favicons, manifest, site-level JSON-LD)
outside it.

## Media Upload Folder Layout

Place drone media folders inside INPUT_DIRECTORY ($INPUT_DIRECTORY). collectMetadata auto-detects type by file count/pattern:

```bash
your-ingest-folder/                    # INPUT_DIRECTORY
├── hdr-folder/                        # 5 JPGs + 1 TIFF → type: "hdr"
│   ├── 5x JPG files                   # original drone still
│   └── 1x TIFF file                   # 16-bit TIFF derived from RAW
│
├── wa-folder/                         # **NEW** 10 JPGs (1 DJI + 9 PANO) → type: "wide_angle"
│   ├── DJI_20260215154930_0022_D.JPG  # Main image → modified/wa_*.webp
│   ├── PANO_0001.JPG → PANO_0009.JPG  # 9x reference → original/
│
├── pano-folder/                       # Panorama → type: "pano"
│   ├── PANO_0001.JPG → PANO_00nn.JPG  # individual aerial shots → original/
│   ├── PANO_0001 Panorama.jpg         # stitched 360° equirectangular (PTGui Pro) → thumbnail
│   ├── PANO_0001 Panorama.pts         # PTGui project file
│   └── project-title.zip              # Marzipano export (https://www.marzipano.net/tool/), ONE scene
```

**Marzipano: one panorama per export.** The Marzipano tool keeps every
panorama added in the same browser session, so exporting the second pano
without reloading the page gives a ZIP with *both* scenes. The uploader stops
on such a ZIP ("ZIP has 2 scenes …") and touches nothing. Reload the tool page
before each panorama. (On 2026-12-22, before that check existed, two panos went
live without tiles and had to be deleted and uploaded again.)

Before running pnpm manage handle-media, ensure your INPUT_DIRECTORY contains folders with one of these exact structures:

| Media Type | File Count | Structure                                  | Processing                        |
| ---------- | ---------- | ------------------------------------------ | --------------------------------- |
| hdr        | 6 files    | 5 JPG + 1 TIFF                             | JPG→original/, TIFF→wa\_\*.webp   |
| wide_angle | 10 JPGs    | 1 DJI*.JPG + 9 PANO*.JPG                   | 9 PANO→original/, DJI→wa\_\*.webp |
| pano       | 5+ files   | PANO JPGs + equirectangular + Marzipano ZIP (1 scene) | Pano viewer files    |

The uploader walks these folders, generates the sizes the gallery needs, uploads them to R2 and then writes the metadata to MongoDB (files first, so the gallery never lists an item whose thumbnail is not there yet — Bunny would cache that 404).

### Uploading, step by step

1. **Be on the home IP.** Atlas only accepts the home connection (see
   [Atlas access list](#atlas-access-list-dynamic-home-ip)). Away from home,
   turn on Tailscale on the Mac and pick **Exit Node → wrangel** (the NAS);
   `curl -s https://api.ipify.org` must then print the home IP. Otherwise the
   run fails with "Could not connect to any servers in your MongoDB Atlas
   cluster". Set the exit node back to **None** afterwards.
2. **Dry run, then the real run:**
   ```bash
   pnpm manage:dry handle-media
   pnpm manage handle-media
   ```
   Panos ask for a confirmation (`Y`) before they are processed.
3. **Move the processed folders out of `INPUT_DIRECTORY`.** Archiving is not
   automated yet, and the next run would process them again.
4. **Optional:** `pnpm manage keep-books` compares R2 with MongoDB and
   **deletes** R2 folders that have no MongoDB document. To take a photo down,
   delete its document, then run this.
5. **Photo pages:** refresh the snapshot from the live API, commit it on a
   branch and merge
   ```bash
   PRERENDER_API_URL=https://abstractaltitudes.com/api pnpm data:refresh
   ```
   (plain `pnpm data:refresh` uses `VITE_API_URL` from `.env`, which points at
   a local backend) (see [Where the build gets its data](#where-the-build-gets-its-data)).
   The next deploy (Tuesday 04:00, or `_D abstract`) publishes them.

If an image or tile does not show although it is on R2, Bunny has cached an
earlier 404: purge the pull zone in the Bunny dashboard.

## Contributing

1. Fork the repo
2. `git checkout -b feature/YourFeature`
3. Commit & push
4. Open a pull request

## License

MIT – see [LICENSE](LICENSE)

## Contact

GitHub: [@wrangel](https://github.com/wrangel)  
Email: [contact@abstractaltitudes.anonaddy.com](mailto:contact@abstractaltitudes.anonaddy.com)

## Acknowledgments

Thanks to [Perplexity.ai](https://www.perplexity.ai/), [kimi.com](https://kimi.com), [Microsoft Copilot](https://copilot.microsoft.com/), and [Marius Hosting](https://mariushosting.com/) for making this possible.
