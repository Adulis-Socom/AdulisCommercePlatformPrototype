# Marketplace photographs (private, local only)

Runtime derivatives of the founder's photographs, written by `node tools/media/import-assets.mjs` from
`docs/references/marketplace/incoming-assets/` (ASSET-IMPORT-01/02).

- Layout: `<group>/<assetId>-<revision>-<full|thumb>.webp`, groups `sellers`, `products`, `scenes`, `buyers`, `couriers`, `collections`.
  `full` has a long edge of at most 1600 px, `thumb` at most 480 px; never upscaled; aspect ratio kept; transparency kept only where it is visible.
- Every image here is gitignored (`.gitignore`): the photographs stay local until the founder authorises redistribution and Git publication.
  Never `git add -f` them.
- `src/marketplace/asset-manifest.json` (committed, metadata only) lists every slot with its path, dimensions, SHA-256, revision and availability.
- On a clean checkout this folder holds only this README. The app then shows its labelled placeholders ("Photo pending", "Cover pending")
  wherever a picture fails to load. Re-run the import (Python with Pillow) to recreate the files.
