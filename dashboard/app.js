// Token Radar's page: it reads window.RADAR (written beside dashboard/ by main.ts) and renders the
// ranked board, a filterable and sortable table, the live-token set, the protocols the watchlist rule
// screened out, and a detail view for every protocol with the model's own inputs and its farm plan.
// No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var D = window.RADAR;
  var root = document.getElementById('board');
  if (!D) {
    root.textContent = 'Token Radar: data.js is missing beside the page; run main.ts to write it.';
    return;
  }

  var state = { tab: 'radar', q: '', cat: 'all', chain: 'all', watch: false, sort: 'implied', dir: -1, open: null };

  var num = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return num.format(n);
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function age(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 730) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function categories() {
    var seen = {};
    D.rows.forEach(function (r) { if (r.category) seen[r.category] = (seen[r.category] || 0) + 1; });
    return Object.keys(seen).sort(function (a, b) { return seen[b] - seen[a] || (a < b ? -1 : 1); });
  }
  function chains() {
    var seen = {};
    D.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { seen[c] = (seen[c] || 0) + 1; }); });
    return Object.keys(seen).sort(function (a, b) { return seen[b] - seen[a] || (a < b ? -1 : 1); });
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return D.rows.filter(function (r) {
      if (state.watch && !r.on_watchlist) return false;
      if (state.cat !== 'all' && r.category !== state.cat) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category || '', (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }

  function sorted(list) {
    var key = state.sort;
    var copy = list.slice();
    copy.sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -1e9 : a.change_7d; bv = b.change_7d === null ? -1e9 : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? 1e9 : a.age_days; bv = b.age_days === null ? 1e9 : b.age_days; }
      else if (key === 'rank') { av = a.rank; bv = b.rank; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
    return copy;
  }

  function readHash() {
    var raw = window.location.hash.replace(/^#/, '');
    if (!raw) return;
    var p = new URLSearchParams(raw);
    if (p.get('tab')) state.tab = p.get('tab');
    if (p.get('q')) state.q = p.get('q');
    if (p.get('cat')) state.cat = p.get('cat');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('watch') === '1') state.watch = true;
    if (p.get('sort')) state.sort = p.get('sort');
    if (p.get('dir') === '1') state.dir = 1;
    if (p.get('p')) { state.open = p.get('p'); state.tab = 'radar'; }
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.tab !== 'radar') p.set('tab', state.tab);
    if (state.q) p.set('q', state.q);
    if (state.cat !== 'all') p.set('cat', state.cat);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.watch) p.set('watch', '1');
    if (state.sort !== 'implied') p.set('sort', state.sort);
    if (state.dir === 1) p.set('dir', '1');
    if (state.open) p.set('p', state.open);
    var next = p.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname);
  }

  // The model in one function: the page recomputes a row's value from the snapshot figures it shows,
  // so what a reader sees and what board.json carries are the same arithmetic.
  function recompute(r) {
    var m = D.model;
    var growth = Math.min(m.momentum_cap, Math.max(m.momentum_floor, r.change_7d === null ? 0 : r.change_7d));
    var momentum = 1 + (growth / 100) * m.momentum_weight;
    var a = r.age_days === null ? m.unknown_age_days : r.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(a, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var breadth = 1 + Math.min(Math.max((r.chains || []).length - 1, 0), m.chain_cap) * m.chain_weight;
    return Math.max(1, Math.round(r.tvl_usd * r.sector_multiple * momentum * maturity * breadth));
  }

  function top() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'wordmark', text: 'Token Radar' })),
      el('div', { class: 'meta' },
        el('span', { text: 'as of ' + D.as_of }),
        el('span', { text: 'floor ' + usd(D.floor_usd) + ' TVL' }),
        el('span', { text: 'model ' + D.model_version })
      )
    );
  }

  function hero() {
    return el('section', { class: 'hero' },
      el('div', null,
        el('h1', { text: 'Every pre-token protocol, ranked by the token it has not issued.' }),
        el('p', { text: 'A protocol records no token when DefiLlama carries no market cap, no CoinGecko id and no symbol for it. For each one the radar asks what its token would be worth if its record stayed as it is, from its TVL, its seven-day growth and how long it has run without a token, and what a reader would do to farm it first. The watchlist of ' + D.watchlist_size + ' is the floor, never the ceiling: the board adds ' + D.early_size + ' pre-token protocols below it and screens ' + D.screened_size + ' out, each with the clause that screened it.' }),
        el('p', { class: 'kicker', text: 'implied value is a model, not a promise; nothing here is advice to buy' })
      ),
      el('div', { class: 'stats' },
        el('div', { class: 'stat' }, el('b', { text: String(D.watchlist_size) }), el('span', { text: 'on the watchlist, all ranked' })),
        el('div', { class: 'stat' }, el('b', { text: String(D.board_size) }), el('span', { text: 'rows on the board' })),
        el('div', { class: 'stat' }, el('b', { text: usd(D.total_tvl_usd) }), el('span', { text: 'TVL on the board' })),
        el('div', { class: 'stat' }, el('b', { text: usd(D.rows[0].implied_value_usd) }), el('span', { text: 'top implied value' }))
      )
    );
  }

  function tabs() {
    function tab(id, label) {
      return el('button', {
        type: 'button',
        'aria-pressed': state.tab === id ? 'true' : 'false',
        text: label,
        onclick: function () { state.tab = id; state.open = null; writeHash(); render(); }
      });
    }
    return el('div', { class: 'tabs', role: 'group', 'aria-label': 'Views' },
      tab('radar', 'Radar ' + D.board_size),
      tab('live', 'Traded ' + D.live_size),
      tab('screened', 'Screened ' + D.screened_size)
    );
  }

  function filters() {
    var search = el('input', {
      type: 'search', value: state.q, placeholder: 'name, sector or chain', 'aria-label': 'Search the board',
      oninput: function (e) { state.q = e.target.value; writeHash(); update(); }
    });
    var cat = el('select', { 'aria-label': 'Filter by sector', onchange: function (e) { state.cat = e.target.value; writeHash(); update(); } },
      el('option', { value: 'all', text: 'every sector' }),
      categories().map(function (c) { return el('option', { value: c, text: c, selected: c === state.cat ? 'selected' : null }); })
    );
    var chain = el('select', { 'aria-label': 'Filter by chain', onchange: function (e) { state.chain = e.target.value; writeHash(); update(); } },
      el('option', { value: 'all', text: 'every chain' }),
      chains().map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    var watch = el('input', { type: 'checkbox', checked: state.watch, onchange: function (e) { state.watch = e.target.checked; writeHash(); update(); } });
    return el('div', { class: 'filters' },
      el('label', null, 'search', search),
      el('label', null, 'sector', cat),
      el('label', null, 'chain', chain),
      el('label', { class: 'check' }, watch, 'watchlist only'),
      el('span', { class: 'shown', id: 'shown' })
    );
  }

  function bar() {
    return el('div', { class: 'bar' }, tabs(), filters());
  }

  function sortTh(key, label, right) {
    var on = state.sort === key;
    return el('th', { scope: 'col', class: right ? 'right' : null },
      el('button', {
        type: 'button',
        title: 'Sort by ' + label.toLowerCase(),
        onclick: function () {
          if (state.sort === key) state.dir = -state.dir;
          else { state.sort = key; state.dir = key === 'name' || key === 'rank' ? 1 : -1; }
          writeHash(); update();
        }
      }, label + (on ? (state.dir < 0 ? ' \u2193' : ' \u2191') : ''))
    );
  }

  function boardTable() {
    var list = sorted(filtered());
    if (list.length === 0) {
      return el('div', { class: 'panel empty' },
        el('h2', { text: 'No protocol matches that filter.' }),
        el('p', { text: 'Clear the search or the sector and chain filters to see the board again.' }),
        el('button', {
          class: 'pill', type: 'button', text: 'Clear filters',
          onclick: function () { state.q = ''; state.cat = 'all'; state.chain = 'all'; state.watch = false; writeHash(); render(); }
        })
      );
    }
    var max = list[0].implied_value_usd || 1;
    var body = el('tbody');
    list.forEach(function (r) {
      body.appendChild(el('tr', {
        tabindex: '0',
        'aria-label': 'Rank ' + r.rank + ': ' + r.name,
        onclick: function () { open(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', { class: 'name' }, el('b', { text: r.name }), el('span', { text: r.slug + (r.on_watchlist ? ' \u00b7 watchlist' : ' \u00b7 below the floor') })),
        el('td', null, r.category || 'unclassified'),
        el('td', { class: 'num', text: (r.chains || []).length > 2 ? r.chains.slice(0, 2).join(', ') + ' +' + (r.chains.length - 2) : (r.chains || []).join(', ') || 'n/a' }),
        el('td', { class: 'num right', text: usd(r.tvl_usd) }),
        el('td', { class: 'num right ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: pct(r.change_7d) }),
        el('td', { class: 'num right', text: age(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('span', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: usd(r.implied_value_usd) })
        ))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'scroll' },
        el('table', null,
          el('caption', { text: 'Ranked by implied value, most valuable first. A row opens its arithmetic and its farm plan.' }),
          el('thead', null, el('tr', null,
            sortTh('rank', '#', true),
            sortTh('name', 'Protocol'),
            el('th', { scope: 'col', text: 'Sector' }),
            el('th', { scope: 'col', text: 'Chains' }),
            sortTh('tvl', 'TVL', true),
            sortTh('growth', '7d', true),
            sortTh('age', 'No token', true),
            sortTh('implied', 'Implied value', true)
          )),
          body
        )
      ),
      el('div', { class: 'legend' }, el('span', { text: 'Rows marked watchlist are on the snapshot\u2019s list; the rest are pre-token protocols below its ' + usd(D.floor_usd) + ' floor.' }))
    );
  }

  function liveTable() {
    var body = el('tbody');
    D.live.forEach(function (r) {
      body.appendChild(el('tr', null,
        el('td', { class: 'name' }, el('b', { text: r.name }), el('span', { text: r.slug })),
        el('td', null, r.category || 'unclassified'),
        el('td', { class: 'num', text: (r.chains || []).slice(0, 2).join(', ') }),
        el('td', { class: 'num right', text: usd(r.tvl_usd) }),
        el('td', { class: 'num right', text: usd(r.mcap_usd) }),
        el('td', { class: 'num right ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: pct(r.change_7d) }),
        el('td', null, el('span', { class: 'tag', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'scroll' },
        el('table', null,
          el('caption', { text: 'Protocols whose token already trades, by market cap. Their value is the market\u2019s own, so they are set aside from the model\u2019s ranking.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'Sector' }), el('th', { scope: 'col', text: 'Chains' }),
            el('th', { scope: 'col', class: 'right', text: 'TVL' }), el('th', { scope: 'col', class: 'right', text: 'Market cap' }),
            el('th', { scope: 'col', class: 'right', text: '7d' }), el('th', { scope: 'col', text: 'Token' })
          )),
          body
        )
      )
    );
  }

  function screenedTable() {
    var body = el('tbody');
    D.screened.forEach(function (r) {
      body.appendChild(el('tr', null,
        el('td', { class: 'name' }, el('b', { text: r.name }), el('span', { text: r.slug })),
        el('td', null, r.category || 'unclassified'),
        el('td', { class: 'num right', text: usd(r.tvl_usd) }),
        el('td', null, el('span', { class: 'tag', text: r.reason }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'scroll' },
        el('table', null,
          el('caption', { text: 'Pre-token protocols at or above the floor that the watchlist rule leaves out, each with the clause that leaves it out: a versioned pool, a bridge or exchange venue, a wrapped or staked product, or a parent protocol whose token already trades.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'Sector' }),
            el('th', { scope: 'col', class: 'right', text: 'TVL' }), el('th', { scope: 'col', text: 'Why it is screened out' })
          )),
          body
        )
      )
    );
  }

  function modelPanel() {
    var m = D.model;
    return el('section', { class: 'model' },
      el('h3', { text: 'How implied value is computed' }),
      el('div', { class: 'formula', text: 'implied = round( tvl_usd \u00d7 sector_multiple \u00d7 (1 + clamp(change_7d, ' + m.momentum_floor + ', ' + m.momentum_cap + ') / 100 \u00d7 ' + m.momentum_weight + ') \u00d7 (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' \u00d7 ' + m.maturity_range + ') \u00d7 (1 + min(chains \u2212 1, ' + m.chain_cap + ') \u00d7 ' + m.chain_weight + ') )' }),
      el('p', { text: 'TVL sets the base, because it is the only measure of real usage the snapshot carries; the sector multiple is what a market has paid at launch per dollar of TVL in that sector, so a DEX, a curator and a bridge are not worth the same per dollar. Seven-day growth tilts a protocol whose usage is arriving above one whose usage is leaving, clamped so a single week cannot carry a row. Age, from listed_at to as_of, is how long the protocol has run with no token: a record of years without one is a product that survived. Breadth counts the chains it is deployed on, with diminishing weight. No protocol name is ever special-cased: the same function scores every row.' })
    );
  }

  function open(slug) {
    state.open = slug;
    writeHash();
    render();
    window.scrollTo(0, 0);
  }

  function detail(r) {
    var m = D.model;
    var base = r.tvl_usd * r.sector_multiple;
    var same = recompute(r) === r.implied_value_usd;
    var kv = el('div', { class: 'kv' },
      el('div', null, el('dt', { text: 'TVL, from the snapshot' }), el('dd', { text: usd(r.tvl_usd) })),
      el('div', null, el('dt', { text: 'Sector multiple, ' + (r.category || 'unclassified') }), el('dd', { text: '\u00d7 ' + r.sector_multiple.toFixed(2) })),
      el('div', null, el('dt', { text: 'Base' }), el('dd', { text: usd(base) })),
      el('div', null, el('dt', { text: 'Seven-day growth, clamped to ' + r.growth_pct.toFixed(2) + '%' }), el('dd', { text: '\u00d7 ' + r.momentum_multiplier.toFixed(4) })),
      el('div', null, el('dt', { text: 'No token for ' + age(r.age_days) + (r.listed_at ? ', listed ' + r.listed_at : '') }), el('dd', { text: '\u00d7 ' + r.maturity_multiplier.toFixed(4) })),
      el('div', null, el('dt', { text: 'Chains: ' + ((r.chains || []).join(', ') || 'none recorded') }), el('dd', { text: '\u00d7 ' + r.chain_multiplier.toFixed(4) })),
      el('div', { class: 'total' }, el('dt', { text: 'Implied value' }), el('dd', { text: usd(r.implied_value_usd) }))
    );
    var plan = el('ol', { class: 'plan' }, r.farm_steps.map(function (s) {
      return el('li', null, el('b', { text: s.text }), el('div', { class: 'costs' }, el('span', { text: 'cost: ' + s.cost }), el('span', { text: 'time: ' + s.time })));
    }));
    return el('section', { class: 'detail' },
      el('button', { class: 'back', type: 'button', text: '\u2190 the board', onclick: function () { state.open = null; writeHash(); render(); } }),
      el('div', { class: 'dhead' },
        el('div', null,
          el('h1', { text: r.name }),
          el('p', { class: 'sub', text: 'Rank ' + r.rank + ' of ' + D.board_size + ' \u00b7 ' + (r.category || 'unclassified') + ' \u00b7 ' + ((r.chains || []).join(', ') || 'no chain recorded') + (r.on_watchlist ? ' \u00b7 on the watchlist' : ' \u00b7 below the floor') }),
          el('p', { class: 'sub', text: 'Its DefiLlama record carries no token: no market cap, no CoinGecko id and no symbol, as of ' + D.as_of + '.' })
        ),
        el('div', { class: 'big' }, el('b', { text: usd(r.implied_value_usd) }), el('span', { text: 'implied value, model ' + D.model_version }))
      ),
      el('div', { class: 'dgrid' },
        el('div', { class: 'card' },
          el('h2', { text: 'The arithmetic' }),
          kv,
          el('p', { class: 'note', text: same ? 'The page recomputes this row from the figures above and gets the same number board.json carries.' : 'The page recomputes this row and gets ' + usd(recompute(r)) + ': the data.js beside the page is stale.' }),
          el('p', { class: 'note', text: 'An estimate of launch value at the protocol\u2019s own record, not a price, a promise or a reason to buy. The model and its constants are in lib/model.ts:' + ' ' + m.momentum_weight + ' growth weight, ' + m.maturity_floor + '\u2013' + (m.maturity_floor + m.maturity_range) + ' maturity, ' + m.maturity_days + '-day maturity window, ' + m.unknown_age_days + ' days for an unlisted protocol.' })
        ),
        el('div', { class: 'card' },
          el('h2', { text: 'How to farm it' }),
          plan,
          el('p', { class: 'note', text: 'Every step carries its cost and its time. The plan follows the protocol\u2019s own record, its sector, its first chain and its TVL, and never a list of names.' })
        )
      )
    );
  }

  function update() {
    var host = document.getElementById('view');
    if (!host) return;
    host.textContent = '';
    if (state.open) {
      var row = D.rows.filter(function (r) { return r.slug === state.open; })[0];
      if (row) { host.appendChild(detail(row)); return; }
      state.open = null;
    }
    if (state.tab === 'live') host.appendChild(liveTable());
    else if (state.tab === 'screened') host.appendChild(screenedTable());
    else { host.appendChild(boardTable()); host.appendChild(modelPanel()); }
    var shown = document.getElementById('shown');
    if (shown) {
      shown.textContent = state.tab === 'radar'
        ? filtered().length + ' of ' + D.rows.length + ' rows'
        : state.tab === 'live' ? D.live.length + ' protocols' : D.screened.length + ' screened out';
    }
  }

  function render() {
    root.textContent = '';
    var shell = el('div', { class: 'shell' }, top(), hero(), bar(), el('div', { id: 'view' }));
    root.appendChild(shell);
    root.setAttribute('aria-busy', 'false');
    update();
  }

  readHash();
  render();
  window.addEventListener('hashchange', function () {
    state.open = null;
    readHash();
    render();
  });
})();
