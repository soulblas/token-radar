# Token Radar

A token launch radar for make.fun's **Build the best token launch radar** bounty:
every pre-token protocol that DefiLlama records, ranked by an implied value, each row
with a concrete farm plan.

[![make.fun bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/soulblas/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/soulblas/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

- 178 pre-token protocols ranked, the snapshot's full 40-protocol watchlist covered, and
  138 more found below the floor
- 24 live-token protocols set aside with their market caps, 92 screened out with the
  clause that screened each one
- a static dashboard: ranked board, sortable and filterable, a detail view with the
  model's own arithmetic and an eight-step farm plan for every protocol
- no network requests, no framework, standard library only

## How implied value is computed

Each row is scored by one function of the snapshot's own figures, and no protocol name
is ever special-cased:

```
implied = round( tvl_usd × sector_multiple
               × (1 + clamp(change_7d, -60, 120)/100 × 0.4)
               × (0.55 + min(age_days, 1460)/1460 × 0.45)
               × (1 + min(chains − 1, 4) × 0.03) )
```

TVL is the base; the sector multiple is what a market has paid at launch per dollar of
TVL in that sector; seven-day growth is the snapshot's only forward-looking figure; age
is how long the protocol has run with no token; breadth is how many chains it is
deployed on. The constants live in `lib/model.ts`, this entry's `radar-2` model.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

The program reads the sealed snapshot, writes `out/board.json`, `out/data.js`,
`out/dashboard/`, `out/screenshots/` and `out/dossier.json`, and refuses to write a
board the gate would refuse.

## Layout

- `main.ts` — the entrypoint (Node 22, standard library only)
- `lib/model.ts` — the value model, the screening rule and the farm plans
- `vendor/makefun-board.ts` — the dossier library, byte for byte the scorer's copy
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js`
- `screenshots/` — the board, a detail view and a filtered view, rendered from the page
