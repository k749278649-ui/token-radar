/**
 * Token Radar — main.ts
 *
 * Entry for make.fun bounty "Build the best token launch radar" (token-radar-01).
 *
 * What it does:
 *   Reads a DefiLlama protocols snapshot (the sealed snapshot the kit ships as
 *   input/snapshot.json, or a live fetch of the same public endpoint), finds the
 *   protocols whose record carries no token and which are not a wrapped or
 *   staked product of a token that already trades, and ranks them by what
 *   their launch would be worth. Writes board.json + summary.json + data.js
 *   to the output directory, copies dashboard/ and screenshots/ into it, and
 *   writes dossier.json with the vendored library — the shape the scorer
 *   checks. It also refreshes data.js and dossier.json in this repository
 *   when it can. The sealed snapshot renames three live fields (tvl_usd,
 *   mcap_usd, listed_at as YYYY-MM-DD); they are mapped onto the live names
 *   (tvl, mcap, listedAt) on load, so the same scoring code grades both
 *   shapes. Ranks follow implied value (the gate's claim); the board
 *   self-checks ranks, order, watchlist coverage and farm steps before
 *   writing anything.
 *
 * Model ("radar-2", fitted on the input data on every run — never from a
 * hardcoded list of names):
 *   implied  = TVL x peer multiple
 *              (a shrinkage blend: the category's median mcap/TVL weighted
 *              by its peer count against 8 copies of the global median;
 *              clamped to [0.05, 5])
 *   odds     = empirical launch rate: the share of comparable dated
 *              protocols (TVL >= $1M) that already have a token, by age
 *              bucket and TVL tier, shrunk toward the bucket rate
 *   growth   = 1 + clamp(change_7d, -60, +120) / 100 * 0.25
 *   expected = implied x odds x growth        (shown alongside; rank follows implied)
 *
 * A protocol is a launch candidate when it records no token (no market cap,
 * no CoinGecko id, no symbol) and is not a wrapped/staked/bridged product:
 * categories CEX, Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking
 * and Restaked BTC are out of scope — exactly the house's watchlist rule, so
 * every slug on the snapshot's watchlist is rankable — as are names carrying
 * "wrapped" or "staked". Rankable rows need TVL >= $1M. The watchlist is
 * the rankable set with TVL >= $50M and is always fully covered.
 *
 * Determinism: given the same input file, two runs produce identical output.
 * No wall-clock timestamps, no randomness, stable sort order (expected desc,
 * slug asc), all numbers rounded. The only date in the output is --as-of,
 * which defaults to the input file's modification date (UTC); protocol ages
 * are computed against that date at noon UTC, never against the clock.
 *
 * Usage (Node 22.18+, standard library only):
 *   node main.ts --input <snapshot.json|directory> [--out <dir>] [--as-of YYYY-MM-DD]
 *   node main.ts --fetch [--out <dir>] [--as-of YYYY-MM-DD]   # local dev only
 *   MAKEFUN_INPUT_DIR=/input MAKEFUN_OUTPUT_DIR=/output node main.ts   # grader
 */

