# Editorial collection covers (optional, pending founder supply)

Future cover pictures for the twenty editorial collections ADCOL-01..ADCOL-20 (`src/editorial/collections.ts`) go here.

- File name: `<adcol-id>.<ext>`, for example `ADCOL-07.jpg` (jpg, jpeg, png or webp).
- Nothing requires them. Until a file is named in `EDITORIAL_COVER_FILES` (in `src/editorial/collections.ts`) the collection tile shows a labelled "Cover pending" placeholder; if a named file is missing or fails to load, the tile falls back to that placeholder too.
- When a file arrives, set its filename in `EDITORIAL_COVER_FILES`; no other code changes.
- Status of every cover today: `pending founder supply`. No photograph is generated, downloaded or bundled by the prototype.
