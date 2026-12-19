# Collection logos

Each agent collection's own logo as OpenSea shows it, 96 by 96, named `<chain>-<contract>.webp`.
Fetched once on 2026-12-20 through the OpenSea API (contract → collection → `image_url`); the list of
collections came from Adapterscan. `src/lib/collection-logos.json` lists the ones present; a collection
not in it shows the explorer's picture on the Agent Cards page. New collections need another run.