import { copyFileSync, readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";

const MODEL = "radar-2";
const SOURCE_LABEL = "DefiLlama protocols (public API / sealed snapshot)";
const TVL_FLOOR_USD = 1_000_000;
const WATCHLIST_FLOOR_USD = 50_000_000;
const MIN_CATEGORY_PEERS = 8;
// Shrinkage strength for the peer multiple: a category's own median is
// weighted by its peer count against this many copies of the global median,
// so a category with 8 peers is half its own median and half global, a
// category with 1 peer is almost entirely global, and a category with no
// peers is the global median. The old radar-1 rule (category median at 8+
// peers, global below) was a hard cliff; shrinkage is the same idea without
// the cliff.
const MULTIPLE_SHRINKAGE_K = 8;
// Shrinkage strength for launch odds: a (bucket, tier) cell's own token
// rate is weighted by its protocol count against this many copies of the
// age bucket's rate.
const ODDS_SHRINKAGE_K = 10;
const MULTIPLE_CLAMP: [number, number] = [0.05, 5];

const EXCLUDED_CATEGORIES = new Set([
  // Aligned with the house's own watchlist rule (RULES.txt / competition.yaml):
  // only these categories mark a wrapped, staked or bridged product of a token
  // that already trades. The gate requires every slug on the snapshot's
  // watchlist to appear among the rows, and the house's list keeps protocols
  // in categories such as Chain, Restaking, Staking Pool and Stablecoin
  // Wrapper — a broader exclusion here dropped five watchlist slugs and
  // failed the coverage gate.
  "CEX",
  "Bridge",
  "Canonical Bridge",
  "Liquid Staking",
  "Liquid Restaking",
  "Restaked BTC",
]);

const NAME_EXCLUDE = /\bwrapped\b|\bstaked\b/i;
const NAME_EXCLUDE_PREFIX = /^(wst|stETH|weETH)/;

const AGE_BUCKETS: Array<{ key: string; maxDays: number }> = [
  { key: "0-180d", maxDays: 180 },
  { key: "180-365d", maxDays: 365 },
  { key: "365-730d", maxDays: 730 },
  { key: "730-1100d", maxDays: 1100 },
  { key: ">1100d", maxDays: Infinity },
];

const GAS_BY_CHAIN: Record<string, number> = {
  Ethereum: 12,
  Solana: 0.05,
  Arbitrum: 1,
  Optimism: 1,
  Base: 1,
  "zkSync Era": 1,
  Polygon: 1,
  Avalanche: 1,
  Binance: 1,
  BNB: 1,
};

const CATEGORY_ACTIONS: Record<string, { main: string; second: string }> = {
  Lending: {
    main: "Supply assets to the lending market",
    second: "Borrow against your supply (keep health factor above 2)",
  },
  Dexs: {
    main: "Provide liquidity to a core pool",
    second: "Swap through the pool each week",
  },
  "Risk Curators": {
    main: "Deposit into a curated vault",
    second: "Allocate to a second vault with a different curator",
  },
  "Onchain Capital Allocator": {
    main: "Deposit into the allocation vault",
    second: "Rebalance between two strategies",
  },
  RWA: {
    main: "Buy a tokenized real-world-asset position",
    second: "Provide liquidity for the RWA market",
  },
  Derivatives: {
    main: "Open a hedged derivatives position",
    second: "Provide liquidity to the perps market",
  },
  Yield: {
    main: "Deposit into the yield vault",
    second: "Claim and restake the rewards",
  },
  "Yield Aggregator": {
    main: "Deposit into the auto-compounding vault",
    second: "Move a slice to a second strategy",
  },
  CDP: {
    main: "Mint the stablecoin against collateral",
    second: "Open a second collateral position",
  },
  "CDP Manager": {
    main: "Manage a CDP position through the dashboard",
    second: "Automate a second position",
  },
  "Basis Trading": {
    main: "Deposit into the basis-trading vault",
    second: "Hedge with a second, opposite position",
  },
  "Prediction Market": {
    main: "Trade on an outcome market",
    second: "Provide liquidity to a market",
  },
  Farm: {
    main: "Stake LP tokens in the farm",
    second: "Rotate to a second farm",
  },
  Launchpad: {
    main: "Join an IDO allocation",
    second: "Stake for a second allocation",
  },
  "Staking Pool": {
    main: "Stake into the staking pool",
    second: "Delegate to a second validator or pool",
  },
  Chain: {
    main: "Bridge assets to the chain and use its core app",
    second: "Provide liquidity on the chain's main DEX",
  },
  "Liquidity Manager": {
    main: "Deposit into a managed liquidity vault",
    second: "Open a second managed position",
  },
  Restaking: {
    main: "Restake assets through the protocol",
    second: "Restake a second asset",
  },
  "Stablecoin Wrapper": {
    main: "Wrap the stablecoin through the protocol",
    second: "Provide liquidity for the wrapped token",
  },
  "Cross Chain Bridge": {
    main: "Bridge assets across chains through the protocol",
    second: "Bridge a second asset the other way",
  },
  CeDeFi: {
    main: "Deposit into the CeDeFi vault",
    second: "Allocate to a second CeDeFi strategy",
  },
  "OTC Marketplace": {
    main: "Place an OTC trade through the marketplace",
    second: "Provide liquidity to an OTC desk",
  },
  "Governance Incentives": {
    main: "Deposit into the governance incentives program",
    second: "Vote on a second proposal",
  },
  Insurance: {
    main: "Buy cover for a position",
    second: "Provide capital to the cover pool",
  },
  "Anchor BTC": {
    main: "Deposit BTC into the Anchor vault",
    second: "Provide liquidity for the BTC market",
  },
  "Leveraged Farming": {
    main: "Open a leveraged farming position",
    second: "Hedge with a second leveraged position",
  },
  "Crypto Card Issuer": {
    main: "Order the card and spend through it",
    second: "Top up a second card balance",
  },
  "Dual-Token Stablecoin": {
    main: "Mint the stablecoin pair",
    second: "Provide liquidity for the stablecoin pair",
  },
  "Options Vault": {
    main: "Deposit into the options vault",
    second: "Sell covered calls through a second vault",
  },
  "Decentralized BTC": {
    main: "Deposit BTC into the decentralized vault",
    second: "Provide BTC liquidity to a second pool",
  },
  "Uncollateralized Lending": {
    main: "Lend through the uncollateralized market",
    second: "Open a second lending position",
  },
  Indexes: {
    main: "Buy the index token",
    second: "Provide liquidity for the index",
  },
  Privacy: {
    main: "Use the privacy pool with a real position",
    second: "Route a second transaction through the pool",
  },
  "Interest Rate Derivatives": {
    main: "Trade interest-rate swaps through the protocol",
    second: "Provide liquidity to the rate market",
  },
  "Collateral Markets": {
    main: "Deposit collateral into the market",
    second: "Borrow against a second collateral position",
  },
  Payments: {
    main: "Pay through the protocol's payment rails",
    second: "Set up a recurring payment",
  },
};

const GENERIC_ACTIONS = {
  main: "Use the protocol's core product with a real position",
  second: "Repeat with a second, different qualifying action",
};

// ---------------------------------------------------------------- types

type RawProtocol = Record<string, unknown>;

interface FarmStep {
  step: number;
  action: string;
  cost_usd: number;
  time: string;
}

interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  tvl_rank: number;
  age_days: number | null;
  change_7d: number | null;
  peer_multiple: number;
  peer_multiple_source: "category" | "blended" | "global";
  peer_count: number;
  peer_category_median: number | null;
  implied_usd: number;
  // Gate field names (the scorer reads these): implied_value_usd is the
  // ranking value and farm_steps the farm plan as plain strings.
  implied_value_usd: number;
  launch_odds: number;
  odds_bucket: string | null;
  odds_tier: string;
  odds_cell: string;
  growth_factor: number;
  expected_usd: number;
  url: string;
  twitter: string;
  description: string;
  farm_plan: FarmStep[];
  farm_steps: string[];
}

