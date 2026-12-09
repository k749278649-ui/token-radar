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
