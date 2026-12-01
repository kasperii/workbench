# Workbench

Small tools and experiments by Kasper Karlgren, published at https://kasperii.github.io/workbench/.

## Layout

- `index.html` is the workbench page: a numbered list of the projects, newest first.
- Each project lives in its own folder and is published at `/workbench/<folder>/`.
  - If the folder has a `package.json`, CI runs `npm ci && npm run build` and publishes its `dist/`.
    Build with relative paths (Vite: `base: './'`) so it works under any folder and on any host.
  - Without one, the folder is published as it is.

## Adding a project

1. Create `<name>/`.
2. Copy an entry in `index.html` and bump its number.
3. Push to `main`. `.github/workflows/pages.yml` builds and deploys everything.

## Projects

| Folder | What it is | Run locally |
|---|---|---|
| `emojimap/` | The world as an emoji grid, from live OpenStreetMap data (Vite + TypeScript) | `cd emojimap && npm install && npm run dev` |

## Moving to another host

The output is static files. Run the same build and upload `_site/`, or just a project's `dist/`, anywhere,
e.g. to `kasperii.se/workbench/`.