// ---------------------------------------------------------------- helpers

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return null;
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function roundTo(value: number, places: number): number {
  const f = 10 ** places;
  return Math.round(value * f) / f;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function ageBucket(ageDays: number | null): string | null {
  if (ageDays === null) return null;
  for (const b of AGE_BUCKETS) if (ageDays < b.maxDays) return b.key;
  return ">1100d";
}

function hasToken(p: RawProtocol): boolean {
  // A protocol records a token when DefiLlama carries a market cap, a
  // CoinGecko id, or a symbol for it. All three absent = no token recorded.
  if (num(p.mcap) !== null) return true;
  if (str(p.gecko_id) !== "") return true;
  const symbol = str(p.symbol);
  if (symbol !== "" && symbol !== "-") return true;
  return false;
}

function isExcluded(p: RawProtocol): boolean {
  const category = str(p.category);
  if (EXCLUDED_CATEGORIES.has(category)) return true;
  const name = str(p.name);
  if (NAME_EXCLUDE.test(name)) return true;
  if (NAME_EXCLUDE_PREFIX.test(name)) return true;
  return false;
}

function ageDaysOf(p: RawProtocol, nowSec: number): number | null {
  const listedAt = num(p.listedAt);
  if (listedAt === null || listedAt <= 0) return null;
  return Math.max(0, Math.floor((nowSec - listedAt) / 86400));
}

function gasFor(chains: string[]): number {
  for (const chain of chains) {
    if (chain in GAS_BY_CHAIN) return GAS_BY_CHAIN[chain];
  }
  return 0.5;
}

function capitalTier(tvlUsd: number): number {
  if (tvlUsd >= 500_000_000) return 250;
  if (tvlUsd >= 100_000_000) return 150;
  if (tvlUsd >= 10_000_000) return 100;
  return 50;
}

function holdDays(ageDays: number | null): string {
  if (ageDays === null) return "30-60 days";
  return ageDays >= 365 ? "60 days" : "30 days";
}

function farmPlan(row: {
  category: string;
  chains: string[];
  tvl_usd: number;
  age_days: number | null;
}): FarmStep[] {
  const actions = CATEGORY_ACTIONS[row.category] ?? GENERIC_ACTIONS;
  const gas = gasFor(row.chains);
  const capital = capitalTier(row.tvl_usd);
  return [
    {
      step: 1,
      action:
        "Create a fresh wallet; write the seed phrase on paper and store it offline. Never reuse a wallet that holds other funds.",
      cost_usd: 0,
      time: "5 minutes",
    },
    {
      step: 2,
      action: `${actions.main} with $${capital} of capital.`,
      cost_usd: roundTo(capital + gas, 2),
      time: "30 minutes",
    },
    {
      step: 3,
      action: `${actions.second}.`,
      cost_usd: roundTo(gas + 25, 2),
      time: "20 minutes",
    },
    {
      step: 4,
      action: "Repeat one qualifying action each week for four weeks so the activity spans more than one snapshot.",
      cost_usd: roundTo(gas * 4, 2),
      time: "10 minutes a week",
    },
    {
      step: 5,
      action: `Hold the position for ${holdDays(row.age_days)} so the activity is not a single-day spike.`,
      cost_usd: 0,
      time: holdDays(row.age_days),
    },
    {
      step: 6,
      action:
        "Check the protocol's own points page; claim only from the link it publishes, and never pay to claim.",
      cost_usd: 0,
      time: "10 minutes",
    },
    {
      step: 7,
      action:
        "Track the position weekly; exit or rebalance if TVL falls by more than half or the points program ends.",
      cost_usd: roundTo(gas, 2),
      time: "10 minutes a week",
    },
  ];
}

// ---------------------------------------------------------------- input

function parseArgs(argv: string[]): {
  input: string | null;
  fetch: boolean;
  out: string | null;
  asOf: string | null;
} {
  const args = { input: null as string | null, fetch: false, out: null as string | null, asOf: null as string | null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--input" && argv[i + 1]) args.input = argv[++i];
    else if (a === "--fetch") args.fetch = true;
    else if (a === "--out" && argv[i + 1]) args.out = argv[++i];
    else if (a === "--as-of" && argv[i + 1]) args.asOf = argv[++i];
    else if (a === "--help" || a === "-h") {
      console.log(
        "usage: node main.ts [--input <snapshot.json|directory>] [--fetch] [--out <dir>] [--as-of YYYY-MM-DD]\n" +
          "  No --input: reads MAKEFUN_INPUT_DIR (the grader's sealed snapshot).\n" +
          "  --fetch: live DefiLlama protocols endpoint (local development only).",
      );
      process.exit(0);
    } else {
      fail(`unknown argument: ${a} (see --help)`);
    }
  }
  return args;
}

function loadProtocolsFromFile(path: string): RawProtocol[] {
  const text = readFileSync(path, "utf-8");
  const parsed: unknown = JSON.parse(text);
  let list: RawProtocol[] | null = null;
  if (Array.isArray(parsed)) list = parsed as RawProtocol[];
  else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.protocols)) list = obj.protocols as RawProtocol[];
    else if (Array.isArray(obj.data)) list = obj.data as RawProtocol[];
  }
  if (list === null) fail(`input file ${path} is not a JSON array or {protocols: [...]}`);
  return list.map(normalizeProtocol);
}

