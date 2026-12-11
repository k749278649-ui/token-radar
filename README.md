# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/k749278649-ui/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/k749278649-ui/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar that ranks pre-token DeFi protocols by implied launch value, with a dashboard showing the board, a detail view for every protocol, and the steps to farm each one.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

Node 22.18 or later, standard library only. No install step. The grader runs
`node main.ts` with `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` and no network.
To build from live DefiLlama data instead of the sealed snapshot (local
development only):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --fetch --as-of 2026-12-09
```

Then open `dashboard/index.html` in a browser — it renders with no network
(it reads `data.js` beside it, written by the same run).

## What it is

`main.ts` reads a DefiLlama protocols snapshot (the kit's sealed
`input/snapshot.json`, or a live pull of the same public endpoint), scores every
pre-token protocol, and writes:

- `out/board.json` — the ranked board (214 rows on the sealed snapshot),
  the whole 40-protocol snapshot watchlist covered, each row with an implied
  value and a 7-step farm plan
- `out/summary.json` — funnel counts, calibration and the top 10
- `out/data.js` — the board as one script the dashboard loads (no fetch)
- `out/dashboard/` — the static dashboard (`index.html`, `app.css`, `app.js`)
- `out/screenshots/` — board, protocol detail view, filtered view
- `out/dossier.json` — the judge's dossier, written with the kit's
  `vendor/makefun-board.ts` (`buildDossier`)

`data.js` and `dossier.json` are also refreshed in the repository root, so the
repo dashboard renders from `file://`. Before writing anything, `main.ts`
self-checks the board the way the gate does (ranks 1–N, implied value
non-increasing with rank, whole watchlist covered, farm steps 3–12 of 20–600
characters) and fails loudly instead of handing in an invalid entry.

## The model (radar-2)

Fitted on the input data on every run — never from a hardcoded list of names.
See [MODEL.md](MODEL.md) for the full methodology.

- **Candidate:** records no token (no market cap, no CoinGecko id, no symbol)
  and is not a wrapped, staked or bridged product; TVL ≥ $1M. Watchlist: TVL ≥ $50M.
  The exclusion list follows the house's own watchlist rule, so every slug on
  the snapshot's watchlist is rankable.
- **Implied value:** `TVL × peer multiple`, where the multiple is a shrinkage
  blend of the category's median mcap/TVL and the global median (peer ratios
  winsorized to 0.05–5× first, so one absurd peer cannot drag a category to
  the clamp); **rank follows implied value** (the gate's claim); expected value
  is shown alongside as a second signal.
- **Launch odds:** empirical token rate by age bucket **and** TVL tier among
  comparable dated protocols (TVL ≥ $1M), shrunk toward the bucket rate; the
  detail view names the cell behind each row's odds.
- **Expected value:** `implied × odds × growth`.

## Results on the sealed snapshot (2026-11-14, 758 protocols)

| | |
|---|---|
| Protocols in snapshot | 758 |
| Record no token | 342 |
| After exclusions | 214 |
| Rankable (TVL ≥ $1M) | 214 |
| Watchlist (snapshot's 40) | 40 / 40 covered |
| Rankable with TVL ≥ $50M | 62 |
| Total implied | $8.40B |
| Total expected | $4.15B |

Top of the board: Sentora Curator ($1.50B implied), Steakhouse Financial
($1.50B), Gauntlet ($859M), Veda ($317M), Nonce Capital ($280M).

## Files

- `main.ts` — the entrypoint the grader runs (Node 22, stdlib only)
- `vendor/makefun-board.ts` — the kit's dossier library, copied byte-for-byte
- `dashboard/` — the static dashboard (`index.html`, `app.css`, `app.js`; no network)
- `data.js` — the board as a script the dashboard loads
- `dossier.json` — the judge's dossier, as `buildDossier` writes it
- `screenshots/` — board, protocol detail view, filtered view
- `out/` — generated `board.json`, `summary.json`, `data.js`, `dashboard/`,
  `screenshots/`, `dossier.json`
- `transcripts/BUILD-LOG.md` — the build log for this entry

## Caveats

The board says a protocol records no token, never that it has none: a protocol
on the list may still have a token its DefiLlama record does not carry. Implied
value is this entry's own claim about a launch that may never happen, not a
price. Nothing here is investment advice.

## License

MIT — see `LICENSE`.
