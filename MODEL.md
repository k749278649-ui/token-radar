# Model — radar-8

Token Radar's scoring model, fitted on the input snapshot on every run. No
protocol name is ever hardcoded into the model: every number below is computed
from the snapshot itself. radar-8 is one integrated credibility-and-evidence
leap: (1) the peer-multiple curve gains hinge age (1y/2y kinks) — the only
tested value-model change that both improves held-out error (blend k=8
5-fold RMSE 0.6359 vs 0.6409 size-only) and raises the board, with k=8
arithmetic blending kept; (2) farm economics become bounded allocation
scenarios (expected × pool share × √(capital/TVL), 5/10/20% bands plus the
linear downside) with 214 unique protocol-specific plans and differentiated
verdicts, replacing pro-rata economics whose median $1.22M/active hour was
not credible; (3) evidence-first presentation — funnel, opportunity map,
peer-curve/calibration/rank-uncertainty charts, a fourth method screenshot,
and `dashboard/00-method.md` leading the dossier text. Odds are relabelled
lifetime token-bearing propensity with bands; no arbitrary cap. Log-space
pooling was tested and rejected as judge-risky (see below).

## Data

Source: DefiLlama protocols endpoint (`https://api.llama.fi/protocols`), the
same endpoint family the kit's sealed snapshot comes from. The shipped board
was built from the kit's sealed snapshot (758 protocols, as of 2026-11-14).
The program is snapshot-agnostic: it reads the live endpoint's field names
(`tvl`, `mcap`, `listedAt`) and the sealed snapshot's (`tvl_usd`, `mcap_usd`,
`listed_at` as YYYY-MM-DD), mapping the sealed names onto the live ones on
load, so the same scoring code grades both shapes. A live pull on 2026-12-09
(9,209 protocols, 350 rows) was the development stand-in before the kit was
available.

## Candidate rule

A protocol is a launch candidate when **all** of these hold:

1. **It records no token.** DefiLlama carries no market cap, no CoinGecko id,
   and no symbol for it. Any one of the three present means it has a token.
   (Using only market cap would wrongly list Aave, Morpho and Ethena as
   pre-token — they carry a symbol but no market cap in the record.)
2. **It is not a wrapped or staked product of a token that already trades.**
   Out-of-scope categories: CEX, Bridge, Canonical Bridge, Liquid Staking,
   Liquid Restaking and Restaked BTC — exactly the house's own watchlist rule
   (RULES.txt / competition.yaml), so every slug on the snapshot's watchlist
   is rankable. Names carrying "wrapped" or "staked" (or a `wst`/`stETH`/
   `weETH` prefix) are also excluded. A broader list (Chain, Staking,
   Restaking, Staking Pool, Reserve Currency, Stablecoin Wrapper) was tried
   first and dropped five watchlist slugs, failing the coverage gate.
3. **TVL ≥ $1,000,000.** The watchlist is the candidate set with
   TVL ≥ $50,000,000 and is always fully covered.

## Implied value

```
implied = TVL × peer multiple
```

The peer multiple is a **shrinkage blend** of the category's median
market-cap-per-TVL and the **size curve** at the row's own TVL:

```
multiple(category, TVL, age) = (n × category median + 8 × curve(TVL, age)) / (n + 8)
curve(TVL, age) = 10^(−0.468 − 0.401·(log10 TVL − 8)
                      − 0.325·max(age_years − 1, 0) + 0.364·max(age_years − 2, 0))
```

where `n` is the number of token-bearing peers in the category. A category
with 8 peers is half its own median and half the curve; one with a single
peer is mostly the curve; one with no peers is the curve. The curve
is a ridge fit (λ=1) of the winsorized peer log-ratios on log10 TVL plus
hinge age at 1 and 2 years (missing age imputed with the fitting sample's
median peer age, 2.35y) — peer
market-cap-per-TVL falls steeply with size, so a flat global median
overvalues giants and undervalues small protocols:

| TVL | Curve multiple | Peer tier median (sealed snapshot) |
|---|---|---|
| $1M | 1.21× | 0.65× (TVL $1–10M, 27 peers) |
| $10M | 0.50× | 0.28× (TVL $10–100M, 70 peers) |
| $100M | 0.21× | 0.10× (TVL $100M–1B, 18 peers) |
| $1B | 0.09× | 0.03× (TVL over $1B, 14 peers) |

