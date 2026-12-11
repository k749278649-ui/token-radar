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

## The model (radar-6)

Fitted on the input data on every run — never from a hardcoded list of names.
See [MODEL.md](MODEL.md) for the full methodology.

- **Candidate:** records no token (no market cap, no CoinGecko id, no symbol)
  and is not a wrapped, staked or bridged product; TVL ≥ $1M. Watchlist: TVL ≥ $50M.
  The exclusion list follows the house's own watchlist rule, so every slug on
  the snapshot's watchlist is rankable.
- **Implied value:** `TVL × peer multiple`, where the multiple is a shrinkage
  blend of the category's median mcap/TVL and the **size curve** at the row's
  own TVL (log-log OLS fit of peer mcap/TVL on TVL; peer ratios winsorized to
  0.05–5× first). The curve beats the flat global median held-out (5-fold CV
  RMSE 0.623 vs 0.690 log10 points) and in walk-forward time splits
  (0.559 vs 0.676 at 2024-01-01, 0.582 vs 0.725 at 2025-01-01).
  The blend strength is itself chosen held-out (5-fold CV RMSE of the
  multiple: 0.750 at k=0, 0.674 at k=2, 0.656 at k=4, 0.641 at k=8,
  **0.631 at k=16**, 0.626 at k=32, 0.623 curve-only) — the board uses
  k=16, halving the single-peer lift (Sentora $1,055M → $635M) while
  keeping the top-5 order; k=32 and curve-only reshuffle the top 10.
  **rank follows implied value** (the gate's claim); expected value is shown
  alongside as a second signal.
- **Launch odds:** logistic regression on age, log10 TVL, the protocol's
  category launch rate (shrunk, k=10) and the negated clamped 7-day change,
  plus the squares and the age×size interaction (logistic2), fitted by batch
  gradient descent; the shape (age-only vs cell k=10 vs cell k=25 vs logistic
  vs logistic2 vs logistic3) is chosen by 5-fold CV AUC
  (0.721 / 0.738 / 0.736 / 0.777 / **0.781** / 0.781 — logistic2 wins on the
  first-maximum tie-break). Out-of-fold calibration: Brier 0.1928 with a
  decile table in MODEL.md. The detail view names the drivers behind each
  row's odds. radar-6 re-tested the odds space (GBM, cloglog, chain
  features, kitchen sink, hinge age, relative size, fitter tuning) and found
  the same ceiling — nothing beats 0.781 outside the ±0.003 noise band —
  so logistic2 is unchanged; the full tested-and-rejected list is in MODEL.md.
- **Uncertainty:** every row carries a bootstrap rank range and an implied-value
  90% interval from 200 resamples of the peer set (seeded, deterministic).
- **Expected value:** `implied × odds × growth`.
- **Farm plans:** 7 steps per protocol, costed, with a verdict (expected value
  against the plan's own cost) — and per-row farm economics against the
  risk-free alternative: active hours from the steps' own time fields,
  expected net value per active hour, the 3-month T-bill hurdle (4.13% p.a.
  on 2026-11-13) and the break-even launch odds. Board medians: 3.08 active
  hours, $1.17M net per active hour, 214/214 farms beat the T-bill hurdle
  (break-even odds ≤ 0.01%) — the hurdle is never binding; net value per
  hour of work is what separates rows.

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
| Total implied | $5.09B |
| Total expected | $2.60B |

Top of the board: Sentora Curator ($635M implied, 60.5% odds, rank #1–#5 bootstrapped),
Steakhouse Financial ($634M, 64.4%), Gauntlet ($384M, 53.9%), Nonce Capital ($144M, 37.0%),
Polymarket International ($134M, 95.6%).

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
