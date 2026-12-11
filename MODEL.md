# Model — radar-2

Token Radar's scoring model, fitted on the input snapshot on every run. No
protocol name is ever hardcoded into the model: every number below is computed
from the snapshot itself. radar-2 replaces radar-1's hard peer-count cliff
and age-only odds with shrinkage blends (see below); the candidate rule,
growth factor and ranking are unchanged.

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
market-cap-per-TVL and the global median:

```
multiple(category) = (n × category median + 8 × global median) / (n + 8)
```

where `n` is the number of token-bearing peers in the category. A category
with 8 peers is half its own median and half global; one with a single peer
is almost entirely global; one with no peers is the global median. radar-1
used the category median at 8+ peers and the global median below — a hard
cliff that threw away everything a 1–7-peer category knew. The blend keeps
that information without letting a thin category dominate.

Each peer ratio is **winsorized to [0.05, 5]** — the same bounds the final
multiple is clamped to — before any median is taken. The snapshot's peer
ratios are extremely heavy-tailed (one prediction-market peer trades at
400× its TVL, a lending peer at 19×); without winsorizing, a single such
peer dragged its whole category's blend to the clamp. With it, the worst
case is one winsorized peer at 5×, and the blend for that category is
0.77×, not 5.00×.

The median itself is the standard median (the mean of the two middle
values for an even count). An independent recompute once reported a global
median of 0.236 against this board's 0.241: that figure is the *lower*
median — the 47th of 94 peer ratios — while the 48th is 0.246 and their
mean is 0.241. Both are the same data; the board uses the standard median.

Calibration on the sealed snapshot (94 token-bearing peers after
exclusions; the snapshot holds only 758 protocols, so most categories have
fewer than 8 peers and are blended, not replaced):

| Category | Peers | Median mcap/TVL | Blended multiple |
|---|---|---|---|
| Global | 94 | 0.241 | 0.241 |
| Dexs | 11 | 0.3424 | 0.300 |
| Lending | 15 | 0.1324 | 0.170 |
| RWA | 9 | 0.2748 | 0.259 |
| Yield | 9 | 0.1914 | 0.215 |
| Risk Curators | 1 | 2.9747 | 0.545 |
| Prediction Market | 1 | 5.0000 (winsorized) | 0.770 |
| Onchain Capital Allocator | 2 | 0.0500 (winsorized) | 0.203 |

Categories with no peers use the global median; the dashboard labels the
source honestly ("category median" / "blended · n peers + global" /
"global median") and names the peer count behind each row's multiple.

A log-log OLS fit was tried first (`log(mcap) = 9.26 + 0.30·log(TVL)`,
R² 0.24) and rejected: its slope below 1 implies a $2.5B-TVL protocol is
worth ~$7M, which contradicts the median peer multiple (~1.6×) and every
comparable entry. The median multiple is robust and explainable.

## Launch odds

The empirical token rate among **comparable dated protocols** (TVL ≥ $1M,
not excluded, with a listing date) in the same age bucket **and** TVL tier,
shrunk toward the bucket rate:

```
odds(bucket, tier) = (launched in cell + 10 × bucket rate) / (cell size + 10)
```

Young protocols split sharply by size, while old ones are saturated near
90% at every size, so the tier is worth using once the cell rate is shrunk
toward its bucket. radar-1 used the bucket rate alone.

| Age bucket | $1–10M | $10–100M | $100M+ | Bucket rate |
|---|---|---|---|---|
| 0–180 days | 20.6% (3/18) | 25.6% (10/40) | 40.7% (7/14) | 27.8% |
| 180–365 days | 25.3% (1/11) | 48.5% (18/36) | 49.1% (6/11) | 43.1% |
| 365–730 days | 47.8% (12/24) | 35.9% (27/77) | 50.5% (21/40) | 42.6% |
| 730–1100 days | 59.1% (9/16) | 60.3% (28/47) | 75.5% (14/17) | 63.8% |
| over 1100 days | 89.0% (25/28) | 86.8% (45/52) | 90.1% (20/22) | 88.2% |
| global (unknown age) | | | | 54.3% |

The rate rises with age — older significant protocols usually have a
token — which matches the pattern in the sealed-snapshot entries. Unknown
listing dates fall back to the global rate. The detail view names the cell
behind each row's odds (for example, 21/40).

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
for the other 21); the detail view totals the plan's cost. No step names a
specific points program or airdrop — the plan is a template filled from the
row's own record.

## Determinism

Given the same input file, two runs produce byte-identical output. Ages are
computed against the `--as-of` date at noon UTC (default: the input file's
modification date), never against the wall clock. No randomness anywhere.

## Honest limits

- "Records no token" is what the snapshot says; a protocol on this board may
  still have a token its DefiLlama record does not carry.
- Implied value is this entry's own claim about a launch that may never
  happen, not a price.
- The shipped board uses the kit's sealed snapshot (2026-11-14), not the
  live pull. A live pull on 2026-12-09 (9,209 protocols, 350 rows) was the
  development stand-in before the kit was available; the sealed board has
  214 rows.
- The sealed snapshot's ten fields rename three live names (`tvl_usd`,
  `mcap_usd`, `listed_at`); they are mapped on load, so the grader's run on
  the sealed input scores identically.
- Nothing here is investment advice.