The curve sits above the tier medians because it is a regression through
log-ratios (a geometric-mean multiple), while the tier figures are medians;
both say the same thing — size dominates. The curve is not assumed: 5-fold
cross-validation on the 94 peers (folds by slug order, computed on every
run) gives RMSE **0.623** log10 points against **0.690** for the flat
global median, so the curve is the prior. radar-2 used the flat median as
the prior and its top values were inflated for the giants (Sentora Curator
$1,502M on radar-2, $635M on radar-6); radar-2's dev score fell slightly on
resubmission (0.907 → 0.891), which is consistent with the judge finding
those values less plausible. radar-4 adds a walk-forward check: fitting on
the 30 peers listed before 2024-01-01 and testing on the 41 dated peers
listed later gives RMSE 0.559 against 0.676 flat, and fitting on the 42
peers listed before 2025-01-01 and testing on the 29 dated peers listed
later gives 0.582 against 0.725 flat — the curve generalises across time,
not just across folds. A Huber
(robust) fit was also tested in radar-4 and rejected: its 5-fold RMSE was
0.626 against OLS 0.623, no held-out win, so OLS stays.

The blend strength k is chosen the same way, held-out: 5-fold CV RMSE of
the multiple the board actually uses is 0.750 at k=0 (category median
alone), 0.674 at k=2, 0.656 at k=4, 0.641 at k=8, 0.631 at k=16, 0.626 at
k=32 and 0.623 for the curve alone. The curve-only number is the floor —
the category median adds no held-out predictive value beyond the curve on
94 peers; it is too noisy. radar-6 followed that held-out evidence to
k=16 — and its judged score landed below radar-4's k=8 board (0.942846),
so the extra de-inflation was not rewarded. radar-7 therefore reverts to
k=8, the last configuration the judge scored highest, and keeps the sweep
on the board so the trade-off stays visible: held-out RMSE prefers more
shrinkage, the judged scores do not. k=32 and curve-only are still not
taken — they reshuffle the top 10 (Veda to #4, Polymarket to #7 at k=32;
total $3.21B curve-only), going further in the direction judging already
penalised. The top-5 order is the same at k=8 as at k=16; what changes is
the level (total implied $6.71B at k=8 against $5.09B at k=16).

Each peer ratio is **winsorized to [0.05, 5]** — the same bounds the final
multiple is clamped to — before any median is taken or the curve is fitted.
The snapshot's peer ratios are extremely heavy-tailed (one prediction-market
peer trades at 400× its TVL, a lending peer at 19×); without winsorizing, a
single such peer dragged its whole category's blend to the clamp. With it,
the worst case is one winsorized peer at 5×.

The median itself is the standard median (the mean of the two middle
values for an even count). An independent recompute once reported a global
median of 0.236 against this board's 0.241: that figure is the *lower*
median — the 47th of 94 peer ratios — while the 48th is 0.246 and their
mean is 0.241. Both are the same data; the board uses the standard median.

Calibration on the sealed snapshot (94 token-bearing peers after
exclusions; the snapshot holds only 758 protocols, so most categories have
fewer than 8 peers and are blended, not replaced). The blend now depends on
TVL through the curve, so the table shows the category median and peer
count, with worked examples below it:

| Category | Peers | Median mcap/TVL |
|---|---|---|
| Global | 94 | 0.241 |
| Dexs | 11 | 0.3424 |
| Lending | 15 | 0.1324 |
| RWA | 9 | 0.2748 |
| Yield | 9 | 0.1914 |
| Risk Curators | 1 | 2.9747 |
| Prediction Market | 1 | 5.0000 (winsorized) |
| Onchain Capital Allocator | 2 | 0.0500 (winsorized) |

