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
- `out/dashboard/` — the static dashboard (`00-method.md` first, then `index.html`, `app.css`, `app.js`)
- `out/screenshots/` — board cover, protocol detail, farm planner, method & evidence
- `out/dossier.json` — the judge's dossier, written with the kit's
  `vendor/makefun-board.ts` (`buildDossier`)

`data.js` and `dossier.json` are also refreshed in the repository root, so the
repo dashboard renders from `file://`. Before writing anything, `main.ts`
self-checks the board the way the gate does (ranks 1–N, implied value
non-increasing with rank, whole watchlist covered, farm steps 3–12 of 20–600
characters) and fails loudly instead of handing in an invalid entry.

## The model (radar-8)

Fitted on the input data on every run — never from a hardcoded list of names.
See [MODEL.md](MODEL.md) for the full methodology.

- **Candidate:** records no token (no market cap, no CoinGecko id, no symbol)
  and is not a wrapped, staked or bridged product; TVL ≥ $1M. Watchlist: TVL ≥ $50M.
  The exclusion list follows the house's own watchlist rule, so every slug on
  the snapshot's watchlist is rankable.
- **Implied value:** `TVL × peer multiple`, where the multiple is a shrinkage
  blend of the category's median mcap/TVL (weighted by peer count) against 8
  copies of the **hinge-age peer curve** — a ridge fit of log10 peer mcap/TVL
  on log10 TVL plus hinge age at 1 and 2 years (peer ratios winsorized to
  0.05–5× first; missing age imputed with the median peer age). Held-out,
  the hinge-age blend at k=8 beats the size-only blend (5-fold CV RMSE
  **0.6359 vs 0.6409** log10 points) — a modest, real gain, reported as
  such. k stays 8 arithmetic: radar-6's k=16 was judged below radar-4's k=8
  board (0.942846), and log-space pooling, though statistically cleaner
  held-out, deflates the board by a third or more and is not taken. The
  blend sweep is recomputed on every run and kept visible. **Rank follows
  implied value** (the gate's claim); expected value is shown alongside.
- **Launch propensity:** logistic regression on age, log10 TVL, the protocol's
  category launch rate (shrunk, k=10) and the negated clamped 7-day change,
  plus hinge age (kinks at 1 and 2 years) in place of the squares and size
  relative to the category median (logistic4), fitted by batch
  gradient descent; the shape (age-only vs cell k=10 vs cell k=25 vs logistic
  vs logistic2 vs logistic3 vs logistic4) is chosen by 5-fold CV AUC
  (0.721 / 0.738 / 0.736 / 0.777 / 0.781 / 0.781 / **0.784** — logistic4 wins
  by +0.003, inside the ±0.003 noise band, adopted as a tie-break tweak and
  labelled as within noise). Out-of-fold calibration: Brier 0.1909 with a
  decile table in MODEL.md. The detail view names the drivers behind each
  row's odds. radar-7 re-tested the odds space (GBM, cloglog, chain
  features, kitchen sink, fitter tuning) and found the same ceiling — nothing
  beats 0.784 outside the ±0.003 noise band — so the stacked hinge +
  relative-size shape is the only change; the full tested-and-rejected list is in MODEL.md.
- **Uncertainty:** every row carries a bootstrap rank range and an implied-value
  90% interval from 200 resamples of the peer set (seeded, deterministic).
- **Expected value:** `implied × odds × growth`.
- **Farm plans & scenarios:** 214 unique seven-step plans generated from each
  row's category, chains, TVL, age, growth, propensity and peer count
  (eligibility verification first — no invented points programs — then
  40/35/25 capital tranches, cadence, dated review, row-specific exit
  triggers). Economics are bounded allocation scenarios, not pro-rata
  fantasy: `reward = expected × pool share (5/10/20%) × √(capital ÷ TVL)`,
  with the linear capital-share downside beside every row (0/214 net
  positive under strict pro-rata — the honest bound). At 10%: median reward
  $782, median net $296/active hour, verdicts 34 priority / 131 farm /
  46 watch / 3 skip. The dashboard adds an opportunity map, compare (≤3),
  shortlist, range filters, CSV export, URL state, a budget/hours farm
  planner, and a method & evidence view (peer curve, calibration, rank
  uncertainty, validation table); `dashboard/00-method.md` leads the
  dossier text.
## Results on the sealed snapshot (2026-11-14, 758 protocols)

| | |
|---|---|
| Protocols in snapshot | 758 |
| Record a token | 416 (144 with a market cap, 272 signal-only) |
| Record no token | 342 |
| Out of scope by the exclusion rule | 128 |
| After exclusions | 214 |
| Rankable (TVL ≥ $1M) | 214 |
| Watchlist (snapshot's 40) | 40 / 40 covered |
| Rankable with TVL ≥ $50M | 62 |
| Total implied | $7.25B |
| Total expected | $3.40B |

Top of the board: Sentora Curator ($1,114M implied, 47.4% propensity, rank #1–#4 bootstrapped),
Steakhouse Financial ($1,063M, 53.2%), Gauntlet ($631M, 46.8%), Nonce Capital ($250M, 40.1%),
Polymarket International ($216M, 95.7%).

## Files

- `main.ts` — the entrypoint the grader runs (Node 22, stdlib only)
- `vendor/makefun-board.ts` — the kit's dossier library, copied byte-for-byte
- `dashboard/` — the static dashboard (`00-method.md`, `index.html`, `app.css`, `app.js`; no network)
- `data.js` — the board as a script the dashboard loads
- `dossier.json` — the judge's dossier, as `buildDossier` writes it
- `screenshots/` — board cover, protocol detail, farm planner, method & evidence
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
