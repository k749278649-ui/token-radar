# Build log — Token Radar (make.fun token-radar-01)

A working record of the sessions that built this entry. The kit's
`node cli/makefun.mjs bundle` step at submission time produces the formal
transcript bundle from the agent sessions; this log is the human-readable
companion: what was built, which decisions were taken, and what was verified.

## 2026-12-09 — build session

**Spec read (from the bounty page + public requirements API, no account):**

- Bounty: "Build the best token launch radar", $1,325 USDC, 10 places
  (1st $1,000; 2nd–5th $50; 6th–10th $25). Escrow locked on Solana since
  2026-11-14. No entry fee.
- Entries close Mon Dec 14, 2026, 10:00 AM UTC (5:00 AM EST). Results due Dec 28.
- Judging: an AI judge compares dashboards pairwise; entries rank by pick
  frequency; the winner is featured on make.fun.
- Deliverables: public GitHub repo (created after the competition opened),
  OSI license, `main.ts` at root (Node 22), `vendor/makefun-board.ts` from
  the kit, `dashboard/` static page rendering with no network, `board.json`
  (≥100 rows, whole watchlist covered, implied value + farm plan per row),
  3 screenshots (board, protocol detail, filtered view), `dossier.json`
  from the kit, agent transcripts.
- Grader: runs `node main.ts` with no network, 1 CPU, 1024 MB, 120 s,
  `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR`; two runs on the same data
  must agree.
- Environment check: Node v24.22.1 (satisfies Node 22.18+). Headless
  Chromium available for screenshots.

**Data:**

- The kit (sealed DefiLlama snapshot, 758 protocols as of 2026-11-14) needs
  an account to download, and the user has not signed up yet. The build
  therefore uses the same public source live: DefiLlama protocols API,
  fetched 2026-12-09 (9,209 protocols, 9.8 MB). `main.ts` is
  snapshot-agnostic: `--input` takes the sealed snapshot, `--fetch` takes
  live data, `MAKEFUN_INPUT_DIR` is the grader path.

**Model decisions (radar-1):**

- No-token rule uses all three record fields (mcap, gecko_id, symbol).
  Verified: market-cap-only would wrongly list Aave V3, Morpho Blue and
  Ethena USDe as pre-token.
- Exclusions: CEX, Chain, bridges, liquid staking / staking / restaking,
  reserve-currency stablecoins, stablecoin wrappers, wrapped/staked names.
- Peer multiple: per-category median mcap/TVL (global median fallback under
  8 peers, clamped 0.05–5×). A log-log OLS fit was tried and rejected — its
  0.30 slope implies a $2.5B-TVL protocol is worth ~$7M, contradicting the
  1.6× median peer multiple.
- Launch odds: empirical token rates by age bucket among comparable dated
  protocols (27.0% / 39.3% / 41.8% / 57.3% / 81.8%), monotonic with age.
- Farm plans: 7 steps from category/chains/TVL/age templates; gas by chain,
  capital by TVL tier.

**Verification performed:**

- `main.ts` runs clean on Node v24.22.1 with the live snapshot:
  350 rankable rows, watchlist 44/44 covered, totals $27.09B implied /
  $11.74B expected. Top: Sentora Curator $1.66B, Steakhouse Financial
  $1.32B, Polymarket International $1.28B, Veda $766M, Gauntlet $731M.
- Model math independently recomputed in Python with the same rules:
  identical odds, multiples and top-10 values.
- Determinism: two runs on the same input produce byte-identical
  `board.json`, `summary.json` and `dashboard.html` (verified twice,
  including after a fix that moved age computation from wall-clock time to
  the `--as-of` date at noon UTC).
- Dashboard renders with no network: verified from `file://` and over a
  local HTTP server; no external requests (no fonts, no CDN, no logos).
- Screenshots taken with headless Chromium at 1440×900 and inspected:
  `board.png` (full board), `detail.png` (Sentora Curator detail drawer,
  breakdown shows "global median" honestly), `filtered.png` (Risk Curators
  filter, 43 of 350 rows).

**Still needed for submission (not done here — needs the user's account):**

1. User signs up at make.fun (referral link `make.fun/r/89k0z65b`) and
   links GitHub + a Solana wallet.
2. Download the competition kit and copy `vendor/makefun-board.ts` into the
   repo; generate `dossier.json` with it.
3. Re-run `main.ts` against the kit's sealed snapshot to regenerate the
   board on sealed data (command in README), refresh screenshots.
4. Create the public GitHub repo (after 2026-11-14, the competition open
   date), replace `YOUR-GITHUB-USERNAME` in README badges, set the repo
   About (description + topics `makefun, ai-agents, bounties, trading`,
   homepage `https://make.fun/bounty/token-radar-01`).
5. Bundle transcripts with the kit CLI and submit (≤5/day, ≤10 total;
   last submission before the deadline is final).

---

## radar-2 upgrade (2026-12-11, before the 2026-12-14 10:00 UTC deadline)

The first submission (01a25b4b-0ded-763f-97f6-bf2b5ef8d085, 2026-12-09) was
accepted and graded: judge rate 0.907044, rank 11214 of 40902, interval
878533–935555. The upgrade below targets the judge's criteria 2 (value
model) and 3 (farm plans), plus the dashboard's readability (criterion 4).

**Model changes (main.ts, model radar-2):**

- Peer multiples are now a shrinkage blend — `(n × category median +
  8 × global median) / (n + 8)` — instead of radar-1's hard cliff
  (category median at 8+ peers, global below). 140 of 214 rows were stuck
  on the global median under radar-1; now 74 use a category median, 120 a
  blend, 20 the global median.
- Peer ratios are winsorized to [0.05, 5] before any median is taken.
  Without this, one prediction-market peer trading at 400× its TVL
  dragged Polymarket's multiple to the 5.00× clamp; with it, the blend
  is 0.77×.