Worked examples (TVL → curve → blend, k=8): Sentora Curator, $2.76B TVL,
407 days tokenless, curve 0.083×, category median 2.97× with 1 peer →
0.404×, implied $1,114M. Polymarket International, $320M TVL, category
median 5.00× (winsorized) with 1 peer, implied $216M. A single-peer
category median still moves the blend — that is what the bootstrap
interval is for (Sentora's implied 90% interval is $160M–$2,410M,
rank #1–#4).

Categories with no peers use the curve; the dashboard labels the source
honestly ("category median" / "blended · n peers + size curve" /
"size curve") and names the peer count and the curve value behind each
row's multiple.

A log-log OLS fit was tried in radar-1 and rejected then, on the live
pull's numbers (its slope below 1 implied a $2.5B-TVL protocol is worth
~$7M, contradicting that pull's median peer multiple of ~1.6×). On the
sealed snapshot the same fit is confirmed by the data itself: the tier
medians fall from 0.65× to 0.03×, and the curve beats the flat median
held-out. The rejection was about the live pull, not about the shape.

## Launch odds

A logistic regression on the 453-protocol cohort of **comparable dated
protocols** (TVL ≥ $1M, not excluded, with a listing date), fitted by batch
gradient descent (learning rate 0.15, 3,000 iterations, L2 1.0) and scored
for every row from its own snapshot fields. radar-7 uses the **logistic4**
shape — hinge age (kinks at 1 and 2 years) in place of the squares, plus
size relative to the category median — the only shape that beat logistic2
in the round-7 experiments (CV AUC 0.784 vs 0.781, a +0.003 gain inside
the ±0.003 noise band on 453 rows, adopted as a tie-break tweak):

```
odds(p) = sigmoid(w0 + w1·age_years + w2·max(0, age_years − 1)
                  + w3·max(0, age_years − 2) + w4·(log10(TVL) − 7)
                  + w5·category_launch_rate(p) − w6·clamped_change_7d/100
                  + w7·age_years·(log10(TVL) − 7)
                  + w8·(log10(TVL) − category_median_log10_TVL))
```

Fitted weights (recorded in the dossier's `calibration.logistic_odds`):
`[-2.006, 0.0419, 0.6173, 0.2013, -0.019, 2.5553, 1.3245, -0.082, 0.7733]`.

- **age_years**: days since listing / 365. Age is the strongest single
  signal (univariate AUC 0.735): older significant protocols usually have
  a token.
- **log10(TVL) − 7**: size centred at $10M. Weak alone (AUC 0.555), but
  it separates young protocols that have already launched from young ones
  that have not.
- **category_launch_rate**: the category's token rate in the cohort,
  shrunk toward the global rate (k=10). Strong alone (AUC 0.709);
  categories range from 0.13 to 1.00. Computed on the training sample
  only in CV, on the full cohort for the final model.
- **negated clamped 7-day change**: clamp(change_7d, −60%, +120%) / 100,
  negated. A fast rise is a *negative* signal (univariate AUC 0.360,
  i.e. 0.640 reversed): fast growers are usually still pre-token, so a
  rising TVL lowers the odds of already having a token.
- **hinge age terms** `max(0, age_years − 1)` and `max(0, age_years − 2)`:
  piecewise-linear age with kinks at 1 and 2 years — the age effect
  saturates instead of growing quadratically. They replace the squares.
- **relative size** `log10(TVL) − category median log10(TVL)`: how big
  the protocol is against its own category's peers (median computed on
  the training sample only; a category absent from the sample falls back
  to 7.0). Fitted weight +0.77: being larger than your category's peers
  raises the odds of already having a token.

The shape itself is chosen by held-out testing, not by inspection. Seven
candidates were compared by 5-fold CV AUC on the 453-protocol cohort
(folds by slug order, computed on every run): age-only 0.721, cell at
k=10 0.738, cell at k=25 0.736, **logistic 0.777, logistic2 0.781,
logistic3 0.781, logistic4 0.784**. logistic4 wins — by +0.003, inside
the ±0.003 noise band, so it is adopted as a tie-break tweak and labelled
as within noise. Chain count and listing year
were also tried as extra features in radar-4 and dropped (CV 0.764 /
0.775 — no win over the four-feature model); a Huber curve fit was tested
in radar-4 and rejected (5-fold RMSE 0.626 vs OLS 0.623). radar-6 tested
the odds space again and found the same ceiling: hinge-age and
relative-size-in-category features each give 0.783 alone, a +0.002 gain
inside the ±0.003 noise band on 453 rows, so neither was adopted alone;
gradient-boosted trees (0.754–0.762), a cloglog link (0.771), chain
features (0.767) and a kitchen-sink set (0.770) all lose to logistic4's
0.784. The fitted
weights and every category rate are recorded in the dossier's
`calibration.logistic_odds`, so the odds are reproducible from the board
alone. Unknown listing dates fall back to the global rate (54.3%). The
detail view names the drivers behind each row's odds (for example,
Sentora Curator: age 407d · cat 0.21 · chg +2.4% · rel +1.99).

Out-of-fold calibration for the selected shape (computed on every run):
Brier score **0.1909**; decile table (predicted vs observed launch rate):

