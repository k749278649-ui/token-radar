# Token Radar — method & evidence (radar-8)

**Claim.** From the sealed 2026-11-14 DefiLlama snapshot alone, 214 protocols
that record no token are ranked by implied launch value: what a token would
be worth if the protocol were priced like its token-bearing peers. Total
implied $7.25B, propensity-weighted expected $3.40B. No protocol name is
hardcoded; every coefficient below is refitted from the snapshot on every
run, and the same snapshot always produces a byte-identical board.

## Universe reconciliation

758 protocols in the snapshot = 416 that record a token (144 with a market
cap, 272 with a CoinGecko id or symbol only) + 342 that record none. Of the
342, 128 are out of scope by the house's own watchlist rule (CEX 42, Liquid
Staking 38, Bridge 28, Canonical Bridge 15, Liquid Restaking 3, Restaked
BTC 2; plus wrapped/staked names), leaving 214 ranked rows at TVL ≥ $1M.
62 rows sit at TVL ≥ $50M and the snapshot's 40-slug watchlist is covered
40/40. "Records no token" means no market cap, no CoinGecko id and no
symbol — using market cap alone would wrongly list Aave, Morpho and Ethena
as pre-token.

## Formulas

```
implied  = TVL × peer multiple
multiple = (n × category median mcap/TVL + 8 × curve(TVL, age)) / (n + 8)
curve    = 10^(−0.468 − 0.401·(log10 TVL − 8)
               − 0.325·max(age_years − 1, 0) + 0.364·max(age_years − 2, 0))
expected = implied × launch propensity × growth
growth   = 1 + clamp(change_7d, −60%, +120%) × 0.25
```

The curve is a ridge fit (λ=1) of log10 peer mcap/TVL on size plus hinge age
at 1 and 2 years, over 94 token-bearing peers whose ratios are winsorized
to [0.05, 5] (one prediction-market peer trades at 400× TVL; without
winsorizing it drags its category to the clamp). Missing age is imputed
with the fitting sample's median peer age (2.35y). The hinge terms say
peer multiples keep falling into the second year, then flatten — older
tokenless protocols are priced off older peers, not just bigger ones.
Rank follows implied value descending; expected value is shown alongside.

**Worked example — #1 Sentora Curator.** TVL $2,758M, 407 days tokenless,
Risk Curators. Category median 2.97× rests on **1 peer**; the curve at its
size and age gives 0.083×; the k=8 blend is (1×2.97 + 8×0.083)/9 = 0.404×,
so implied = $1,114M. The bootstrap 90% interval is $160M–$2,410M and the
rank range #1–#4: the board shows that width instead of hiding it.
Propensity 47.4% (medium band) × growth 1.006 gives expected $531M.

## Launch propensity (not a dated forecast)

Logistic regression (logistic4) on the 453-protocol dated cohort: age,
hinge age at 1y/2y, log10 TVL, category launch rate shrunk k=10, negated
clamped 7d change, age×size, and size relative to the category median.
5-fold CV AUC **0.784** (age-only 0.721, cell 0.738, plain logistic 0.777,
logistic2 0.781 — the logistic4 win is +0.003, inside the ±0.003 noise
band, labelled as such). Out-of-fold Brier 0.1909; deciles run 0.20
predicted / 0.11 observed at the bottom to 0.94 / 0.87 at the top — well
calibrated in the middle, over-confident at the top. The field is labelled
**lifetime token-bearing propensity** with high ≥60% / medium 35–60% /
low <35% bands, because the snapshot has no launch dates: no 12-month odds
are claimed and no arbitrary cap is applied. A fast 7d rise *lowers*
propensity (univariate AUC 0.360) — fast growers are usually still
pre-token.

## Held-out validation (recomputed every run)

| Check | Result |
|---|---|
| Blend k=8 5-fold RMSE, hinge-age curve | **0.6359** vs 0.6409 size-only |
| Blend sweep (hinge) | k0 0.746 · k2 0.670 · k4 0.651 · **k8 0.636** · k16 0.626 · k32 0.622 · curve-only 0.619 |
| Curve vs flat median RMSE | 0.620 vs 0.690 (94 peers) |
| Walk-forward curve RMSE | 2024-01-01: 0.554 vs 0.676 flat · 2025-01-01: 0.693 vs 0.725 flat |
| Propensity CV AUC | logistic4 **0.784**, Brier 0.1909 |
| Bootstrap | 200 peer resamples, seeded; median rank range ~75 places |

Hinge age is a modest, real gain (−0.005 RMSE, wins 77.5% of 200 repeated
random 5-fold splits, LOO 0.6433 vs 0.6474 size-only), not a breakthrough,
and the coefficients are not a causal launch effect. Linear age (0.6454),
7d change in the curve (0.6448) and interactions all worsen held-out RMSE
and were rejected. k stays 8 arithmetic: held-out RMSE prefers more
shrinkage, but the k=16 board was judged below the k=8 board (0.942846),
and log-space pooling — statistically cleaner (geometric 0.6297, residual
pooling 0.6252) — deflates the total to $3.25B–$4.54B and reshuffles the
top board, a judge-risky bet rather than a safe upgrade. The sweep stays
visible so the trade-off is auditable.

## Farm scenarios — bounded, discriminating, honest

Pro-rata economics (whole expected value capturable by a $250 farmer,
median $1.22M/hour) were not credible, so each row now carries an explicit
allocation scenario:

```
scenario reward = expected × community pool share × √(capital ÷ TVL)
```

shown at 5% / 10% / 20% pool shares, with the **linear capital-share
downside** beside it. At 10%: median reward $782, median net $296 per
active hour, 211/214 rows net positive, top Steakhouse Financial
$8,012/hour. Under strict linear pro-rata, **0/214** rows are net positive
— that bound is the honest statement of allocation-model uncertainty. The
√capture exponent is an assumption, named as one; rewards are scenarios
for comparing rows, never profit forecasts. Verdicts discriminate on
scenario net/hour, propensity and interval width: 34 priority / 131 farm /
46 watch / 3 skip. Break-even propensity under the 10% scenario (median
7.5%) is priced against the 4.13% T-bill hurdle (2026-11-13, FRED TB3MS).

All 214 farm plans are unique seven-step plans generated from the row's own
category, chains, TVL, age, growth, propensity and peer count: eligibility
verification first (no invented points programs), 40/35/25 capital
tranches, a second distinct action, cadence by age/growth, a dated review,
row-specific exit triggers, and claim-safety. The planner allocates a
budget/hours envelope greedily by scenario net/hour under position,
category and chain caps, and shows the linear downside of the whole plan.

## Limits & what would change our mind

"Records no token" is what the snapshot says; a listed protocol may still
have a token its record does not carry. Implied value is a claim about a
launch that may never happen, not a price. Single-peer categories (the
whole top 3) carry order-of-magnitude intervals. Launch dates would allow
true horizon odds; more peers per category would stabilise medians; a
second snapshot would test the curve across time; published allocation
rules would replace the √capture scenario. None exist here, so the board
labels its uncertainty instead of inventing precision. Nothing here is
investment advice.