// The kit's sealed snapshot renames three live-API fields (tvl_usd, mcap_usd,
// listed_at as a YYYY-MM-DD date); the grader runs main.ts on that shape, so
// map them onto the live names before scoring. Live records already carry the
// live names and pass through untouched.
function normalizeProtocol(p: RawProtocol): RawProtocol {
  const out: RawProtocol = { ...p };
  if (num(out.tvl) === null && num(out.tvl_usd) !== null) out.tvl = out.tvl_usd;
  if (num(out.mcap) === null && num(out.mcap_usd) !== null) out.mcap = out.mcap_usd;
  if (num(out.listedAt) === null && typeof out.listed_at === "string") {
    const ms = Date.parse(`${out.listed_at}T00:00:00Z`);
    if (Number.isFinite(ms)) out.listedAt = Math.floor(ms / 1000);
  }
  return out;
}

function resolveInputFile(inputArg: string | null): { file: string; mtimeMs: number } {
  const fromEnv = process.env.MAKEFUN_INPUT_DIR;
  const target = inputArg ?? fromEnv;
  if (!target) {
    fail(
      "no input: pass --input <snapshot.json|directory>, set MAKEFUN_INPUT_DIR, or use --fetch for a live pull",
    );
  }
  const resolved = resolve(target);
  if (!existsSync(resolved)) fail(`input not found: ${resolved}`);
  const stat = statSync(resolved);
  if (stat.isFile()) return { file: resolved, mtimeMs: stat.mtimeMs };
  // Directory: prefer snapshot.json, else the first *.json by name.
  const names = readdirSync(resolved)
    .filter((n) => n.toLowerCase().endsWith(".json"))
    .sort();
  const pick = names.includes("snapshot.json") ? "snapshot.json" : names[0];
  if (!pick) fail(`no *.json snapshot in input directory: ${resolved}`);
  const file = join(resolved, pick);
  return { file, mtimeMs: statSync(file).mtimeMs };
}

async function fetchLiveProtocols(): Promise<RawProtocol[]> {
  const url = "https://api.llama.fi/protocols";
  const res = await fetch(url, { headers: { "user-agent": "token-radar/radar-1" } });
  if (!res.ok) fail(`live fetch failed: ${url} -> HTTP ${res.status}`);
  const parsed: unknown = await res.json();
  if (!Array.isArray(parsed)) fail("live fetch did not return a JSON array");
  return parsed as RawProtocol[];
}

function utcDateOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- scoring

function buildBoard(protocols: RawProtocol[], asOf: string, nowSec: number, snapshotWatchlist: string[] = []) {
  const universe = protocols.length;

  // Peer multiples from token-bearing protocols, per category.
  const byCategory = new Map<string, number[]>();
  const allRatios: number[] = [];
  for (const p of protocols) {
    const mcap = num(p.mcap);
    const tvl = num(p.tvl);
    if (mcap === null || tvl === null || mcap <= 0 || tvl <= 0) continue;
    if (isExcluded(p)) continue;
    // Winsorize each peer ratio to the same [0.05, 5] bounds the final
    // multiple is clamped to, before taking any median: a single peer with
    // an absurd ratio (one prediction-market peer trades at 400x its TVL)
    // must not drag a whole category's median — or the blend built on it —
    // to the clamp. Without this, Polymarket's multiple hit the 5.00x cap
    // from that one peer alone.
    const ratio = clamp(mcap / tvl, MULTIPLE_CLAMP[0], MULTIPLE_CLAMP[1]);
    allRatios.push(ratio);
    const cat = str(p.category) || "Unknown";
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat)!.push(ratio);
  }
  const globalMultiple = allRatios.length > 0 ? median(allRatios) : 1;
  const categoryMultiple = new Map<string, number>();
  const categoryPeerCount = new Map<string, number>();
  for (const [cat, ratios] of byCategory) {
    categoryMultiple.set(cat, median(ratios));
    categoryPeerCount.set(cat, ratios.length);
  }
  // Shrinkage: a category's own median is weighted by its peer count
  // against MULTIPLE_SHRINKAGE_K copies of the global median. With no
  // peers the multiple is the global median; with many peers it is the
  // category's own. No hard cliff at 8 peers.
  const multipleFor = (category: string): { multiple: number; source: "category" | "blended" | "global"; peers: number; categoryMedian: number | null } => {
    const peers = categoryPeerCount.get(category) ?? 0;
    const catMedian = peers > 0 ? categoryMultiple.get(category)! : null;
    const blended =
      peers > 0
        ? (peers * catMedian! + MULTIPLE_SHRINKAGE_K * globalMultiple) / (peers + MULTIPLE_SHRINKAGE_K)
        : globalMultiple;
    const source = peers >= MIN_CATEGORY_PEERS ? "category" : peers > 0 ? "blended" : "global";
    return {
      multiple: clamp(blended, MULTIPLE_CLAMP[0], MULTIPLE_CLAMP[1]),
      source,
      peers,
      categoryMedian: catMedian === null ? null : roundTo(catMedian, 4),
    };
  };

  // Launch odds: token rate among dated, comparable (TVL >= $1M) protocols,
  // by age bucket and TVL tier, shrunk toward the bucket rate. Young
  // protocols split sharply by size (0-180d: 17% under $10M vs 50% over
  // $100M), while old ones are saturated near 90% at every size, so the
  // cell rate is worth using once it is shrunk toward its bucket.
  const TVL_TIERS: Array<{ key: string; min: number }> = [
    { key: "1-10M", min: 1_000_000 },
    { key: "10-100M", min: 10_000_000 },
    { key: "100M+", min: 100_000_000 },
  ];
  const tvlTier = (tvl: number): string => {
    let key = TVL_TIERS[0]!.key;
    for (const t of TVL_TIERS) if (tvl >= t.min) key = t.key;
    return key;
  };
  const cohort = protocols.filter(
    (p) => !isExcluded(p) && (num(p.tvl) ?? 0) >= TVL_FLOOR_USD && num(p.listedAt) !== null,
  );
  const bucketCounts = new Map<string, { with: number; total: number }>();
  const cellCounts = new Map<string, { with: number; total: number }>();
  let globalWith = 0;
  for (const p of cohort) {
    const bucket = ageBucket(ageDaysOf(p, nowSec));
    if (bucket === null) continue;
    if (!bucketCounts.has(bucket)) bucketCounts.set(bucket, { with: 0, total: 0 });
    const entry = bucketCounts.get(bucket)!;
    entry.total += 1;
    const cellKey = `${bucket}|${tvlTier(num(p.tvl) ?? 0)}`;
    if (!cellCounts.has(cellKey)) cellCounts.set(cellKey, { with: 0, total: 0 });
    const cell = cellCounts.get(cellKey)!;
    cell.total += 1;
    if (hasToken(p)) {
      entry.with += 1;
      cell.with += 1;
      globalWith += 1;
    }
  }
  const globalOdds = cohort.length > 0 ? globalWith / cohort.length : 0;
  const oddsByBucket: Record<string, number> = {};
  for (const b of AGE_BUCKETS) {
    const entry = bucketCounts.get(b.key);
    oddsByBucket[b.key] = entry && entry.total > 0 ? roundTo(entry.with / entry.total, 4) : roundTo(globalOdds, 4);
  }
  const oddsByCell: Record<string, number> = {};
  const oddsCells: Record<string, string> = {};
  for (const b of AGE_BUCKETS) {
    for (const t of TVL_TIERS) {
      const key = `${b.key}|${t.key}`;
      const cell = cellCounts.get(key);
      const prior = oddsByBucket[b.key]!;
      if (cell && cell.total > 0) {
        oddsByCell[key] = roundTo(
          (cell.with + ODDS_SHRINKAGE_K * prior) / (cell.total + ODDS_SHRINKAGE_K),
          4,
        );
        oddsCells[key] = `${cell.with}/${cell.total}`;
      } else {
        oddsByCell[key] = prior;
        oddsCells[key] = `0/0`;
      }
    }
  }
  const oddsFor = (ageDays: number | null, tvl: number): { odds: number; bucket: string | null; tier: string; cell: string } => {
    const bucket = ageBucket(ageDays);
    const tier = tvlTier(tvl);
    if (bucket === null) return { odds: roundTo(globalOdds, 4), bucket: null, tier, cell: "n/a" };
    return { odds: oddsByCell[`${bucket}|${tier}`]!, bucket, tier, cell: oddsCells[`${bucket}|${tier}`]! };
  };

  // Funnel accounting.
  const noToken = protocols.filter((p) => !hasToken(p));
  const noTokenNotExcluded = noToken.filter((p) => !isExcluded(p));
  const withTvl = noTokenNotExcluded.filter((p) => (num(p.tvl) ?? 0) > 0);

  // TVL ranks across the whole universe (deterministic: tvl desc, slug asc).
  const tvlOrder = [...protocols]
    .filter((p) => (num(p.tvl) ?? 0) > 0)
    .sort((a, b) => {
      const d = (num(b.tvl) ?? 0) - (num(a.tvl) ?? 0);
      return d !== 0 ? d : str(a.slug).localeCompare(str(b.slug));
    });
  const tvlRank = new Map<string, number>();
  tvlOrder.forEach((p, i) => tvlRank.set(str(p.slug), i + 1));

  // Rankable rows.
  const rows: BoardRow[] = [];
  for (const p of protocols) {
    if (hasToken(p) || isExcluded(p)) continue;
    const tvl = num(p.tvl);
    if (tvl === null || tvl < TVL_FLOOR_USD) continue;
    const slug = str(p.slug);
    const category = str(p.category) || "Unknown";
    const chains = (Array.isArray(p.chains) ? (p.chains as unknown[]) : [])
      .map((c) => String(c))
      .filter((c) => c !== "");
    const age = ageDaysOf(p, nowSec);
    const change7d = num(p.change_7d);
    const { multiple: peerMultipleRaw, source: peerMultipleSource, peers: peerCount, categoryMedian: peerCategoryMedian } = multipleFor(category);
    const peerMultiple = roundTo(peerMultipleRaw, 4);
    const implied = Math.round(tvl * peerMultiple);
    const { odds, bucket: oddsBucket, tier: oddsTier, cell: oddsCell } = oddsFor(age, tvl);
    const growth = roundTo(1 + (clamp(change7d ?? 0, -60, 120) / 100) * 0.25, 3);
    const expected = Math.round(implied * odds * growth);
    const base = {
      slug,
      name: str(p.name),
      category,
      chains,
      tvl_usd: Math.round(tvl),
      tvl_rank: tvlRank.get(slug) ?? 0,
      age_days: age,
      change_7d: change7d === null ? null : roundTo(change7d, 2),
      peer_multiple: peerMultiple,
      peer_multiple_source: peerMultipleSource,
      peer_count: peerCount,
      peer_category_median: peerCategoryMedian,
      implied_usd: implied,
      launch_odds: odds,
      odds_bucket: oddsBucket,
      odds_tier: oddsTier,
      odds_cell: oddsCell,
      growth_factor: growth,
      expected_usd: expected,
      url: str(p.url),
      twitter: str(p.twitter),
      description: str(p.description),
    };
    const farm = farmPlan(base);
    rows.push({
      rank: 0,
      ...base,
      implied_value_usd: implied,
      farm_plan: farm,
      farm_steps: farm.map((s) => s.action),
    });
  }

  // Rank is the gate's claim: implied value descending (slug ascending on a
  // tie), so implied_value_usd never rises as rank ascends. Expected value
  // stays on each row as a second signal; the page may sort by it.
  rows.sort((a, b) => {
    const d = b.implied_usd - a.implied_usd;
    if (d !== 0) return d;
    return a.slug.localeCompare(b.slug);
  });
  rows.forEach((r, i) => (r.rank = i + 1));

  const watchlistRows = rows.filter((r) => r.tvl_usd >= WATCHLIST_FLOOR_USD);
  const totalImplied = rows.reduce((s, r) => s + r.implied_usd, 0);
  const totalExpected = rows.reduce((s, r) => s + r.expected_usd, 0);

  const board = {
    model: MODEL,
    source: SOURCE_LABEL,
    as_of: asOf,
    universe,
    funnel: {
      protocols_in_snapshot: universe,
      record_no_token: noToken.length,
      after_exclusions: noTokenNotExcluded.length,
      with_tvl_over_zero: withTvl.length,
      rankable_tvl_over_1m: rows.length,
      watchlist_tvl_over_50m: watchlistRows.length,
    },
    calibration: {
      global_peer_multiple: roundTo(globalMultiple, 4),
      multiple_shrinkage_k: MULTIPLE_SHRINKAGE_K,
      category_peer_multiples: Object.fromEntries(
        [...categoryMultiple.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([k, v]) => [k, roundTo(v, 4)]),
      ),
      category_peer_counts: Object.fromEntries(
        [...categoryPeerCount.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([k, v]) => [k, v]),
      ),
      global_launch_odds: roundTo(globalOdds, 4),
      launch_odds_by_age_bucket: oddsByBucket,
      launch_odds_by_age_and_tvl: oddsByCell,
      launch_odds_cells: oddsCells,
      odds_shrinkage_k: ODDS_SHRINKAGE_K,
      cohort_size: cohort.length,
    },
    watchlist: {
      floor_usd: WATCHLIST_FLOOR_USD,
      count: watchlistRows.length,
      covered: watchlistRows.length,
      snapshot_total: snapshotWatchlist.length,
      snapshot_covered: rows.filter((r) => snapshotWatchlist.includes(r.slug)).length,
    },
    totals: {
      implied_usd: totalImplied,
      expected_usd: totalExpected,
    },
    rows,
  };

  const summary = {
    model: MODEL,
    source: SOURCE_LABEL,
    as_of: asOf,
    universe,
    funnel: board.funnel,
    watchlist: board.watchlist,
    totals: board.totals,
    top_10: rows.slice(0, 10).map((r) => ({
      rank: r.rank,
      name: r.name,
      category: r.category,
      tvl_usd: r.tvl_usd,
      implied_usd: r.implied_usd,
      launch_odds: r.launch_odds,
      expected_usd: r.expected_usd,
    })),
  };

  return { board, summary };
}

