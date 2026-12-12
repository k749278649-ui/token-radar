(function () {
  var BOARD = window.BOARD, rows = BOARD.rows, CAL = BOARD.calibration;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function money(v) {
    if (v == null || !isFinite(v)) return '—';
    var neg = v < 0; v = Math.abs(v);
    var s = v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B'
      : v >= 1e6 ? '$' + (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + 'M'
      : v >= 1e3 ? '$' + (v / 1e3).toFixed(1) + 'K' : '$' + Math.round(v);
    return neg ? '-' + s : s;
  }
  function pct(v, d) { return v == null ? '—' : (v * 100).toFixed(d == null ? 1 : d) + '%'; }
  function band(o) { return o >= 0.6 ? 'high' : o >= 0.35 ? 'medium' : 'low'; }
  function ageLabel(d) {
    if (d == null) return 'unknown';
    return d < 365 ? Math.round(d / 30) + 'mo' : (d / 365).toFixed(1) + 'y';
  }
  function chg(v) {
    if (v == null) return '<span class="flat">—</span>';
    var cls = v > 0.5 ? 'up' : v < -0.5 ? 'down' : 'flat';
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + v.toFixed(1) + '%</span>';
  }

  // ---------- funnel + stats ----------
  var fn = BOARD.funnel, wl = BOARD.watchlist;
  $('model-name').textContent = BOARD.model;
  $('funnel').innerHTML =
    '<span class="step"><b>' + fn.protocols_in_snapshot + '</b> snapshot</span><span class="arrow">→</span>' +
    '<span class="step"><b>' + fn.record_no_token + '</b> record no token</span><span class="arrow">→</span>' +
    '<span class="step"><b>' + fn.rankable_tvl_over_1m + '</b> ranked (TVL ≥ $1M)</span><span class="arrow">→</span>' +
    '<span class="step"><b>' + fn.watchlist_tvl_over_50m + '</b> watchlist</span>' +
    '<span class="note">' + (wl.snapshot_covered != null ? wl.snapshot_covered : wl.count) + '/' +
    (wl.snapshot_total || wl.count) + ' snapshot watchlist covered · ' + fn.record_token +
    ' record a token · ' + fn.excluded_no_token + ' out of scope · 0 fabricated rows</span>';
  var fe = CAL.farm_economics, mcv = CAL.multiple_cv;
  function stat(k, v, sub) {
    return '<div class="stat"><div class="k">' + k + '</div><div class="v">' + v +
      (sub ? ' <small>' + sub + '</small>' : '') + '</div></div>';
  }
  $('stats').innerHTML =
    stat('Total implied', money(BOARD.totals.implied_usd), 'expected ' + money(BOARD.totals.expected_usd)) +
    stat('Peer curve RMSE', mcv.blend_rmse_by_k_log10.k8.toFixed(3),
      'blend k=8 · size-only ' + mcv.blend_size_only_rmse_by_k_log10.k8.toFixed(3)) +
    stat('Propensity AUC', CAL.odds_cv.logistic4_auc.toFixed(3), '5-fold CV · Brier ' + CAL.odds_calibration.brier.toFixed(3)) +
    stat('Farm scenarios', fe.verdict_counts.priority + ' priority',
      fe.verdict_counts.farm + ' farm · ' + fe.verdict_counts.watch + ' watch · ' + fe.verdict_counts.skip + ' skip');

  // Top farms by scenario net/hour (bounded economics, not pro-rata).
  var topFarms = rows.slice().sort(function (a, b) {
    return b.farm_scenario_net_per_hour_usd - a.farm_scenario_net_per_hour_usd;
  }).slice(0, 6);
  $('topfarms').innerHTML = '<span class="tf-label">Top farms · scenario net / active hour (10% pool, √capture)</span>' +
    topFarms.map(function (r, i) {
      return '<button class="tf-item" data-slug="' + esc(r.slug) + '"><span class="tf-rank">#' + (i + 1) +
        '</span> ' + esc(r.name) + ' <span class="tf-val">' + money(r.farm_scenario_net_per_hour_usd) + '/h</span></button>';
    }).join('');

  // ---------- opportunity map ----------
  (function oppMap() {
    var W = 760, H = 208, L = 54, R = 14, T = 12, B = 34;
    var pts = rows.filter(function (r) { return r.age_days != null; });
    var xMax = 6, yMin = 5.5, yMax = 9.2;
    var X = function (yr) { return L + Math.min(yr, xMax) / xMax * (W - L - R); };
    var Y = function (imp) {
      var ly = Math.max(yMin, Math.min(yMax, Math.log10(imp)));
      return T + (yMax - ly) / (yMax - yMin) * (H - T - B);
    };
    var col = { high: '#34d399', medium: '#f5b942', low: '#5b6b85' };
    var out = ['<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Opportunity map">'];
    [6, 7, 8, 9].forEach(function (ly) {
      var y = Y(Math.pow(10, ly));
      out.push('<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/>',
        '<text x="6" y="' + (y + 4) + '">' + money(Math.pow(10, ly)) + '</text>');
    });
    [0, 1, 2, 3, 4, 5, 6].forEach(function (yr) {
      out.push('<text x="' + (X(yr) - 8) + '" y="' + (H - 12) + '">' + yr + 'y</text>');
    });
    out.push('<text x="' + (W / 2 - 90) + '" y="' + (H - 1) + '">years without a token →</text>');
    pts.slice().sort(function (a, b) { return a.implied_usd - b.implied_usd; }).forEach(function (r) {
      var rad = 2.5 + Math.max(0, Math.log10(r.tvl_usd) - 6) * 2.2;
      out.push('<circle cx="' + X(r.age_days / 365).toFixed(1) + '" cy="' + Y(r.implied_usd).toFixed(1) +
        '" r="' + rad.toFixed(1) + '" fill="' + col[band(r.launch_odds)] + '" fill-opacity="0.55">' +
        '<title>' + esc(r.name) + ' · ' + money(r.implied_usd) + ' · ' + pct(r.launch_odds, 0) + '</title></circle>');
    });
    rows.slice(0, 5).forEach(function (r, i) {
      if (r.age_days == null) return;
      out.push('<text x="' + (X(r.age_days / 365) + [-64, 12, 12, 10, 10][i]) + '" y="' + (Y(r.implied_usd) + [-12, 26, -16, -8, -8][i]) +
        '" fill="#e6edf7">' + esc(r.name.split(' ')[0]) + ' ' + money(r.implied_usd) + '</text>');
    });
    out.push('</svg>');
    $('oppmap').innerHTML = out.join('');
  })();

  // ---------- state ----------
  var qEl = $('q'), catEl = $('category'), chainEl = $('chain'), tvlEl = $('tvl'),
    verdictEl = $('verdict'), sortEl = $('sort'), oddsEl = $('min-odds'), impEl = $('min-implied'),
    shortEl = $('shortlist-only');
  Array.from(new Set(rows.map(function (r) { return r.category; }))).sort().forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c; catEl.appendChild(o);
  });
  Array.from(new Set(rows.flatMap(function (r) { return r.chains; }))).sort().forEach(function (c) {
    var o = document.createElement('option'); o.value = c; o.textContent = c; chainEl.appendChild(o);
  });
  var selected = null, sortKey = 'rank', view = 'board';
  var compareSet = [], shortSet = new Set();
  var IMP_STEPS = [0, 1e6, 3e6, 1e7, 3e7, 1e8, 3e8, 6e8, 1e9];

  function readState() {
    var p = new URLSearchParams(location.search);
    if (p.get('view')) view = p.get('view');
    if (p.get('q')) qEl.value = p.get('q');
    if (p.get('category')) catEl.value = p.get('category');
    if (p.get('chain')) chainEl.value = p.get('chain');
    if (p.get('tvl')) tvlEl.value = p.get('tvl');
    if (p.get('verdict')) verdictEl.value = p.get('verdict');
    if (p.get('sort')) { sortEl.value = p.get('sort'); sortKey = p.get('sort'); }
    if (p.get('odds')) oddsEl.value = p.get('odds');
    if (p.get('imp')) impEl.value = p.get('imp');
    if (p.get('stars')) p.get('stars').split(',').filter(Boolean).forEach(function (s) { shortSet.add(s); });
    if (p.get('compare')) compareSet = p.get('compare').split(',').filter(Boolean).slice(0, 3);
    if (p.get('budget')) $('budget').value = p.get('budget');
    if (p.get('hours')) $('hours').value = p.get('hours');
    if (p.get('risk')) $('risk').value = p.get('risk');
    if (p.get('pool')) $('pool').value = p.get('pool');
    if (p.get('detail') === 'full') document.body.classList.add('detail-full');
    var m = location.hash.match(/protocol=([a-z0-9-]+)/);
    if (m) selected = m[1];
  }
  function writeState() {
    var p = new URLSearchParams();
    if (view !== 'board') p.set('view', view);
    if (qEl.value) p.set('q', qEl.value);
    if (catEl.value) p.set('category', catEl.value);
    if (chainEl.value) p.set('chain', chainEl.value);
    if (tvlEl.value !== '1000000') p.set('tvl', tvlEl.value);
    if (verdictEl.value) p.set('verdict', verdictEl.value);
    if (sortKey !== 'rank') p.set('sort', sortKey);
    if (Number(oddsEl.value) > 0) p.set('odds', oddsEl.value);
    if (Number(impEl.value) > 0) p.set('imp', impEl.value);
    if (shortSet.size) p.set('stars', Array.from(shortSet).join(','));
    if (compareSet.length) p.set('compare', compareSet.join(','));
    if (view === 'planner') {
      p.set('budget', $('budget').value); p.set('hours', $('hours').value);
      p.set('risk', $('risk').value); p.set('pool', $('pool').value);
    }
    var qs = p.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') +
      (selected ? '#protocol=' + selected : ''));
  }
  function setView(v) {
    view = v;
    ['board', 'planner', 'method'].forEach(function (x) {
      $('view-' + x).hidden = x !== v;
    });
    document.querySelectorAll('.tab[data-view]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === v);
    });
    writeState();
    if (v === 'planner') runPlanner();
  }
  document.querySelectorAll('.tab[data-view]').forEach(function (b) {
    b.addEventListener('click', function () { setView(b.getAttribute('data-view')); });
  });

  // ---------- board ----------
  function filtered() {
    var q = qEl.value.trim().toLowerCase(), floor = Number(tvlEl.value);
    var minOdds = Number(oddsEl.value) / 100, minImp = IMP_STEPS[Number(impEl.value)] || 0;
    var out = rows.filter(function (r) {
      if (r.tvl_usd < floor || r.launch_odds < minOdds || r.implied_usd < minImp) return false;
      if (catEl.value && r.category !== catEl.value) return false;
      if (chainEl.value && r.chains.indexOf(chainEl.value) === -1) return false;
      if (verdictEl.value && r.farm_verdict !== verdictEl.value) return false;
      if (shortEl.checked && !shortSet.has(r.slug)) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + r.category).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var key = sortKey;
    out.sort(function (a, b) {
      if (key === 'implied') return b.implied_usd - a.implied_usd;
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (key === 'scenario') return b.farm_scenario_net_per_hour_usd - a.farm_scenario_net_per_hour_usd;
      if (key === 'age') return (b.age_days == null ? -1 : b.age_days) - (a.age_days == null ? -1 : a.age_days);
      if (key === 'newest') return (a.age_days == null ? 1e9 : a.age_days) - (b.age_days == null ? 1e9 : b.age_days);
      if (key === 'name') return a.name.localeCompare(b.name);
      if (key === 'category') return a.category.localeCompare(b.category) || a.rank - b.rank;
      if (key === 'odds') return b.launch_odds - a.launch_odds;
      if (key === 'change') return (b.change_7d || 0) - (a.change_7d || 0);
      if (key === 'rank') return a.rank - b.rank;
      return b.expected_usd - a.expected_usd;
    });
    return out;
  }
  function renderCompare() {
    var el = $('compare');
    var picks = compareSet.map(function (s) { return rows.find(function (r) { return r.slug === s; }); })
      .filter(Boolean);
    if (!picks.length) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    var fields = [
      ['Rank', function (r) { return '#' + r.rank + ' (range #' + r.rank_lo + '–#' + r.rank_hi + ')'; }],
      ['TVL · age', function (r) { return money(r.tvl_usd) + ' · ' + ageLabel(r.age_days); }],
      ['Implied (90% interval)', function (r) { return money(r.implied_usd) + ' (' + money(r.implied_lo_usd) + '–' + money(r.implied_hi_usd) + ')'; }],
      ['Peer multiple · peers', function (r) { return r.peer_multiple.toFixed(2) + '× · ' + r.peer_count; }],
      ['Propensity', function (r) { return pct(r.launch_odds) + ' ' + band(r.launch_odds); }],
      ['Expected', function (r) { return money(r.expected_usd); }],
      ['Scenario reward 5/10/20%', function (r) { return money(r.farm_scenario_reward_5pct_usd) + ' / ' + money(r.farm_scenario_reward_10pct_usd) + ' / ' + money(r.farm_scenario_reward_20pct_usd); }],
      ['Scenario net / hour', function (r) { return money(r.farm_scenario_net_per_hour_usd) + '/h'; }],
      ['Linear downside net', function (r) { return money(r.farm_linear_downside_net_usd); }],
      ['Verdict', function (r) { return r.farm_verdict; }]
    ];
    el.innerHTML = '<b>Compare</b> <span class="note">(' + picks.length + '/3 — tick ⇄ on rows)</span>' +
      '<table><thead><tr><th></th>' + picks.map(function (r) {
        return '<th>' + esc(r.name) + '</th>';
      }).join('') + '</tr></thead><tbody>' + fields.map(function (f) {
        return '<tr><td>' + f[0] + '</td>' + picks.map(function (r) {
          return '<td>' + esc(f[1](r)) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table>';
  }
  function render() {
    $('odds-val').textContent = oddsEl.value + '%';
    $('imp-val').textContent = money(IMP_STEPS[Number(impEl.value)] || 0);
    var list = filtered();
    $('count').textContent = 'Showing ' + list.length + ' of ' + rows.length + ' protocols';
    $('empty').hidden = list.length > 0;
    $('rows').innerHTML = list.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '" class="' + (r.rank <= 3 ? 'top3 ' : '') +
        (selected === r.slug ? 'selected' : '') + '">' +
        '<td><input type="checkbox" class="cmp" data-slug="' + esc(r.slug) + '"' +
        (compareSet.indexOf(r.slug) !== -1 ? ' checked' : '') + ' aria-label="Compare ' + esc(r.name) + '"></td>' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><span class="name">' + esc(r.name) + '</span> <span class="slug">' + esc(r.slug) + '</span></td>' +
        '<td><span class="chip">' + esc(r.category) + '</span></td>' +
        '<td class="num">' + money(r.tvl_usd) + '</td>' +
        '<td class="num">' + money(r.implied_usd) + '<br><span class="interval">' +
        money(r.implied_lo_usd) + '–' + money(r.implied_hi_usd) + '</span></td>' +
        '<td class="num">' + pct(r.launch_odds, 0) + ' <span class="band ' + band(r.launch_odds) + '">' +
        band(r.launch_odds) + '</span></td>' +
        '<td class="num exp">' + money(r.expected_usd) + '</td>' +
        '<td class="num">' + money(r.farm_scenario_net_per_hour_usd) + '/h</td>' +
        '<td><span class="verdict ' + r.farm_verdict + '">' + r.farm_verdict + '</span></td>' +
        '<td class="num">' + chg(r.change_7d) + '</td>' +
        '<td><button class="star' + (shortSet.has(r.slug) ? ' on' : '') + '" data-slug="' + esc(r.slug) +
        '" aria-label="Shortlist ' + esc(r.name) + '">★</button></td></tr>';
    }).join('');
    $('rows').querySelectorAll('tr').forEach(function (tr) {
      tr.addEventListener('click', function (e) {
        if (e.target.classList.contains('cmp') || e.target.classList.contains('star')) return;
        openDetail(tr.getAttribute('data-slug'));
      });
    });
    $('rows').querySelectorAll('.cmp').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var slug = cb.getAttribute('data-slug');
        if (cb.checked) {
          if (compareSet.length >= 3) compareSet.shift();
          compareSet.push(slug);
        } else compareSet = compareSet.filter(function (s) { return s !== slug; });
        writeState(); render();
      });
    });
    $('rows').querySelectorAll('.star').forEach(function (b) {
      b.addEventListener('click', function () {
        var slug = b.getAttribute('data-slug');
        if (shortSet.has(slug)) shortSet.delete(slug); else shortSet.add(slug);
        writeState(); render();
      });
    });
    renderCompare();
    renderDetail();
  }

  function renderDetail() {
    var el = $('detail');
    var r = rows.find(function (x) { return x.slug === selected; });
    if (!r) { el.classList.add('hidden'); el.innerHTML = ''; document.querySelector('.layout').classList.remove('detail-open'); return; }
    var multipleLabel = r.peer_multiple_source === 'category'
      ? 'Peer multiple (' + esc(r.category) + ' median · ' + r.peer_count + ' peers)'
      : r.peer_multiple_source === 'blended'
        ? 'Peer multiple (blended · ' + r.peer_count + ' peer' + (r.peer_count === 1 ? '' : 's') + ' + hinge-age curve)'
        : 'Peer multiple (hinge-age curve · no peers)';
    function line(k, v) {
      return '<div class="rowline"><span>' + k + '</span><span><code>' + v + '</code></span></div>';
    }
    el.classList.remove('hidden');
    document.querySelector('.layout').classList.add('detail-open');
    el.innerHTML =
      '<button class="close" id="close-detail">✕ Close</button>' +
      '<div class="eyebrow">Rank #' + r.rank + ' · ' + esc(r.category) + ' · ' + r.farm_verdict + '</div>' +
      '<h2>' + esc(r.name) + '</h2>' +
      '<div class="meta">' + esc(r.slug) + ' · ' + esc(r.chains.join(', ')) + ' · Age ' +
      ageLabel(r.age_days) + ' · TVL rank #' + r.tvl_rank + '</div>' +
      '<div class="big"><div class="lbl">Expected launch value</div><div class="val">' +
      money(r.expected_usd) + '</div></div><div class="breakdown">' +
      line('TVL', money(r.tvl_usd)) +
      line(multipleLabel, r.peer_multiple.toFixed(3) + '× (curve ' + r.peer_curve_multiple.toFixed(3) + '×)') +
      line('Implied value', money(r.implied_usd)) +
      line('Implied 90% interval (bootstrap)', money(r.implied_lo_usd) + ' – ' + money(r.implied_hi_usd)) +
      line('Rank range (bootstrap)', '#' + r.rank_lo + ' – #' + r.rank_hi) +
      line('Launch propensity (' + esc(r.odds_model) + ' · ' + esc(r.odds_detail) + ')',
        pct(r.launch_odds) + ' ' + band(r.launch_odds) + ' (lifetime)') +
      line('Growth factor (7d ' + (r.change_7d == null ? 'n/a' :
        (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + ')', r.growth_factor.toFixed(2) + '×') +
      line('<b>Expected</b>', '<b>' + money(r.expected_usd) + '</b>') + '</div>' +
      (r.description ? '<p class="note">' + esc(r.description) + '</p>' : '') +
      '<div class="farm"><h3>Farm scenario — bounded allocation, not pro-rata</h3><div class="breakdown">' +
      line('Capital · active work', money(r.farm_capital_usd) + ' · ' + r.farm_active_hours.toFixed(2) + ' hours') +
      line('Scenario reward @ 5% / 10% / 20% pool',
        money(r.farm_scenario_reward_5pct_usd) + ' / ' + money(r.farm_scenario_reward_10pct_usd) +
        ' / ' + money(r.farm_scenario_reward_20pct_usd)) +
      line('Scenario net (10%) · per hour',
        money(r.farm_scenario_net_10pct_usd) + ' · ' + money(r.farm_scenario_net_per_hour_usd) + '/hour') +
      line('Linear capital-share downside net', money(r.farm_linear_downside_net_usd)) +
      line('Plan cost · T-bill hurdle · break-even propensity',
        money(r.farm_total_cost_usd) + ' · $' + r.farm_tbill_hurdle_usd.toFixed(2) + ' · ' + pct(r.farm_breakeven_odds)) +
      '</div><p class="note">Reward = expected × pool share × √(capital ÷ TVL). The √ capture ' +
      'share is an explicit assumption; the linear downside shows what a strict capital-pro-rata ' +
      'allocation would pay. Scenario, not forecast.</p></div>' +
      '<div class="farm"><h3>Farm plan — 7 steps</h3><ol>' +
      r.farm_plan.map(function (s) {
        return '<li>' + esc(s.action) + '<br><span class="cost">≈ $' + s.cost_usd.toFixed(2) +
          ' · ' + esc(s.time) + '</span></li>';
      }).join('') + '</ol><div class="farm-total">Estimated total ≈ $' +
      r.farm_total_cost_usd.toFixed(2) + ' across 7 steps (capital tranches + gas by chain). ' +
      'Verdict: <b>' + r.farm_verdict + '</b> — scenario net/hour, propensity and interval width.</div></div>';
    $('close-detail').addEventListener('click', function () {
      selected = null; writeState(); render();
    });
  }
  function openDetail(slug) { selected = slug; writeState(); render(); }
  document.querySelectorAll('.tf-item').forEach(function (b) {
    b.addEventListener('click', function () { openDetail(b.getAttribute('data-slug')); });
  });
  document.querySelectorAll('thead th[data-sort]').forEach(function (th) {
    th.addEventListener('click', function () {
      sortKey = th.getAttribute('data-sort');
      if (['rank', 'scenario', 'expected', 'implied', 'tvl', 'odds', 'age'].indexOf(sortKey) !== -1) {
        sortEl.value = sortKey;
      }
      writeState(); render();
    });
  });
  [qEl, catEl, chainEl, tvlEl, verdictEl, sortEl, oddsEl, impEl, shortEl].forEach(function (el) {
    el.addEventListener(el === qEl || el === oddsEl || el === impEl ? 'input' : 'change', function () {
      if (el === sortEl) sortKey = sortEl.value;
      writeState(); render();
    });
  });
  $('export').addEventListener('click', function () {
    var list = filtered();
    var head = 'rank,name,slug,category,tvl_usd,implied_usd,implied_lo_usd,implied_hi_usd,' +
      'launch_propensity,expected_usd,scenario_net_per_hour_usd,verdict\n';
    var body = list.map(function (r) {
      return [r.rank, '"' + r.name.replace(/"/g, '""') + '"', r.slug, '"' + r.category + '"',
        r.tvl_usd, r.implied_usd, r.implied_lo_usd, r.implied_hi_usd, r.launch_odds,
        r.expected_usd, r.farm_scenario_net_per_hour_usd, r.farm_verdict].join(',');
    }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([head + body], { type: 'text/csv' }));
    a.download = 'token-radar-' + list.length + '-rows.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // ---------- planner ----------
  function runPlanner() {
    var budget = Math.max(100, Number($('budget').value) || 2000);
    var hoursCap = Math.max(1, Number($('hours').value) || 20);
    var risk = $('risk').value, pool = Number($('pool').value);
    var caps = { conservative: { pos: 0.15, cat: 0.25, chain: 0.4 },
      balanced: { pos: 0.25, cat: 0.35, chain: 0.5 },
      aggressive: { pos: 0.4, cat: 0.5, chain: 0.7 } }[risk];
    var ticket = Math.min(Math.max(budget / 8, 50), budget * caps.pos, 1000);
    var cand = rows.filter(function (r) { return r.farm_verdict !== 'skip'; })
      .sort(function (a, b) { return b.farm_scenario_net_per_hour_usd - a.farm_scenario_net_per_hour_usd; });
    var plan = [], spent = 0, hours = 0, byCat = {}, byChain = {};
    cand.forEach(function (r) {
      if (spent + 50 > budget || hours + r.farm_active_hours > hoursCap) return;
      var cap = Math.min(ticket, budget - spent,
        budget * caps.cat - (byCat[r.category] || 0),
        budget * caps.chain - (byChain[r.chains[0]] || 0));
      if (cap < 50) return;
      cap = Math.round(cap);
      // Reward scales with sqrt(capital): rescale the row's 10%-pool
      // scenario to this ticket and pool share.
      var reward = r.farm_scenario_reward_10pct_usd * (pool / 0.1) *
        Math.sqrt(cap / r.farm_capital_usd);
      var linear = r.farm_linear_downside_reward_usd * (pool / 0.1) * (cap / r.farm_capital_usd);
      var cost = cap + (r.farm_total_cost_usd - r.farm_capital_usd);
      plan.push({ r: r, cap: cap, hours: r.farm_active_hours, reward: reward,
        linearNet: linear - cost, netHour: (reward - cost) / r.farm_active_hours });
      spent += cap; hours += r.farm_active_hours;
      byCat[r.category] = (byCat[r.category] || 0) + cap;
      byChain[r.chains[0]] = (byChain[r.chains[0]] || 0) + cap;
    });
    var totReward = plan.reduce(function (s, x) { return s + x.reward; }, 0);
    var totLinear = plan.reduce(function (s, x) { return s + x.linearNet; }, 0);
    $('plan-summary').innerHTML =
      stat('Positions', plan.length, 'of ' + cand.length + ' non-skip rows') +
      stat('Capital deployed', money(spent), 'of ' + money(budget) + ' budget') +
      stat('Active hours', hours.toFixed(1), 'of ' + hoursCap + ' available') +
      stat('Scenario reward', money(totReward), pct(pool, 0) + ' pool · √capture') +
      stat('Linear downside net', money(totLinear), 'strict capital pro-rata');
    $('plan-rows').innerHTML = plan.map(function (x, i) {
      return '<tr data-slug="' + esc(x.r.slug) + '"><td class="rank">' + (i + 1) + '</td>' +
        '<td><span class="name">' + esc(x.r.name) + '</span> <span class="slug">#' + x.r.rank + '</span></td>' +
        '<td>' + esc(x.r.category) + ' · ' + esc(x.r.chains[0] || '—') + '</td>' +
        '<td class="num">' + money(x.cap) + '</td><td class="num">' + x.hours.toFixed(2) + '</td>' +
        '<td class="num exp">' + money(x.reward) + '</td>' +
        '<td class="num">' + money(x.linearNet) + '</td>' +
        '<td class="num">' + money(x.netHour) + '/h</td>' +
        '<td><span class="verdict ' + x.r.farm_verdict + '">' + x.r.farm_verdict + '</span></td></tr>';
    }).join('');
    $('plan-note').textContent = 'Allocation sums to ' + money(spent) + ' capital and ' +
      hours.toFixed(2) + ' active hours. Caps: position ' + pct(caps.pos, 0) + ', category ' +
      pct(caps.cat, 0) + ', chain ' + pct(caps.chain, 0) + ' of budget (' + risk + '). ' +
      'Next action for each position is step 1 of its farm plan — verify official terms before depositing.';
    $('plan-rows').querySelectorAll('tr').forEach(function (tr) {
      tr.addEventListener('click', function () {
        setView('board'); openDetail(tr.getAttribute('data-slug'));
      });
    });
    writeState();
  }
  $('plan-run').addEventListener('click', runPlanner);
  ['budget', 'hours', 'risk', 'pool'].forEach(function (id) {
    $(id).addEventListener('change', runPlanner);
  });

  // ---------- method charts ----------
  (function peerChart() {
    var W = 640, H = 300, L = 46, R = 12, T = 10, B = 36;
    var pts = CAL.peer_points, coef = CAL.peer_curve.coefficients;
    var medAge = CAL.peer_curve.median_peer_age_years;
    var X = function (v) { return L + (v - 6) / 3.6 * (W - L - R); };
    var Y = function (v) { return T + (0.85 - v) / 2.2 * (H - T - B); };
    function curve(age, dash, color) {
      var d = '';
      for (var i = 0; i <= 36; i++) {
        var lt = 6 + i * 0.1;
        var ly = coef[0] + coef[1] * (lt - 8) + coef[2] * Math.max(0, age - 1) +
          coef[3] * Math.max(0, age - 2);
        d += (i === 0 ? 'M' : 'L') + X(lt).toFixed(1) + ',' + Y(Math.max(-1.35, Math.min(0.85, ly))).toFixed(1);
      }
      return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2"' +
        (dash ? ' stroke-dasharray="5,4"' : '') + '/>';
    }
    var out = ['<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Peer curve">'];
    [6, 7, 8, 9].forEach(function (lt) {
      out.push('<line class="grid" x1="' + X(lt) + '" x2="' + X(lt) + '" y1="' + T + '" y2="' + (H - B) + '"/>',
        '<text x="' + (X(lt) - 14) + '" y="' + (H - 14) + '">' + money(Math.pow(10, lt)) + '</text>');
    });
    [[0.7, '5×'], [0, '1×'], [-0.7, '0.2×'], [-1.3, '0.05×']].forEach(function (g) {
      out.push('<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(g[0]) + '" y2="' + Y(g[0]) + '"/>',
        '<text x="8" y="' + (Y(g[0]) + 4) + '">' + g[1] + '</text>');
    });
    pts.forEach(function (p) {
      out.push('<circle cx="' + X(p.log10_tvl).toFixed(1) + '" cy="' + Y(p.log10_ratio).toFixed(1) +
        '" r="3" fill="#22d3ee" fill-opacity="0.5"><title>' + esc(p.slug) + ' · ' + esc(p.category) + '</title></circle>');
    });
    // Category-median markers at each category's median peer TVL.
    var byCat = {};
    pts.forEach(function (p) { (byCat[p.category] = byCat[p.category] || []).push(p); });
    Object.keys(byCat).forEach(function (cat) {
      var list = byCat[cat];
      if (list.length < 3 || CAL.category_peer_multiples[cat] == null) return;
      var lts = list.map(function (p) { return p.log10_tvl; }).sort(function (a, b) { return a - b; });
      var medLt = lts[Math.floor(lts.length / 2)];
      out.push('<circle cx="' + X(medLt).toFixed(1) + '" cy="' +
        Y(Math.log10(CAL.category_peer_multiples[cat])).toFixed(1) +
        '" r="5" fill="none" stroke="#f5b942" stroke-width="2"><title>' + esc(cat) +
        ' median · ' + list.length + ' peers</title></circle>');
    });
    out.push(curve(0.5, true, '#5b6b85'), curve(3, true, '#a78bfa'), curve(medAge, false, '#f5b942'));
    out.push('<text x="' + (L + 8) + '" y="' + (T + 14) + '">gold: curve at median peer age ' +
      medAge.toFixed(1) + 'y · rings: category medians (≥3 peers)</text></svg>');
    $('peerchart').innerHTML = out.join('');
  })();
  (function calChart() {
    var W = 640, H = 300, L = 46, R = 12, T = 12, B = 36;
    var dec = CAL.odds_calibration.deciles;
    var X = function (v) { return L + v * (W - L - R); };
    var Y = function (v) { return T + (1 - v) * (H - T - B); };
    var out = ['<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Calibration">',
      '<line class="axis" x1="' + X(0) + '" y1="' + Y(0) + '" x2="' + X(1) + '" y2="' + Y(1) + '" stroke-dasharray="4,4"/>'];
    [0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
      out.push('<text x="' + (X(v) - 10) + '" y="' + (H - 14) + '">' + v.toFixed(2) + '</text>',
        '<text x="8" y="' + (Y(v) + 4) + '">' + v.toFixed(2) + '</text>');
    });
    dec.forEach(function (d, i) {
      out.push('<circle cx="' + X(d.predicted).toFixed(1) + '" cy="' + Y(d.observed).toFixed(1) +
        '" r="6" fill="#34d399" fill-opacity="0.75"><title>decile ' + (i + 1) + ': predicted ' +
        d.predicted + ', observed ' + d.observed + ', n=' + d.n + '</title></circle>',
        '<text x="' + (X(d.predicted) + 8) + '" y="' + (Y(d.observed) + 4) + '">' + (i + 1) + '</text>');
    });
    out.push('<text x="' + (L + 8) + '" y="' + (T + 12) + '">Brier ' + CAL.odds_calibration.brier.toFixed(4) +
      ' · AUC ' + CAL.odds_cv.logistic4_auc.toFixed(3) + ' · well calibrated mid-range, over-confident at the top</text></svg>');
    $('calchart').innerHTML = out.join('');
  })();
  (function rankChart() {
    var W = 640, rowH = 27, H = 10 * rowH + 34, L = 168, R = 40;
    var maxRank = Math.max.apply(null, rows.slice(0, 10).map(function (r) { return r.rank_hi; }));
    var X = function (v) { return L + (v - 1) / Math.max(10, maxRank - 1) * (W - L - R); };
    var out = ['<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Rank ranges">'];
    rows.slice(0, 10).forEach(function (r, i) {
      var y = 18 + i * rowH;
      out.push('<text x="4" y="' + (y + 4) + '" fill="#e6edf7">#' + r.rank + ' ' +
        esc(r.name.slice(0, 22)) + '</text>',
        '<line x1="' + X(r.rank_lo) + '" x2="' + X(r.rank_hi) + '" y1="' + y + '" y2="' + y +
        '" stroke="#22d3ee" stroke-width="3" stroke-linecap="round"/>',
        '<circle cx="' + X(r.rank) + '" cy="' + y + '" r="4.5" fill="#f5b942"/>',
        '<text x="' + (X(r.rank_hi) + 7) + '" y="' + (y + 4) + '">#' + r.rank_lo + '–#' + r.rank_hi + '</text>');
    });
    out.push('</svg>');
    $('rankchart').innerHTML = out.join('');
  })();
  (function validation() {
    var wf = CAL.validation.size_curve_walk_forward;
    var lines = [
      ['Peer blend k=8, 5-fold RMSE (log10)', mcv.blend_rmse_by_k_log10.k8.toFixed(4) +
        ' hinge-age vs ' + mcv.blend_size_only_rmse_by_k_log10.k8.toFixed(4) + ' size-only'],
      ['Blend sweep (hinge curve)', Object.keys(mcv.blend_rmse_by_k_log10).map(function (k) {
        return k + ' ' + mcv.blend_rmse_by_k_log10[k].toFixed(3);
      }).join(' · ') + ' · curve-only ' + mcv.curve_only_rmse_log10.toFixed(3)],
      ['Curve vs flat median RMSE', mcv.hinge_curve_rmse_log10.toFixed(3) + ' vs ' +
        mcv.flat_median_rmse_log10.toFixed(3) + ' (' + mcv.peers + ' peers)'],
      ['Walk-forward curve RMSE', wf.map(function (w) {
        return w.cutoff + ' ' + w.curve_rmse_log10.toFixed(3) + ' vs flat ' + w.flat_rmse_log10.toFixed(3);
      }).join(' · ')],
      ['Propensity CV AUC by shape', 'age ' + CAL.odds_cv.age_auc.toFixed(3) + ' · cell ' +
        CAL.odds_cv.cell_k10_auc.toFixed(3) + ' · logistic ' + CAL.odds_cv.logistic_auc.toFixed(3) +
        ' · logistic4 ' + CAL.odds_cv.logistic4_auc.toFixed(3)],
      ['Farm scenarios (10% pool)', 'median reward ' + money(fe.median_scenario_reward_10pct_usd) +
        ' · median net ' + money(fe.median_scenario_net_per_hour_usd) + '/h · ' +
        fe.rows_net_positive_10pct + '/' + fe.rows_total + ' net positive · linear downside ' +
        fe.rows_net_positive_linear_downside + '/' + fe.rows_total],
      ['Farm plan specificity', fe.unique_farm_plans + ' unique plans / ' + fe.rows_total + ' rows'],
      ['Watchlist coverage', (wl.snapshot_covered != null ? wl.snapshot_covered : wl.count) + '/' +
        (wl.snapshot_total || wl.count) + ' snapshot list · ' + wl.count + ' rows ≥ $50M']
    ];
    $('validation').innerHTML = '<table class="val-table">' + lines.map(function (l) {
      return '<tr><td>' + l[0] + '</td><td>' + esc(l[1]) + '</td></tr>';
    }).join('') + '</table>';
  })();
  $('method-text').innerHTML =
    '<p><b>Claim.</b> Rank follows implied value: <code>implied = TVL × peer multiple</code>, where the ' +
    'multiple blends the category median mcap/TVL (weighted by peer count) against 8 copies of a ' +
    'hinge-age peer curve. Expected value folds in lifetime launch propensity and 7d growth. ' +
    'Full formulas, a worked example and rejected alternatives are in the ' +
    '<a href="00-method.md">method document</a>, first in this dossier.</p>' +
    '<p><b>What would change our mind.</b> Launch dates would allow true 12-month odds; more peers per ' +
    'category would stabilise single-peer medians (Risk Curators’ 2.97× rests on one peer); a second ' +
    'snapshot would test the curve across time; published allocation rules would replace the √capture ' +
    'scenario with a real capture model. None exist in this snapshot, so the board labels what it ' +
    'cannot know instead of inventing it.</p>' +
    '<p><b>Honest limits.</b> “Records no token” is what the snapshot says. Implied value is this board’s ' +
    'claim about a launch that may never happen, not a price. Propensity is a cohort rate, not a dated ' +
    'forecast. Nothing here is investment advice.</p>';

  $('footer').innerHTML = 'Source: DefiLlama protocols snapshot, as of ' + esc(BOARD.as_of) +
    ' · Model ' + esc(BOARD.model) + ' · Universe ' + BOARD.universe + ' protocols · Reconciled: ' +
    fn.record_token + ' record a token, ' + fn.rankable_tvl_over_1m + ' ranked, ' + fn.excluded_no_token +
    ' out of scope. Deterministic: same snapshot in, byte-identical board out.';

  readState();
  setView(['board', 'planner', 'method'].indexOf(view) !== -1 ? view : 'board');
  render();
})();