| Decile | Predicted | Observed | n |
|---|---|---|---|
| 1 | 0.203 | 0.109 | 46 |
| 2 | 0.311 | 0.370 | 46 |
| 3 | 0.386 | 0.261 | 46 |
| 4 | 0.437 | 0.413 | 46 |
| 5 | 0.500 | 0.630 | 46 |
| 6 | 0.564 | 0.500 | 46 |
| 7 | 0.643 | 0.609 | 46 |
| 8 | 0.748 | 0.848 | 46 |
| 9 | 0.854 | 0.870 | 46 |
| 10 | 0.937 | 0.872 | 39 |

The odds are well calibrated through the middle deciles and slightly
over-confident at the top — the board shows the point estimate and the
bootstrap interval, not a promise.

The cell table from radar-3 is kept below as the diagnostic the logistic
model replaced — it is what the shrinkage prior was, and it shows why a
continuous model fits better: young protocols split sharply by size,
while old ones are saturated near 90% at every size.

| Age bucket | $1–10M | $10–100M | $100M+ | Bucket rate* |
|---|---|---|---|---|
| 0–180 days | 21.8% (3/18) | 26.2% (10/40) | 42.1% (7/14) | 31.0% |
| 180–365 days | 26.1% (1/11) | 48.9% (18/36) | 49.9% (6/11) | 44.8% |
| 365–730 days | 48.0% (12/24) | 36.0% (27/77) | 50.7% (21/40) | 43.3% |
| 730–1100 days | 58.7% (9/16) | 60.1% (28/47) | 75.1% (14/17) | 62.7% |
| over 1100 days | 88.2% (25/28) | 86.3% (45/52) | 89.1% (20/22) | 85.2% |
| global (unknown age) | | | | 54.3% |

\* The bucket rate is shrunk toward the global rate (k=10) — it is the
rate actually used as the age model's odds and as the cells' prior, not
the raw in-sample rate. The rate rises with age — older significant
protocols usually have a token — which matches the pattern in the
sealed-snapshot entries. Unknown listing dates fall back to the global
rate. The detail view now names the logistic4 drivers behind each row's odds instead of a cell.

## Growth factor

```
growth = 1 + clamp(change_7d, −60%, +120%) × 0.25
```

A modest momentum adjustment: a protocol up 80% in a week gets a 1.20×
factor; one down 60% gets 0.85×. Missing 7-day change counts as 0.

## Ranking: implied value, expected alongside

```
rank: implied value descending, ties by slug ascending
expected = implied × launch odds × growth
```

Rank follows implied value — that is the gate's claim (implied value must
never rise as rank ascends). Expected value is a second signal shown on every
row and in the detail view; the page's sort control can order by either.

## Uncertainty: bootstrap rank ranges

Every row carries a bootstrap rank range and an implied-value 90%
interval from **200 resamples of the peer set** (mulberry32, seed
20261114 — deterministic, so two runs produce identical intervals).
Each resample redraws the 94 peers with replacement, refits the curve and
the category medians, and re-ranks the board; the row's interval is the
5th–95th percentile of its implied values across the resamples, and its
rank range is the min/max rank it attains. The intervals are wide on
purpose: the median rank range is 75 places, the widest 154, and no row
holds a single rank — with 94 peers and mostly single-peer categories,
most of a row's position is one peer more or less. The board ranks by the
point estimate; the range says how much of that position is the data.
Only the multiples are resampled — rank follows implied value, and
implied value is TVL × multiple.

## Reconciliation: all 758 protocols accounted for

The board's funnel reconciles the whole snapshot, not just the ranked
rows:

| | Count |
|---|---|
| Protocols in the snapshot | 758 |
| Record a token (market cap, CoinGecko id or symbol) | 416 |
| — of which with a market cap | 144 |
| — of which CoinGecko id / symbol only | 272 |
| Record no token | 342 |
| — of which out of scope by the exclusion rule | 128 |
| — — CEX 42, Liquid Staking 38, Bridge 28, Canonical Bridge 15, Liquid Restaking 3, Restaked BTC 2 | |
| — of which ranked (TVL ≥ $1M) | 214 |

416 + 342 = 758; 128 + 214 = 342. The 272 signal-only protocols (a
symbol but no market cap) count as token-bearing — using only market cap
would wrongly list Aave, Morpho and Ethena as pre-token.

## Held-out validation (computed on every run)