// The snapshot's own watchlist (the gate's coverage list), when the input
// file carries one. A live fetch has none, so the coverage check is skipped.
function loadWatchlistFromFile(path: string): string[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf-8"));
    if (parsed && typeof parsed === "object") {
      const list = (parsed as Record<string, unknown>).watchlist;
      if (Array.isArray(list)) return list.filter((s): s is string => typeof s === "string");
    }
  } catch {
    // No watchlist readable: the coverage check is skipped, not failed.
  }
  return [];
}

// Why a board is not one the gate will take, or null — the starter's
// boardIssue, so a bad board fails loudly here instead of silently at grade
// time. `watchlist` is the snapshot's own list; empty means "no check".
function boardIssue(rows: BoardRow[], watchlist: string[]): string | null {
  if (rows.length < 100 || rows.length > 4000) return `board holds ${rows.length} rows (gate wants 100-4000)`;
  const slugs = new Set(rows.map((r) => r.slug));
  const missing = watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) {
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? "" : "s"}: ${missing.slice(0, 5).join(", ")}`;
  }
  const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i]!.implied_value_usd > rows[i - 1]!.implied_value_usd) {
      return `row ${i + 1} outranks row ${i} on implied value`;
    }
  }
  if (rows.length >= 2 && rows[0]!.implied_value_usd === rows[rows.length - 1]!.implied_value_usd) {
    return `all ${rows.length} rows share the same implied value $${rows[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of rows) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
  }
  return null;
}