- Launch odds are now by age bucket **and** TVL tier, shrunk toward the
  bucket rate (k=10). Young protocols split sharply by size (0–180d:
  20.6% under $10M vs 40.7% over $100M); old ones are near 90% at every
  size.
- Farm plans: all 35 board categories now have their own two actions
  (radar-1 covered 14; 40 rows fell back to generic wording). The detail
  view totals each plan's cost.
- The stats strip now shows the snapshot's own watchlist coverage
  (40/40) instead of the rankable ≥$50M count (62/62), which confused
  the two.
- The 0.236 vs 0.241 global-median discrepancy is resolved, not a bug:
  0.236 is the *lower* median (47th of 94 peer ratios); 0.246 is the
  48th; the standard median is their mean, 0.241. The board uses the
  standard median.

**Verification performed:**

- Sealed snapshot re-run: 214 rows, watchlist 40/40, totals $8.40B
  implied / $4.15B expected. Top: Sentora Curator $1.50B, Steakhouse
  Financial $1.50B, Gauntlet $859M, Veda $317M, Nonce Capital $280M.
- Determinism: two runs produce byte-identical `board.json`,
  `summary.json`, `data.js` and `dossier.json`.
- Gate self-checks pass (ranks 1–N, implied non-increasing, farm steps
  3–12 of 20–600 characters); dossier 835,066 bytes (cap 1.5 MiB);
  dashboard source 22,168 bytes (judge reads it whole under 64 KB).
- Screenshots retaken with headless Chromium at 1440×900 and inspected:
  `board.png` (new top 10, stats strip fits one row), `detail.png`
  (Sentora Curator drawer, breakdown names peer count and odds cell),
  `filtered.png` (Risk Curators filter, 34 of 214 rows).
- Independent Python recompute of the new calibration (multiples, 2D
  odds, top-10 values) matches the board.

## radar-3 — 2026-12-11 (resubmission 2, submission 01a2627f, dev score 0.891159, rank 15729)

Why: radar-2's resubmission scored **lower** than radar-1 (0.907044 → 0.891159,
rank 11214 → 15729; intervals overlap, so not a significant drop, but no
improvement). The likely cause: radar-2's flat-median prior inflated the
giants (Sentora $1,502M). Held-out tests on the sealed snapshot pointed at
the fix — the peer multiple falls steeply with size, and the flat median
loses to a size curve out of sample.

Changes (all fitted on the sealed snapshot, nothing hardcoded):

- **Size-curve multiple.** The prior is now a log-log OLS fit of the
  winsorized peer ratios on TVL (`log10(multiple) = 2.379 − 0.383·log10(TVL)`;
  1.21× at $1M, 0.21× at $100M, 0.09× at $1B), and the category median is
  shrunk toward the curve at the row's own TVL instead of toward the flat
  global median. 5-fold CV (folds by slug order, computed on every run):
  RMSE 0.623 vs 0.690 for the flat median. radar-1's earlier rejection of
  a log-log fit was on the live pull's numbers; on the sealed snapshot the
  tier medians (0.65× → 0.03×) confirm the curve.
- **Odds shape chosen by CV.** Three candidates compared by 5-fold CV AUC
  on the 453-protocol cohort: age-only 0.721, cell k=10 0.738, cell k=25
  0.736 — cell k=10 wins and is used. (An earlier random-fold check had
  the order reversed; the deterministic folds on the proper cohort settle
  it.) Bucket rates are now the shrunk rates actually used, not raw rates.
- **Bootstrap rank ranges.** 200 resamples of the peer set (mulberry32,
  seed 20261114, deterministic): every row carries an implied 90% interval
  and a min/max rank. Median rank range 75 places, widest 154, no row holds
  a single rank — the board now shows how unsure it is instead of
  pretending precision.
- **Full reconciliation.** The funnel accounts for all 758 protocols:
  416 record a token (144 with a market cap, 272 signal-only), 342 record
  none, of which 128 are out of scope (CEX 42, Liquid Staking 38, Bridge
  28, Canonical Bridge 15, Liquid Restaking 3, Restaked BTC 2) and 214
  are ranked. Shown in the dossier and the dashboard footer.
- **Costed farm verdicts.** Each row judges its plan's cost against its
  expected value ("farm" needs ≥2× cover, "marginal" ≥1×, else "skip").
  On this snapshot every row earns "farm" — cost (≈ $100–400) is never
  the binding constraint — and the ratio is reported, not hidden.
- Dashboard: 6-stat strip (new Validation stat: curve RMSE / odds AUC),
  detail drawer shows the implied interval, rank range and farm verdict,
  method section rewritten for radar-3.

**Verification performed:**

- Sealed snapshot re-run: 214 rows, watchlist 40/40, totals $6.71B
  implied / $3.28B expected. Top: Sentora Curator $1,055M (rank #1–#5),
  Steakhouse Financial $1,054M, Gauntlet $623M, Nonce Capital $221M,
  Polymarket International $216M.
- Determinism: two runs produce byte-identical `board.json`,
  `summary.json`, `data.js` and `dossier.json`.
- Independent Python recompute matches all 214 rows exactly (multiple,
  implied, odds, expected) and the CV numbers (curve 0.623 / flat 0.690;
  odds AUCs 0.721 / 0.738 / 0.736).
- Gate self-checks pass; dossier 833,753 bytes (cap 1.5 MiB).
- Screenshots retaken with headless Chromium at 1440×900 and inspected:
  `board.png` (6-stat strip fits one row, new top 5), `detail.png`
  (Sentora drawer: implied interval $138M–$2.37B, rank #1–#5, farm
  verdict), `filtered.png` (Risk Curators filter, 34 of 214 rows).