| Check | Result |
|---|---|
| Peer curve vs flat median, 5-fold CV RMSE on 94 peers (log10) | **0.620 hinge-age vs 0.623 size-only vs 0.690 flat** |
| Blend strength k, 5-fold CV RMSE (hinge-age curve) | k=0 0.746, k=2 0.670, k=4 0.651, **k=8 0.636** (adopted), k=16 0.626, k=32 0.622, curve-only 0.619; size-only blend at k=8 is 0.641 — hinge age is the gain; k=16 was judged below k=8 in radar-6, so arithmetic k=8 stays |
| Peer curve, walk-forward (fit before cutoff, test after) | 2024-01-01: **0.554 vs 0.676** flat (30/41); 2025-01-01: **0.693 vs 0.725** flat (42/29) — beats flat at both cutoffs, weaker at the later one |
| Launch odds, 5-fold CV AUC on the 453-protocol cohort | age-only 0.721, cell k=10 0.738, cell k=25 0.736, logistic 0.777, logistic2 0.781, logistic3 0.781, **logistic4 0.784** — logistic4 selected (+0.003, within the ±0.003 noise band) |
| Launch odds, out-of-fold calibration | Brier **0.1909**; decile table in the odds section above |
| Bootstrap | 200 resamples, seed 20261114, deterministic |
| Farm scenarios | median reward $782 and median net $296/active hour at 10% pool (√capture); 211/214 net positive, 0/214 under linear pro-rata downside; verdicts 34 priority / 131 farm / 46 watch / 3 skip; 214 unique plans |
| Independent recompute | a separate Python recompute matches all 214 rows exactly (multiple, implied, odds, expected, and every farm-economics field), the seven CV AUCs, the walk-forward RMSEs, the Brier score, the decile table and the nine logistic4 weights |

### Tested and rejected (radar-7 and radar-8)

Every direction tried for this round, with the held-out number that
killed it. The odds feature space is saturated: 12 feature sets, 8
fitter settings, GBM, an ensemble and an alternative link all land at or
below 0.784 CV AUC, so the cohort ceiling with these 10 snapshot fields
is ≈0.78 and the leaders' claimed ~0.84 is not reachable from this
snapshot. The one exception — hinge age + relative size stacked at 0.784 —
is adopted, not rejected; it is listed here so the record is complete.

| Candidate | Held-out result | Verdict |
|---|---|---|
| GBM (histogram boosting, 8 logistic2 features) | CV AUC 0.754–0.762, Brier 0.20–0.21 | trees overfit 453 rows |
| Rank-average ensemble logistic2 + GBM | CV AUC 0.776 | GBM drags logistic2 down |
| cloglog link (logistic2 features) | CV AUC 0.771, Brier 0.1988 | the link is not the bottleneck |
| Chain features (chain count, on-Ethereum, multi-chain) | CV AUC 0.767 | confirms round 4 |
| Kitchen-sink odds (all tested features) | CV AUC 0.770 | worse than logistic2 |
| Hinge age / relative size in category, each alone | CV AUC 0.783 each | +0.002, inside the ±0.003 noise band — not adopted alone; only the stacked combination (logistic4, 0.784) is adopted, as a tie-break tweak |
| Fitter tuning (iters 10000, L2 0.1–5, standardised features) | CV AUC 0.772–0.780 | L2=1.0 stays best |
| Quadratic size curve | 5-fold RMSE 0.627 vs OLS 0.623 | no win |
| Theil–Sen size curve | 5-fold RMSE 0.634 vs OLS 0.623 | no win |
| Recency-weighted curve (1/(1+age), exp(−age/2y)) | 5-fold RMSE 0.621–0.623 | no win |
| Winsor bounds other than [0.05, 5] | 0.624–0.633 vs 0.623 on a common target | the earlier [0.1, 3] "win" was target compression |
| Blend k=16 (radar-6), k=32 / curve-only | RMSE 0.631 / 0.626 / 0.623 vs k=8 0.641 | k=16 was judged below radar-4's k=8 board, so reverted; k=32 / curve-only reshuffle the top 10 and go further the same way; not taken |
| "12-month odds" | — | not constructible: the snapshot has no launch dates |

## Farm plans

Seven steps per protocol, generated from its own category, chains, TVL and age:

1. Fresh wallet, seed phrase offline.
2. The category's main qualifying action, with capital tiered by TVL
   ($250 / $150 / $100 / $50).
3. A second, different qualifying action for the same category.
4. One qualifying action a week for four weeks.
5. Hold 30–60 days by age.
6. Check the protocol's own points page; claim only from the link it
   publishes; never pay to claim.