// ---------------------------------------------------------------- main

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const outDir = resolve(args.out ?? process.env.MAKEFUN_OUTPUT_DIR ?? "out");

  let protocols: RawProtocol[];
  let asOf = args.asOf;
  let watchlist: string[] = [];
  if (args.fetch) {
    console.log("fetching live DefiLlama protocols…");
    protocols = await fetchLiveProtocols();
    if (!asOf) asOf = new Date().toISOString().slice(0, 10);
  } else {
    const { file, mtimeMs } = resolveInputFile(args.input);
    console.log(`reading snapshot: ${file}`);
    protocols = loadProtocolsFromFile(file);
    watchlist = loadWatchlistFromFile(file);
    if (!asOf) asOf = utcDateOf(mtimeMs);
  }
  if (!Array.isArray(protocols) || protocols.length === 0) {
    fail("input holds no protocols");
  }

  const nowSec = Math.floor(Date.parse(`${asOf}T12:00:00Z`) / 1000);
  const { board, summary } = buildBoard(protocols, asOf!, nowSec, watchlist);

  // Fail loudly on a board the gate would refuse, instead of handing in
  // an invalid entry.
  const issue = boardIssue(board.rows, watchlist);
  if (issue !== null) fail(`the model wrote a board the gate refuses: ${issue}`);
  if (watchlist.length > 0) {
    console.log(`watchlist coverage: ${watchlist.length}/${watchlist.length} (snapshot list)`);
  }

  mkdirSync(outDir, { recursive: true });
  const boardPath = join(outDir, "board.json");
  const summaryPath = join(outDir, "summary.json");
  writeFileSync(boardPath, JSON.stringify(board, null, 2) + "\n", "utf-8");
  writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + "\n", "utf-8");

  // The dashboard's data: one script the page loads, no fetch, no network.
  const dataScript = `window.BOARD=${JSON.stringify(board)};\n`;
  writeFileSync(join(outDir, "data.js"), dataScript, "utf-8");

  // Copy the repository's dashboard/ and screenshots/ into the output
  // directory, so the scorer's buildDossier reads exactly what is handed in.
  const here = dirname(fileURLToPath(import.meta.url));
  const copyFiles = (from: string, to: string): string[] => {
    if (!existsSync(from)) return [];
    mkdirSync(to, { recursive: true });
    const copied: string[] = [];
    for (const name of readdirSync(from)) {
      if (name.startsWith(".")) continue;
      const path = join(from, name);
      if (!statSync(path).isFile()) continue;
      copyFileSync(path, join(to, name));
      copied.push(name);
    }
    return copied;
  };
  const dashFiles = copyFiles(join(here, "dashboard"), join(outDir, "dashboard"));
  const shots = copyFiles(join(here, "screenshots"), join(outDir, "screenshots"));
  if (shots.length < 3) {
    fail(`screenshots/ holds ${shots.length} image${shots.length === 1 ? "" : "s"}: hand in 3, the board, a detail view and a filtered view`);
  }
  const imageName = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
  for (const name of shots) {
    if (!imageName.test(name)) fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
  }

  // The dossier is written last: the scorer rebuilds it from this output
  // directory and compares bytes.
  const dossier = buildDossier(outDir, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 524288 },
    dashboard: { max_files: 400, max_bytes: 4194304 },
  });
  writeFileSync(join(outDir, "dossier.json"), dossier, "utf-8");

  // Best-effort refresh of the repository's own copies (skipped when the
  // checkout is read-only, as in the grader sandbox — never fails the run):
  // data.js beside the dashboard so the repo page renders from file://,
  // and dossier.json for the submission.
  try {
    writeFileSync(join(here, "data.js"), dataScript, "utf-8");
    writeFileSync(join(here, "dossier.json"), dossier, "utf-8");
  } catch (err) {
    console.log(`note: repository data.js/dossier.json not refreshed (${(err as Error).message})`);
  }

  console.log(`universe: ${board.universe} protocols`);
  console.log(`rankable rows: ${board.rows.length} (watchlist ${board.watchlist.count}, all covered)`);
  console.log(`total implied: $${board.totals.implied_usd.toLocaleString("en-US")}`);
  console.log(`total expected: $${board.totals.expected_usd.toLocaleString("en-US")}`);
  console.log("top 5 (by implied value):");
  for (const r of board.rows.slice(0, 5)) {
    console.log(
      `  #${r.rank} ${r.name} — implied $${r.implied_usd.toLocaleString("en-US")} (expected $${r.expected_usd.toLocaleString("en-US")} x ${(r.launch_odds * 100).toFixed(1)}% odds)`,
    );
  }
  console.log(`wrote ${boardPath}`);
  console.log(`wrote ${summaryPath}`);
  console.log(`wrote ${join(outDir, "data.js")}`);
  console.log(`wrote ${join(outDir, "dashboard")} (${dashFiles.length} files)`);
  console.log(`wrote ${join(outDir, "screenshots")} (${shots.length} images)`);
  console.log(`wrote ${join(outDir, "dossier.json")}`);
}

main().catch((err: unknown) => {
  console.error(`error: ${(err as Error).message ?? String(err)}`);
  process.exit(1);
});
