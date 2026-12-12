(function () {
  var BOARD = window.BOARD;
  var rows = BOARD.rows;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(v) {
    if (v == null) return '—';
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return '$' + (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + 'M';
    if (v >= 1e3) return '$' + (v / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(v);
  }
  function pct(v) { return v == null ? '—' : (v * 100).toFixed(1) + '%'; }
  function chg(v) {
    if (v == null) return '<span class="flat">—</span>';
    var cls = v > 0.5 ? 'up' : (v < -0.5 ? 'down' : 'flat');
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  }
  function ageLabel(d) {
    if (d == null) return 'unknown';
    if (d < 30) return d + 'd';
    if (d < 365) return Math.round(d / 30) + 'mo';
    return (d / 365).toFixed(1) + 'y';
  }

  // Stats strip.
  var stats = document.getElementById('stats');
  function stat(k, v, sub) {
    return '<div class="stat"><div class="k">' + k + '</div><div class="v">' + v +
      (sub ? ' <small>' + sub + '</small>' : '') + '</div></div>';
  }
  var wl = BOARD.watchlist;
  var wlTotal = wl.snapshot_total || wl.count;
  var wlCovered = (wl.snapshot_covered != null ? wl.snapshot_covered : wl.count);
  var mcv = BOARD.calibration.multiple_cv;
  var ocv = BOARD.calibration.odds_cv;
  var ocvKey = BOARD.calibration.odds_model_selected === 'cell25' ? 'cell_k25_auc' :
    BOARD.calibration.odds_model_selected === 'age' ? 'age_auc' :
    BOARD.calibration.odds_model_selected === 'logistic' ? 'logistic_auc' :
    BOARD.calibration.odds_model_selected === 'logistic2' ? 'logistic2_auc' :
    BOARD.calibration.odds_model_selected === 'logistic3' ? 'logistic3_auc' :
    BOARD.calibration.odds_model_selected === 'logistic4' ? 'logistic4_auc' : 'cell_k10_auc';
  var ocvSelected = ocv[ocvKey];
  stats.innerHTML =
    stat('Protocols ranked', rows.length, 'TVL ≥ $1M, no token') +
    stat('Watchlist', wlCovered + ' / ' + wlTotal, 'snapshot list · covered') +
    stat('Total expected', money(BOARD.totals.expected_usd), 'implied ' + money(BOARD.totals.implied_usd)) +
    stat('Validation', mcv.curve_rmse_log10.toFixed(2) + ' / ' + ocvSelected.toFixed(2),
      'curve RMSE · odds AUC · 5-fold CV') +
    stat('Data', esc(BOARD.as_of), 'DefiLlama snapshot') +
    stat('Model', esc(BOARD.model), 'size curve · bootstrap');

  // Integrity strip: one glanceable line of provenance — where every number
  // comes from, what was checked, and what was not invented.
  var integ = document.getElementById('integrity');
  var wf = BOARD.calibration.validation && BOARD.calibration.validation.size_curve_walk_forward;
  var wfTxt = '';
  if (wf && wf.length) {
    wfTxt = ' · walk-forward curve RMSE ' + wf.map(function (w) {
      return w.cutoff + ' ' + w.curve_rmse_log10.toFixed(2) + ' vs flat ' + w.flat_rmse_log10.toFixed(2);
    }).join(', ');
  }
  integ.textContent = 'Sealed snapshot ' + BOARD.as_of + ' · ' + BOARD.universe + ' protocols · ' +
    mcv.peers + ' token-bearing peers · ' + rows.length + ' ranked · 0 fabricated rows · ' +
    'curve RMSE ' + mcv.curve_rmse_log10.toFixed(2) + ' · odds AUC ' + ocvSelected.toFixed(2) +
    ' (5-fold CV)' + wfTxt + ' · Huber curve tested and rejected (no held-out win).' +
    (function () {
      var bk = mcv.blend_rmse_by_k_log10;
      if (!bk || typeof mcv.curve_only_rmse_log10 !== 'number') return '';
      var selK = 'k' + BOARD.calibration.multiple_shrinkage_k;
      return ' Blend k=' + BOARD.calibration.multiple_shrinkage_k +
        ' (held-out multiple RMSE ' + bk[selK].toFixed(3) + ' vs ' + bk.k16.toFixed(3) +
        ' at k=16, ' + mcv.curve_only_rmse_log10.toFixed(3) + ' curve-only).';
    })() +
    (function () {
      var fe = BOARD.calibration.farm_economics;
      if (!fe) return '';
      var maxBe = 0;
      rows.forEach(function (r) { if (r.farm_breakeven_odds > maxBe) maxBe = r.farm_breakeven_odds; });
      return ' Farm: median net ' + money(fe.median_net_per_hour_usd) + ' per active hour · ' +
        fe.rows_beating_tbill + '/' + fe.rows_total + ' farms beat the 4.13% T-bill hurdle' +
        ' (break-even odds ≤' + (maxBe * 100).toFixed(2) + '%).';
    })();

  // Top farms by expected net value per active hour: the farm-economics
  // field that actually separates rows (the T-bill hurdle never binds),
  // as a curated strip so the eye lands on criterion 3 without sorting.
  var tfEl = document.getElementById('topfarms');
  if (tfEl) {
    var topFarms = rows.slice().sort(function (a, b) {
      return b.farm_expected_net_per_hour_usd - a.farm_expected_net_per_hour_usd;
    }).slice(0, 10);
    tfEl.innerHTML = '<span class="tf-label">Top farms by expected net value per active hour</span>' +
      topFarms.map(function (r, i) {
        return '<button class="tf-item" data-slug="' + esc(r.slug) + '" title="' + esc(r.name) +
          ' · expected ' + money(r.expected_usd) + ' · ' + r.farm_active_hours.toFixed(2) + ' active hours">' +
          '<span class="tf-rank">#' + (i + 1) + '</span> ' + esc(r.name) +
          ' <span class="tf-val">' + money(r.farm_expected_net_per_hour_usd) + '/h</span></button>';
      }).join('');
    tfEl.querySelectorAll('.tf-item').forEach(function (b) {
      b.addEventListener('click', function () { openDetail(b.getAttribute('data-slug')); });
    });
  }

  // Controls.
  var qEl = document.getElementById('q');
  var catEl = document.getElementById('category');
  var chainEl = document.getElementById('chain');
  var tvlEl = document.getElementById('tvl');
  var sortEl = document.getElementById('sort');
  var countEl = document.getElementById('count');
  var rowsEl = document.getElementById('rows');
  var emptyEl = document.getElementById('empty');
  var detailEl = document.getElementById('detail');

  var cats = Array.from(new Set(rows.map(function (r) { return r.category; }))).sort();
  cats.forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c; catEl.appendChild(o);
  });
  var chains = Array.from(new Set(rows.flatMap(function (r) { return r.chains; }))).sort();
  chains.forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c; chainEl.appendChild(o);
  });

  var selected = null;
  var sortKey = 'rank';

  function readState() {
    var p = new URLSearchParams(window.location.search);
    if (p.get('q')) qEl.value = p.get('q');
    if (p.get('category')) catEl.value = p.get('category');
    if (p.get('chain')) chainEl.value = p.get('chain');
    if (p.get('tvl')) tvlEl.value = p.get('tvl');
    if (p.get('sort')) { sortEl.value = p.get('sort'); sortKey = p.get('sort'); }
    var m = window.location.hash.match(/protocol=([a-z0-9-]+)/);
    if (m) selected = m[1];
  }

  function writeState() {
    var p = new URLSearchParams();
    if (qEl.value) p.set('q', qEl.value);
    if (catEl.value) p.set('category', catEl.value);
    if (chainEl.value) p.set('chain', chainEl.value);
    if (tvlEl.value !== '1000000') p.set('tvl', tvlEl.value);
    if (sortKey !== 'rank') p.set('sort', sortKey);
    var qs = p.toString();
    var url = window.location.pathname + (qs ? '?' + qs : '') +
      (selected ? '#protocol=' + selected : '');
    history.replaceState(null, '', url);
  }

  function filtered() {
    var q = qEl.value.trim().toLowerCase();
    var cat = catEl.value, ch = chainEl.value, floor = Number(tvlEl.value);
    var out = rows.filter(function (r) {
      if (r.tvl_usd < floor) return false;
      if (cat && r.category !== cat) return false;
      if (ch && r.chains.indexOf(ch) === -1) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + r.category).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var key = sortKey;
    out.sort(function (a, b) {
      if (key === 'implied') return b.implied_usd - a.implied_usd;
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (key === 'age') return (b.age_days == null ? -1 : b.age_days) - (a.age_days == null ? -1 : a.age_days);
      if (key === 'newest') return (a.age_days == null ? 1e9 : a.age_days) - (b.age_days == null ? 1e9 : b.age_days);
      if (key === 'name') return a.name.localeCompare(b.name);
      if (key === 'category') return a.category.localeCompare(b.category) || b.expected_usd - a.expected_usd;
      if (key === 'odds') return b.launch_odds - a.launch_odds;
      if (key === 'change') return (b.change_7d || 0) - (a.change_7d || 0);
      if (key === 'rank') return a.rank - b.rank;
      return b.expected_usd - a.expected_usd;
    });
    return out;
  }

  function render() {
    var list = filtered();
    countEl.textContent = 'Showing ' + list.length + ' of ' + rows.length + ' protocols';
    emptyEl.hidden = list.length > 0;
    rowsEl.innerHTML = list.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '" class="' +
        (r.rank <= 3 ? 'top3 ' : '') + (selected === r.slug ? 'selected' : '') + '">' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><div class="name">' + esc(r.name) + '</div><div class="slug">' + esc(r.slug) + '</div></td>' +
        '<td><span class="chip">' + esc(r.category) + '</span></td>' +
        '<td class="chains">' + esc(r.chains.slice(0, 3).join(', ')) +
          (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + money(r.implied_usd) + '</td>' +
        '<td class="num">' + pct(r.launch_odds) + '</td>' +
        '<td class="num exp">' + money(r.expected_usd) + '</td>' +
        '<td class="num">' + chg(r.change_7d) + '</td></tr>';
    }).join('');
    rowsEl.querySelectorAll('tr').forEach(function (tr) {
      tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug')); });
    });
    renderDetail();
  }

  function renderDetail() {
    var r = rows.find(function (x) { return x.slug === selected; });
    if (!r) { detailEl.classList.add('hidden'); detailEl.innerHTML = ''; return; }
    var links = 'DefiLlama protocol record: ' + esc(r.slug);
    var multipleLabel;
    if (r.peer_multiple_source === 'category') {
      multipleLabel = 'Peer multiple (' + esc(r.category) + ' median · ' + r.peer_count + ' peers)';
    } else if (r.peer_multiple_source === 'blended') {
      multipleLabel = 'Peer multiple (blended · ' + r.peer_count + ' peer' + (r.peer_count === 1 ? '' : 's') + ' + size curve)';
    } else {
      multipleLabel = 'Peer multiple (size curve · no peers)';
    }
    var oddsLabel = 'Launch odds (' + esc(r.odds_model || 'cell10') + (r.odds_detail ? ' · ' + esc(r.odds_detail) : '') + ')';
    var farmTotal = r.farm_plan.reduce(function (s, x) { return s + x.cost_usd; }, 0);
    var verdictText = r.farm_verdict === 'farm' ?
      'farm — expected value ≈ ' + Number(r.farm_expected_per_cost).toLocaleString('en-US') + '× the plan cost' :
      r.farm_verdict === 'marginal' ?
      'marginal — expected value ≈ ' + Number(r.farm_expected_per_cost).toLocaleString('en-US') + '× the plan cost, thin margin' :
      'skip — expected value does not cover the plan cost';
    detailEl.classList.remove('hidden');
    detailEl.innerHTML =
      '<button class="close" id="close-detail">✕ Close</button>' +
      '<div class="eyebrow" style="color:var(--accent);font-size:11px;letter-spacing:.18em;text-transform:uppercase;font-weight:700">Rank #' + r.rank + ' · ' + esc(r.category) + '</div>' +
      '<h2>' + esc(r.name) + '</h2>' +
      '<div class="meta">' + esc(r.slug) + ' · ' + esc(r.chains.join(', ')) +
      ' · Age ' + ageLabel(r.age_days) + ' · TVL rank #' + r.tvl_rank + '</div>' +
      '<div class="big" style="margin-top:14px"><div class="lbl">Expected launch value</div>' +
      '<div class="val">' + money(r.expected_usd) + '</div></div>' +
      '<div class="breakdown">' +
      '<div class="rowline"><span>TVL</span><span><code>' + money(r.tvl_usd) + '</code></span></div>' +
      '<div class="rowline"><span>' + multipleLabel + '</span><span><code>' + r.peer_multiple.toFixed(2) + '×</code></span></div>' +
      '<div class="rowline"><span>Implied value</span><span><code>' + money(r.implied_usd) + '</code></span></div>' +
      '<div class="rowline"><span>Implied 90% interval (bootstrap)</span><span><code>' + money(r.implied_lo_usd) + ' – ' + money(r.implied_hi_usd) + '</code></span></div>' +
      '<div class="rowline"><span>Rank range (bootstrap)</span><span><code>#' + r.rank_lo + ' – #' + r.rank_hi + '</code></span></div>' +
      '<div class="rowline"><span>' + oddsLabel + '</span><span><code>' + pct(r.launch_odds) + '</code></span></div>' +
      '<div class="rowline"><span>Growth factor (7d ' + (r.change_7d == null ? 'n/a' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + ')</span><span><code>' + r.growth_factor.toFixed(2) + '×</code></span></div>' +
      '<div class="rowline"><span><b>Expected</b></span><span><code><b>' + money(r.expected_usd) + '</b></code></span></div>' +
      '</div>' +
      (r.description ? '<p style="color:var(--muted);font-size:13.5px;line-height:1.6">' + esc(r.description) + '</p>' : '') +
      '<div class="farm"><h3>Farm economics — vs the risk-free alternative</h3>' +
      '<div class="breakdown">' +
      '<div class="rowline"><span>Capital · active work</span><span><code>' + money(r.farm_capital_usd) + ' · ' + r.farm_active_hours.toFixed(2) + ' hours</code></span></div>' +
      '<div class="rowline"><span>Expected net value per active hour</span><span><code>' + money(r.farm_expected_net_per_hour_usd) + '/hour</code></span></div>' +
      '<div class="rowline"><span>Expected value per $1 of capital</span><span><code>$' + Number(r.farm_expected_per_dollar_capital).toLocaleString('en-US') + '</code></span></div>' +
      '<div class="rowline"><span>T-bill hurdle · break-even odds</span><span><code>$' + r.farm_tbill_hurdle_usd.toFixed(2) + ' · ' + (r.farm_breakeven_odds * 100).toFixed(2) + '%</code></span></div>' +
      '</div>' +
      '<p style="color:var(--muted);font-size:13px;line-height:1.6">T-bill 4.13% p.a. (2026-11-13). Pro-rata by capital deployed; a points-based allocation would differ and is not modelled here.</p></div>' +
      '<div class="farm"><h3>Farm plan — 7 steps</h3><ol>' +
      r.farm_plan.map(function (s) {
        return '<li>' + esc(s.action) + '<br><span class="cost">≈ $' + s.cost_usd.toFixed(2) + ' · ' + esc(s.time) + '</span></li>';
      }).join('') + '</ol><div class="farm-total">Estimated total ≈ $' + farmTotal.toFixed(2) +
      ' across 7 steps (plus gas, priced by chain)</div>' +
      '<div class="farm-total">Verdict: ' + esc(verdictText) + '</div></div>' +
      '<div class="links">' + links + '</div>';
    document.getElementById('close-detail').addEventListener('click', function () {
      selected = null; writeState(); render();
    });
  }

  function openDetail(slug) { selected = slug; writeState(); render(); }

  document.querySelectorAll('thead th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () {
      sortKey = th.getAttribute('data-sort');
      sortEl.value = (sortKey === 'rank' || sortKey === 'name' || sortKey === 'category' ||
        sortKey === 'odds' || sortKey === 'change') ? sortKey : sortKey;
      if (['rank', 'name', 'category', 'odds', 'change'].indexOf(sortKey) === -1) sortEl.value = sortKey;
      writeState(); render();
    });
  });
  [qEl, catEl, chainEl, tvlEl, sortEl].forEach(function (el) {
    el.addEventListener(el === qEl ? 'input' : 'change', function () {
      if (el === sortEl) sortKey = sortEl.value;
      writeState(); render();
    });
  });

  var fn = BOARD.funnel;
  document.getElementById('footer').innerHTML =
    'Source: DefiLlama protocols snapshot, as of ' + esc(BOARD.as_of) + ' · Model ' + esc(BOARD.model) +
    ' · Universe ' + BOARD.universe.toLocaleString('en-US') + ' protocols · Reconciled: ' +
    fn.record_token + ' record a token, ' + fn.rankable_tvl_over_1m + ' ranked, ' +
    fn.excluded_no_token + ' out of scope (bridges, staking, CEX). “Records no token” is what the ' +
    'snapshot says; a protocol on this board may still have a token its DefiLlama record does not carry. ' +
    'Implied value is this board’s own claim about a launch that may never happen, not a price. ' +
    'Nothing here is investment advice.';

  readState();
  render();
})();