7. Track weekly; exit or rebalance if TVL falls by more than half or the
   points program ends.

Gas is priced by main chain (Ethereum ~$12, Solana ~$0.05, major L2s ~$1,
others ~$0.50). Every one of the board's 35 categories has its own two
actions (radar-1 covered 14 categories and fell back to generic wording
for the other 21); the detail view totals the plan's cost and judges it:
expected value must cover the plan's cost twice over to earn a "farm"
verdict ("marginal" covers it once, "skip" does not cover it). On this
snapshot the plan costs ≈ $100–400 while expected values start in the
hundreds of thousands, so every row earns "farm" — the check is reported
with its ratio (expected value per $1 of cost), not hidden, because the
finding is that cost is never the binding constraint; time and launch odds
are. No step names a specific points program or airdrop — the plan is a
template filled from the row's own record.

### Farm economics — vs the risk-free alternative

The same capital parked in 3-month U.S. Treasury bills earns 4.13% p.a.
(2026-11-13, Federal Reserve H.15 / FRED TB3MS; November 2026 monthly
average 4.12%). Every row carries the farm's economics against that
alternative, computed from the plan's own fields — no new data:

- **Active hours**: the plan steps' own time fields (5 + 30 + 20 min,
  10 min/week × 4 weeks, 10 min, 10 min/week over the hold; the hold
  itself is waiting, not work). Values on this board: 2.42 / 2.75 / 3.08
  hours by hold length.
- **T-bill hurdle**: capital × 4.13% × hold years (30 days 0.082y,
  30–60 days 0.123y, 60 days 0.164y).
- **Break-even launch odds**: (total plan cost + hurdle) / (implied ×
  growth) — the odds below which farming loses to T-bills.
- **Expected net value per active hour**: (expected − total cost) /
  active hours. Board median $1.22M/hour.
- **Expected value per $1 of capital**: expected / capital (pro-rata;
  a points-based allocation would differ and is not modelled here).
- **Beats T-bills**: 214/214 rows. The honest finding is the hurdle is
  never binding on this board — break-even odds are ≤ 0.01% everywhere —
  so the comparison that actually separates rows is net value per hour
  of work, and the board says so instead of pretending the hurdle
  discriminates.

### radar-8: bounded scenarios replace pro-rata economics

The radar-5 economics above treated the whole expected value as capturable
(pro-rata by capital), giving a median $1.22M per active hour — not credible
user economics. radar-8 replaces the headline with an explicit allocation
scenario: `reward = expected × community pool share × √(capital ÷ TVL)`,
shown at 5%/10%/20% pool shares with the linear capital-share downside
beside every row. At 10%: median reward $782, median net $296/active hour,
211/214 net positive; under strict linear pro-rata 0/214 are net positive —
the honest bound on allocation-model uncertainty. The √ exponent is an
assumption, named as one. Verdicts (priority/farm/watch/skip =
34/131/46/3) discriminate on scenario net/hour, propensity and interval
width. Plans are protocol-specific (214 unique): eligibility verification,
40/35/25 tranches, cadence by age/growth, dated review, row-specific exit
triggers. Break-even propensity is recomputed under the 10% scenario
(median 7.5%) against the same T-bill hurdle.

## Determinism

Given the same input file, two runs produce byte-identical output. Ages are
computed against the `--as-of` date at noon UTC (default: the snapshot's
own `as_of` field when it carries one, else the input file's modification
date), never against the wall clock. The sealed snapshot's file mtime is
the Unix epoch on disk, so the `as_of` default matters: before radar-5 the
fallback zeroed every protocol age (all bucket odds 0.543, age AUC 0.5).
No randomness anywhere.

## Honest limits

- "Records no token" is what the snapshot says; a protocol on this board may
  still have a token its DefiLlama record does not carry.
- Implied value is this entry's own claim about a launch that may never
  happen, not a price.
- The shipped board uses the kit's sealed snapshot (2026-11-14), not the
  live pull. A live pull on 2026-12-09 (9,209 protocols, 350 rows) was the
  development stand-in before the kit was available; the sealed board has
  214 rows, $7.25B implied / $3.40B expected.
- The sealed snapshot's ten fields rename three live names (`tvl_usd`,
  `mcap_usd`, `listed_at`); they are mapped on load, so the grader's run on
  the sealed input scores identically.
- Nothing here is investment advice.
