import { STR } from './i18n.js';

const $ = (s) => document.querySelector(s);
const GLOBAL_TOP = 200;
const STORES = ['android', 'ios', 'steam', 'taptap'];
const PLATFORM = { android: 'Google Play', ios: 'App Store', steam: 'Steam', taptap: 'TapTap CN' };
const STEAM_ASSET = 'https://shared.fastly.steamstatic.com/store_item_assets/';
const DAY = 86_400_000;

const state = { store: 'android', region: 'global', chart: 'free', view: 'top', genre: '', q: '' };
const sortState = { key: null, dir: 'asc' };
let index, apps, taptapData, current, histChart, metricChart;
let animateRows = true;
const cache = new Map();
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- ngôn ngữ
let lang = localStorage.getItem('gt_lang') === 'vi' ? 'vi' : 'en';
let nf, cf, regionNames;
const t = (k, p = {}) => { const v = STR[lang][k] ?? STR.en[k] ?? k; return typeof v === 'function' ? v(p) : v; };
function setLocale() {
  const loc = lang === 'vi' ? 'vi-VN' : 'en-US';
  nf = new Intl.NumberFormat(loc);
  cf = new Intl.NumberFormat(loc, { notation: 'compact', maximumFractionDigits: 1 });
  regionNames = new Intl.DisplayNames([lang], { type: 'region' });
  document.documentElement.lang = lang;
}
setLocale();
const fmtDate = (iso, short = false) => {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (lang === 'vi') return short ? `${d}/${m}` : `${d}/${m}/${y}`;
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(short ? {} : { year: 'numeric' }), timeZone: 'UTC' });
};
function applyStatic() {
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); });
  document.querySelectorAll('#lang button').forEach((b) => b.classList.toggle('on', b.dataset.v === lang));
}

// ---------------------------------------------------------------- theme
function initTheme() {
  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('gt_theme', next);
    if ($('#detail').open && $('#detail').dataset.id) openDetail($('#detail').dataset.id);
  });
}

// ---------------------------------------------------------------- data
async function getJson(url) {
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return r.json();
    }));
  }
  return cache.get(url);
}
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  for (const k of Object.keys(state)) if (p.has(k)) state[k] = p.get(k);
}
function writeHash() {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(state)) if (v) p.set(k, v);
  history.replaceState(null, '', `#${p}`);
}

// ---------------------------------------------------------------- helpers
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const isSteam = () => state.store === 'steam';
const isTapTap = () => state.store === 'taptap';
const isMobile = () => state.store === 'ios' || state.store === 'android';
const appOf = (id) => apps[state.store]?.[id] ?? {};
const storeUrl = (id, cc) => state.store === 'ios'
  ? `https://apps.apple.com/${cc === 'global' ? 'us' : cc}/app/id${id}`
  : `https://play.google.com/store/apps/details?id=${encodeURIComponent(id)}`;
const metricName = () => t(state.store === 'ios' ? 'mRatings' : 'mInstalls');
const countryName = (cc) => { try { return regionNames.of(cc.toUpperCase()); } catch { return cc.toUpperCase(); } };
const steamChart = () => index.steam?.charts.find((c) => c.key === state.chart);
const chartLabel = (k) => t(`chart_${k}`);
// Collector ghi 'Có IAP' khi store không công bố khoảng giá.
const iapText = (v) => (!v || v === 'Có IAP' ? null : v);
const rankHtml = (k) => `<span class="rk${k <= 3 ? ` m${k}` : ''}">${k}</span>`;

function deltaHtml(d, isEntry) {
  if (isEntry) return `<span class="up" title="${esc(t('newEntryTip'))}">▲ ${esc(t('newShort'))}</span>`;
  if (d == null) return '<span class="flat">—</span>';
  if (d > 0) return `<span class="up">▲ ${d}</span>`;
  if (d < 0) return `<span class="down">▼ ${-d}</span>`;
  return '<span class="flat">=</span>';
}
const growthHtml = (g) => (g == null ? '<span class="flat">—</span>' : g > 0 ? `<span class="up">+${cf.format(g)}</span>` : cf.format(g));

function sparkline(hist, max) {
  const pts = hist.map((r, i) => [i, r]).filter(([, r]) => r != null);
  if (pts.length < 2) return '<span class="flat">—</span>';
  const w = 90, h = 24, n = Math.max(hist.length - 1, 1);
  const d = pts.map(([i, r], k) => `${k ? 'L' : 'M'}${((i / n) * w).toFixed(1)},${(((r - 1) / Math.max(max - 1, 1)) * (h - 2) + 1).toFixed(1)}`).join('');
  const x0 = ((pts[0][0] / n) * w).toFixed(1), x1 = ((pts.at(-1)[0] / n) * w).toFixed(1);
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="area" d="${d}L${x1},${h}L${x0},${h}Z"/><path d="${d}"/></svg>`;
}

// Ước tính lượt tải / doanh thu mỗi ngày theo mô hình power-law (thứ hạng → giá trị), hệ số theo quốc gia.
const COUNTRY_DL_SCALE = {
  us: 1, jp: 0.55, cn: 0.9, kr: 0.38, gb: 0.28, de: 0.26, fr: 0.22, ca: 0.16, au: 0.14,
  tw: 0.18, hk: 0.08, br: 0.42, mx: 0.25, tr: 0.22, sa: 0.15, in: 0.65, id: 0.35,
  th: 0.2, vn: 0.22, ph: 0.18, my: 0.12, sg: 0.07,
};
const COUNTRY_REV_SCALE = {
  us: 1, jp: 0.72, cn: 0.85, kr: 0.42, gb: 0.22, de: 0.2, fr: 0.15, ca: 0.14, au: 0.12,
  tw: 0.2, hk: 0.09, br: 0.08, mx: 0.06, tr: 0.06, sa: 0.12, in: 0.05, id: 0.07,
  th: 0.08, vn: 0.06, ph: 0.04, my: 0.05, sg: 0.07,
};
function estDaily(r) {
  if (state.chart === 'paid') return null;
  const isRev = state.chart === 'grossing';
  const base = isRev ? (state.store === 'ios' ? 1600000 : 1100000) : (state.store === 'ios' ? 95000 : 135000);
  const exp = isRev ? -0.78 : -0.72;
  const scales = isRev ? COUNTRY_REV_SCALE : COUNTRY_DL_SCALE;
  const genreMul = state.genre ? 0.35 : 1;
  if (state.region === 'global') {
    let sum = 0;
    for (const [cc, k] of r.countries ?? []) sum += base * (scales[cc] ?? 0.08) * (k ** exp);
    return Math.round(sum * genreMul);
  }
  return Math.round(base * (scales[state.region] ?? 0.08) * (r.rank ** exp) * genreMul);
}
const estHtml = (v) => (v == null ? '<span class="flat">—</span>' : state.chart === 'grossing' ? `~$${cf.format(v)}` : `~${cf.format(v)}`);
const estLabel = () => t(state.chart === 'grossing' ? 'estRev' : 'estDl');

// ---------------------------------------------------------------- sắp xếp theo cột
function thSort(key, label, cls = 'num') {
  const active = sortState.key === key;
  const arrow = active ? `<i class="arr">${sortState.dir === 'asc' ? '↑' : '↓'}</i>` : '';
  return `<th class="${cls} sortable${active ? ' sorted' : ''}" data-sort="${key}">${label}${arrow}</th>`;
}
function applySort(rows, getters) {
  const f = getters[sortState.key];
  if (!f) return rows;
  const dir = sortState.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => ((f(a) ?? -Infinity) - (f(b) ?? -Infinity)) * dir);
}
const d7Sort = (L) => (r) => (r.n7 ? L + 1 - r.rank : r.d7);

// ---------------------------------------------------------------- views
function viewsFor() {
  if (isTapTap()) return [['top', t('ttHot')], ['rising', t('ttReserve')], ['new', t('ttNew')]];
  const base = [['top', t('vTop')], ['rising', t('vRising')], ['new', t('vNew')]];
  if (!isSteam()) return [...base, ['growth', t(state.store === 'ios' ? 'vGrowthIos' : 'vGrowthAndroid')]];
  const up = steamChart()?.upcoming;
  return [...base, ['growth', t(up ? 'vGrowthFol' : 'vGrowthRv')], up ? ['delay', t('vDelay')] : ['fresh', t('vFresh')]];
}
const chartLimit = () => current?.limit ?? GLOBAL_TOP;
const genreLabel = () => index.genres[state.store]?.find((g) => g.key === state.genre)?.label;
const needDays = (n, days) => (days < n ? ` ${t('needDays', { n, days })}` : '');

function viewFilter(rows, growthOf) {
  const L = chartLimit();
  switch (state.view) {
    case 'rising':
      return rows.filter((r) => r.n7 || r.d7 > 0).map((r) => ({ r, s: r.n7 ? L + 1 - r.rank : r.d7 })).sort((a, b) => b.s - a.s).map((x) => x.r);
    case 'new': return rows.filter((r) => r.isNew);
    case 'growth': return rows.filter((r) => growthOf(r) != null).sort((a, b) => growthOf(b) - growthOf(a));
    default: return rows;
  }
}

// ---------------------------------------------------------------- mobile
function selectMobileRows() {
  let rows = current.rows;
  const q = state.q.trim().toLowerCase();
  if (q) rows = rows.filter((r) => { const a = appOf(r.id); return `${a.n} ${a.d} ${r.id}`.toLowerCase().includes(q); });
  rows = viewFilter(rows, (r) => r.g7 ?? r.g1);
  return applySort(rows, { rank: (r) => r.rank, d1: (r) => r.d1, d7: d7Sort(chartLimit()), est: estDaily, growth: (r) => r.g7 ?? r.g1, total: (r) => r.m });
}

function mobileHint() {
  const days = index.days;
  const where = state.region === 'global' ? t('globalWeighted') : countryName(state.region);
  const what = state.genre ? t('gamesOf', { g: genreLabel() }) : t('games');
  return {
    top: `${t('hintTop', { n: chartLimit(), what, where })}${needDays(2, days)}`,
    rising: `${t('hintRising')}${needDays(8, days)}`,
    new: `${t('hintNew')}${needDays(2, days)}`,
    growth: `${t('hintGrowth', { m: metricName() })}${needDays(2, days)}`,
  }[state.view];
}

function renderMobile() {
  const isGlobal = state.region === 'global';
  const hasEst = state.chart !== 'paid';
  $('#tbl thead').innerHTML = `<tr>
    ${thSort('rank', '#')}
    ${thSort('d1', t('d1'), 'num hide-sm')}
    ${thSort('d7', t('d7'))}
    <th>${t('game')}</th>
    <th class="hide-sm">${t('genre')}</th>
    ${isGlobal ? `<th>${t('countriesTop')}</th>` : ''}
    ${hasEst ? thSort('est', `<span title="${esc(t('estTip'))}">${estLabel()}</span>`, 'num hide-sm') : ''}
    ${thSort('growth', t(state.store === 'ios' ? 'colGrowthIos' : 'colGrowthAndroid'))}
    ${thSort('total', t('colTotal', { m: metricName() }), 'num hide-sm')}
    <th class="hide-sm">${t('rankDays', { n: index.days })}</th>
  </tr>`;

  const rows = selectMobileRows();
  const L = chartLimit();
  $('#tbl tbody').innerHTML = rows.map((r, i) => {
    const a = appOf(r.id);
    const hot = !r.isNew && r.d7 >= 20 && r.rank <= 50;
    const ccs = isGlobal
      ? `<td><div class="ccs"><span class="cc"><b>${r.countries.length}</b> ${t('nCountries')}</span>${r.countries.slice(0, 4).map(([cc, k]) => `<span class="cc${k <= 10 ? ' top10' : ''}" title="${esc(countryName(cc))}">${cc.toUpperCase()} <b>#${k}</b></span>`).join('')}</div></td>`
      : '';
    const sub = [esc(a.d), a.iap && (iapText(a.iap) ? `IAP ${esc(a.iap)}` : 'IAP'), a.ads === 1 && 'Ads', a.gads?.c && `📢 ${a.gads.c} Google Ads`].filter(Boolean).join(' · ');
    return `<tr data-id="${esc(r.id)}"${i < 25 ? ` class="a" style="--i:${i}"` : ''}>
      <td class="num rank">${rankHtml(r.rank)}</td>
      <td class="num hide-sm">${deltaHtml(r.d1, false)}</td>
      <td class="num">${deltaHtml(r.d7, r.n7)}</td>
      <td><div class="game"><img loading="lazy" src="${esc(a.i)}" alt=""><div>
        <div class="t">${esc(a.n ?? r.id)}${r.isNew ? `<span class="badge">${t('bNew')}</span>` : ''}${hot ? '<span class="badge hot">HOT</span>' : ''}${a.sc ? `<span class="score-pill">★ ${a.sc}</span>` : ''}</div>
        <div class="d">${sub}</div></div></div></td>
      <td class="hide-sm"><span class="genre-pill">${esc(a.g ?? '—')}</span></td>
      ${ccs}
      ${hasEst ? `<td class="num hide-sm">${estHtml(estDaily(r))}</td>` : ''}
      <td class="num">${growthHtml(r.g7 ?? r.g1)}</td>
      <td class="num hide-sm">${r.m == null ? '—' : cf.format(r.m)}</td>
      <td class="hide-sm">${sparkline(r.hist, L)}</td>
    </tr>`;
  }).join('');
  finishTable(rows.length, mobileHint());
  renderKpis({ growth: (r) => r.g7 ?? r.g1, growthLabel: t('kGrowth', { m: metricName() }), wide: false });
}

// ---------------------------------------------------------------- Steam
const STEAM_FILTERS = () => [{ key: 'indie', label: t('fIndie') }, { key: 'selfpub', label: t('fSelfpub') },
  // Chỉ hiện khi đã có dữ liệu khai báo AI.
  ...(index.steam?.ai?.checked ? [{ key: 'ai', label: t('fAi') }, { key: 'indie_ai', label: t('fIndieAi') }] : [])];
// Bảng có bản Indie lấy thẳng từ Steam (thứ hạng riêng trong nhóm Indie); Most Played thì lọc phía giao diện.
const steamVariant = () => (state.genre && state.genre !== 'ai' && state.chart !== 'mostplayed' ? 'indie' : 'all');
const steamUrl = (id) => `https://store.steampowered.com/app/${id}/`;
const steamShot = (f, big) => STEAM_ASSET + (big ? f : f.replace(/\.jpg(\?|$)/, '.600x338.jpg$1'));
const pctHtml = (p) => (p == null ? '' : `<span class="${p >= 80 ? 'up' : p < 50 ? 'down' : 'flat'}">${p}%</span>`);
const daysAgo = (d) => (Date.parse(index.steam.date) - Date.parse(d)) / DAY;
const STEAM_MATCH = { indie: (a) => a.indie, selfpub: (a) => a.indie && a.sp, ai: (a) => a.ai, indie_ai: (a) => a.indie && a.ai };
const steamFilter = (rows) => (STEAM_MATCH[state.genre] ? rows.filter((r) => STEAM_MATCH[state.genre](appOf(r.id))) : rows);

function steamBadges(a, r) {
  const hot = !r.isNew && r.d7 >= 20 && r.rank <= 50;
  return [
    a.indie && `<span class="badge indie" title="${esc(t('indieTip'))}">INDIE</span>`,
    a.indie && a.sp && `<span class="badge indie" title="${esc(t('selfpubTip'))}">${t('bSelfpub')}</span>`,
    a.ai && `<span class="badge ai" title="${esc(t('aiTip'))}">GEN AI</span>`,
    a.demo && `<span class="badge demo" title="${esc(t('demoTip'))}">DEMO</span>`,
    a.rdh?.length && daysAgo(a.rdh[0].t) <= 30 && `<span class="badge" title="${esc(t('delayTip', { from: a.rdh[0].from, to: a.rdh[0].to }))}">${t('bDelayed')}</span>`,
    r.isNew && `<span class="badge">${t('bNew')}</span>`,
    hot && '<span class="badge hot">HOT</span>',
  ].filter(Boolean).join('');
}

function selectSteamRows() {
  let rows = steamFilter(current.rows);
  const q = state.q.trim().toLowerCase();
  if (q) rows = rows.filter((r) => { const a = appOf(r.id); return `${a.n} ${a.dev} ${a.pub} ${(a.tags ?? []).join(' ')} ${r.id}`.toLowerCase().includes(q); });
  const up = steamChart()?.upcoming;
  const now = Date.parse(index.steam.date);
  if (state.view === 'fresh') rows = rows.filter((r) => { const a = appOf(r.id); return !a.cs && a.rt && (now - a.rt * 1000) / DAY <= 60; });
  else if (state.view === 'delay') rows = rows.filter((r) => appOf(r.id).rdh?.length).sort((a, b) => appOf(b.id).rdh[0].t.localeCompare(appOf(a.id).rdh[0].t));
  else rows = viewFilter(rows, up ? (r) => r.fol7 ?? r.fol1 : (r) => r.rv7 ?? r.rv1);
  return applySort(rows, {
    rank: (r) => r.rank, d1: (r) => r.d1, d7: d7Sort(chartLimit()),
    rv: (r) => r.rv, rv7: (r) => r.rv7 ?? r.rv1, ccu: (r) => (state.chart === 'mostplayed' ? r.peak : r.ccu),
    fol: (r) => r.fol, fol7: (r) => r.fol7 ?? r.fol1,
  });
}

function steamHint() {
  const days = index.steam.days;
  const c = steamChart();
  const where = state.region === 'global' ? (c.perCountry ? t('globalWeighted') : t('global')) : countryName(state.region);
  const indie = state.genre === 'selfpub' ? t('fSelfpub') : state.genre && state.genre !== 'ai' ? 'Indie' : '';
  const ai = /ai$/.test(state.genre) ? ` ${t('hAi', index.steam.ai)}` : '';
  const base = {
    topsellers: t('hTopsellers', { where, indie }),
    mostplayed: t('hMostplayed', { indie }),
    upcoming: t('hUpcoming', { indie }),
  }[c.key];
  return {
    top: `${base}${ai}${needDays(2, days)}`,
    rising: `${t('hintRising')}${needDays(8, days)}`,
    new: `${t('hintNew')}${needDays(2, days)}`,
    growth: `${t(c.upcoming ? 'hGrowthFol' : 'hGrowthRv')}${needDays(2, days)}`,
    fresh: t('hFresh'),
    delay: t('hDelay'),
  }[state.view];
}

function renderSteam() {
  const c = steamChart();
  const up = c.upcoming;
  const isGlobal = state.region === 'global' && c.perCountry;
  $('#tbl thead').innerHTML = `<tr>
    ${thSort('rank', '#')}
    ${thSort('d1', t('d1'), 'num hide-sm')}
    ${thSort('d7', t('d7'))}
    <th>${t('game')}</th>
    <th class="hide-sm">${t('tags')}</th>
    <th class="hide-sm">${t('price')}</th>
    <th>${t('release')}</th>
    ${isGlobal ? `<th>${t('countriesTop')}</th>` : ''}
    ${up
      ? `${thSort('fol', t('followers'))}${thSort('fol7', t('followers7'))}`
      : `${thSort('rv', t('reviews'))}${thSort('rv7', t('reviews7'))}${thSort('ccu', c.key === 'mostplayed' ? t('peakCcu') : 'CCU', 'num hide-sm')}`}
    <th class="hide-sm">${t('rankDays', { n: index.steam.days })}</th>
  </tr>`;

  const rows = selectSteamRows();
  $('#tbl tbody').innerHTML = rows.map((r, i) => {
    const a = appOf(r.id);
    const ccs = isGlobal
      ? `<td><div class="ccs"><span class="cc"><b>${r.countries.length}</b> ${t('nCountries')}</span>${r.countries.slice(0, 4).map(([cc, k]) => `<span class="cc${k <= 10 ? ' top10' : ''}" title="${esc(countryName(cc))}">${cc.toUpperCase()} <b>#${k}</b></span>`).join('')}</div></td>`
      : '';
    const ccu = c.key === 'mostplayed' ? r.peak : r.ccu;
    const rd = state.view === 'delay' && a.rdh?.length
      ? `<span class="flat"><s>${esc(a.rdh[0].from)}</s></span> → ${esc(a.rdh[0].to)}<div class="d">${esc(fmtDate(a.rdh[0].t))}</div>`
      : esc(a.rd ?? '—');
    return `<tr data-id="${r.id}"${i < 25 ? ` class="a" style="--i:${i}"` : ''}>
      <td class="num rank">${rankHtml(r.rank)}</td>
      <td class="num hide-sm">${deltaHtml(r.d1, false)}</td>
      <td class="num">${deltaHtml(r.d7, r.n7)}</td>
      <td><div class="game steam"><img loading="lazy" src="${esc(a.i ?? a.h)}" alt=""><div>
        <div class="t">${esc(a.n ?? r.id)}${steamBadges(a, r)}</div>
        <div class="d">${esc(a.dev ?? '')}${a.pub && a.pub !== a.dev ? ` · ${esc(a.pub)}` : ''}</div></div></div></td>
      <td class="genre hide-sm tags">${esc((a.tags ?? []).filter((x) => x !== 'Indie').slice(0, 3).join(', ') || '—')}</td>
      <td class="hide-sm">${esc(a.price ?? '—')}</td>
      <td class="rd">${rd}</td>
      ${ccs}
      ${up
        ? `<td class="num">${r.fol == null ? '—' : cf.format(r.fol)}</td><td class="num">${growthHtml(r.fol7 ?? r.fol1)}</td>`
        : `<td class="num">${r.rv == null ? '—' : `${cf.format(r.rv)} ${pctHtml(r.rv ? r.pct : null)}`}</td>
           <td class="num">${growthHtml(r.rv7 ?? r.rv1)}</td>
           <td class="num hide-sm">${ccu == null ? '—' : cf.format(ccu)}</td>`}
      <td class="hide-sm">${sparkline(r.hist, current.limit)}</td>
    </tr>`;
  }).join('');
  finishTable(rows.length, steamHint());
  renderKpis({
    rows: steamFilter(current.rows),
    growth: up ? (r) => r.fol7 ?? r.fol1 : (r) => r.rv7 ?? r.rv1,
    growthLabel: t(up ? 'kGrowthFol' : 'kGrowthRv'),
    wide: true,
  });
}

// ---------------------------------------------------------------- TapTap CN
const TAPTAP_LIST = { top: 'hot', rising: 'reserve', new: 'new' };
function selectTapTapRows() {
  let rows = taptapData?.lists?.[TAPTAP_LIST[state.view] ?? 'hot'] ?? [];
  const q = state.q.trim().toLowerCase();
  if (q) rows = rows.filter((r) => `${r.title} ${r.bundleId ?? ''} ${(r.tags ?? []).join(' ')}`.toLowerCase().includes(q));
  return applySort(rows, { rank: (r) => r.rank, score: (r) => r.score, hits: (r) => r.hits });
}
function renderTapTap() {
  const rows = selectTapTapRows();
  $('#tbl thead').innerHTML = `<tr>
    ${thSort('rank', '#')}
    <th>${t('game')}</th>
    <th class="hide-sm">${t('tags')}</th>
    ${thSort('score', t('ttScore'))}
    ${thSort('hits', t('ttHits'), 'num hide-sm')}
    <th>${t('links')}</th>
  </tr>`;
  $('#tbl tbody').innerHTML = rows.map((r, i) => `
    <tr data-taptap="${esc(r.id)}"${i < 25 ? ` class="a" style="--i:${i}"` : ''}>
      <td class="num rank">${rankHtml(r.rank)}</td>
      <td><div class="game"><img loading="lazy" referrerpolicy="no-referrer" src="${esc(r.icon)}" alt=""><div>
        <div class="t">${esc(r.title)}</div>
        <div class="d">${esc(r.bundleId ?? `TapTap #${r.id}`)}</div></div></div></td>
      <td class="hide-sm">${(r.tags ?? []).map((x) => `<span class="genre-pill">${esc(x)}</span>`).join(' ')}</td>
      <td class="num">${r.score ? `<span class="score-pill">★ ${r.score}</span>` : '—'}</td>
      <td class="num hide-sm">${r.hits ? cf.format(r.hits) : '—'}</td>
      <td class="links">
        <a class="spy-btn" href="https://www.taptap.cn/app/${esc(r.id)}" target="_blank" rel="noopener">TapTap ↗</a>
        ${r.iosId ? `<a class="spy-btn" href="https://apps.apple.com/cn/app/id${esc(r.iosId)}" target="_blank" rel="noopener">iOS ↗</a>` : ''}
      </td>
    </tr>`).join('');
  const label = viewsFor().find(([k]) => k === state.view)?.[1];
  finishTable(rows.length, t('ttHint', { label, date: fmtDate(taptapData?.date) }));
  const all = taptapData?.lists?.[TAPTAP_LIST[state.view] ?? 'hot'] ?? [];
  const best = all.reduce((b, r) => (r.score && (!b || r.score > b.score) ? r : b), null);
  const tile = (k, body, ic, tone) => `<div class="kpi"><div class="kh"><span class="ki ${tone}">${icon(ic)}</span><span class="k">${k}</span></div>${body}</div>`;
  $('#kpis').innerHTML = [
    tile(t('kInList'), `<div class="v" data-n="${all.length}">0</div><div class="sub">${esc(label)}</div>`, 'list', 't1'),
    tile(t('ttBest'), best ? `<div class="g"><img referrerpolicy="no-referrer" src="${esc(best.icon)}" alt=""><div style="min-width:0"><div class="n">${esc(best.title)}</div><div class="s"><span class="score-pill">★ ${best.score}</span></div></div></div>` : '<div class="v flat">—</div>', 'spark', 't2'),
    tile(t('ttCross'), `<div class="v" data-n="${all.filter((r) => r.iosId || r.bundleId).length}">0</div><div class="sub">${t('ttCrossSub')}</div>`, 'rise', 't3'),
    tile(t('source'), `<div class="v" style="font-size:20px">taptap.cn</div><div class="sub">${t('updated')} ${esc(fmtDate(taptapData?.date))}</div>`, 'rocket', 't4'),
  ].join('');
}

// ---------------------------------------------------------------- KPI
function renderKpis({ growth, growthLabel, wide, rows = current.rows }) {
  const best = (f) => rows.reduce((b, r) => { const v = f(r); return v != null && v > 0 && (b == null || v > b.v) ? { r, v } : b; }, null);
  const rise = best((r) => (r.n7 ? null : r.d7));
  const grow = best(growth);
  const nNew = rows.filter((r) => r.isNew).length;
  const game = (x, val) => {
    const a = appOf(x.r.id);
    return `<div class="g"><img class="${wide ? 'wide' : ''}" src="${esc(a.i ?? a.h)}" alt=""><div style="min-width:0"><div class="n">${esc(a.n ?? x.r.id)}</div><div class="s">#${x.r.rank} · ${val}</div></div></div>`;
  };
  const tile = (k, body, ic, tone, attrs = '') => {
    const head = `<div class="kh"><span class="ki ${tone}">${icon(ic)}</span><span class="k">${k}</span></div>`;
    return attrs
      ? `<button class="kpi" ${attrs}>${head}${body}<span class="go" aria-hidden="true">→</span></button>`
      : `<div class="kpi">${head}${body}</div>`;
  };
  const days = (isSteam() ? index.steam : index).days;
  const na = (n) => `<div class="v flat">—</div><div class="sub">${t('needDays', { n, days })}</div>`;
  $('#kpis').innerHTML = [
    tile(t('kInList'), `<div class="v" data-n="${rows.length}">0</div><div class="sub">${t('dataOf', { d: fmtDate(current.date) })}</div>`, 'list', 't1'),
    tile(t('kNew'), days < 2 ? na(2) : `<div class="v" data-n="${nNew}">0</div><div class="sub">${t('kNewSub')}</div>`, 'spark', 't2', nNew ? 'data-view="new"' : ''),
    tile(t('kRise'), rise ? game(rise, `<span class="up">▲ ${rise.v}</span>`) : na(8), 'rise', 't3', rise ? `data-id="${esc(rise.r.id)}"` : ''),
    tile(growthLabel, grow ? game(grow, `<span class="up">+${cf.format(grow.v)}</span>`) : na(2), 'rocket', 't4', grow ? `data-id="${esc(grow.r.id)}"` : ''),
  ].join('');
}

const ICONS = {
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
  rise: '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
  rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2"/><path d="M9 12l3 3c4-2 7-6 8-12-6 1-10 4-12 8z"/><circle cx="15" cy="9" r="1.5"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;

// ---------------------------------------------------------------- khung chung sau khi vẽ bảng
function finishTable(n, hint) {
  $('#empty').hidden = n > 0;
  $('#empty').textContent = t('noMatch');
  $('#hint').textContent = hint;
  $('#count').textContent = t('nGames', { n: nf.format(n) });
}

function render() {
  if (isTapTap()) renderTapTap();
  else if (isSteam()) renderSteam();
  else renderMobile();
  renderHero();
  const tb = $('#tbl tbody');
  if (animateRows && !reduceMotion) { tb.classList.remove('enter'); void tb.offsetWidth; tb.classList.add('enter'); }
  animateRows = false;
  // Số KPI chạy từ 0 lên giá trị thật.
  document.querySelectorAll('#kpis [data-n]').forEach((el) => {
    const target = Number(el.dataset.n);
    if (reduceMotion || !target) { el.textContent = nf.format(target); return; }
    const t0 = performance.now();
    const step = (now) => { const p = Math.min(1, (now - t0) / 700); el.textContent = nf.format(Math.round(target * (1 - (1 - p) ** 3))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

function renderHero() {
  let title;
  if (isTapTap()) {
    title = `TapTap <span class="sep">/</span> ${esc(viewsFor().find(([k]) => k === state.view)?.[1] ?? '')}`;
    $('#heroDate').textContent = fmtDate(taptapData?.date);
  } else {
    const region = state.region === 'global' ? t('global') : countryName(state.region);
    const filt = isSteam() ? STEAM_FILTERS().find((f) => f.key === state.genre)?.label : genreLabel();
    title = `${esc(chartLabel(state.chart))} <span class="sep">/</span> ${esc(region)}${filt ? ` <span class="sep">/</span> <span class="hl">${esc(filt)}</span>` : ''}`;
    $('#heroDate').textContent = fmtDate(current?.date);
  }
  $('#heroEyebrow').textContent = `${PLATFORM[state.store]} · ${t('rankings')}`;
  $('#heroTitle').innerHTML = title;
}

function renderStatus() {
  const meta = isSteam() ? index.steam : isTapTap() ? { date: taptapData?.date ?? index.date, days: 1, errors: [] } : index;
  if (!meta) { $('#status').innerHTML = `<span class="status bad"><i class="dot"></i><span>${t('noData')}</span></span>`; return; }
  const errs = meta.errors ?? [];
  $('#status').innerHTML = `<span class="status" title="${esc(t('statusTip', { d: fmtDate(meta.date), n: meta.days }))}"><i class="dot"></i><span><span class="long">${t('updated')} </span>${fmtDate(meta.date, true)}<span class="long">${lang === 'en' ? `, ${meta.date.slice(0, 4)}` : `/${meta.date.slice(0, 4)}`} · ${t('nDays', { n: meta.days })}</span></span></span>${errs.length
    ? `<span class="status warn" title="${esc(`${t('errorsTip', { n: errs.length })}\n${errs.slice(0, 15).join('\n')}${errs.length > 15 ? '\n…' : ''}`)}">${t('nErrors', { n: errs.length })}</span>` : ''}`;
}

function moveInk() {
  const on = $('#view button.on'), ink = $('#view .ink');
  if (!on || !ink) return;
  ink.style.width = `${on.offsetWidth}px`;
  ink.style.transform = `translateX(${on.offsetLeft}px)`;
}

// ---------------------------------------------------------------- export CSV
function exportCsv() {
  const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  let headers, lines;
  if (isTapTap()) {
    headers = ['Rank', 'TapTap_ID', 'Title', 'Bundle_ID', 'iOS_ID', 'Score', 'Hits', 'Tags'];
    lines = selectTapTapRows().map((r) => [r.rank, r.id, r.title, r.bundleId, r.iosId, r.score, r.hits, (r.tags ?? []).join('|')]);
  } else if (isSteam()) {
    headers = ['Rank', '1d_Delta', '7d_Delta', 'App_ID', 'Title', 'Developer', 'Publisher', 'Indie', 'Self_Published', 'AI_Disclosed', 'Tags', 'Price', 'Release', 'Reviews', 'Positive_%', 'Reviews_7d', 'Followers', 'Followers_7d', 'CCU', 'Store_URL'];
    lines = selectSteamRows().map((r) => {
      const a = appOf(r.id);
      return [r.rank, r.d1, r.n7 ? 'NEW' : r.d7, r.id, a.n, a.dev, a.pub, a.indie ? 1 : 0, a.sp ? 1 : 0, a.ai ? 1 : 0, (a.tags ?? []).join('|'), a.price, a.rd, r.rv, r.pct, r.rv7 ?? r.rv1, r.fol, r.fol7 ?? r.fol1, state.chart === 'mostplayed' ? r.peak : r.ccu, steamUrl(r.id)];
    });
  } else {
    headers = ['Rank', '1d_Delta', '7d_Delta', 'App_ID', 'Title', 'Developer', 'Genre', 'Est_Daily', 'Growth_7d', 'Total_Metric', 'Store_URL'];
    lines = selectMobileRows().map((r) => {
      const a = appOf(r.id);
      return [r.rank, r.d1, r.n7 ? 'NEW' : r.d7, r.id, a.n ?? r.id, a.d, a.g, estDaily(r), r.g7 ?? r.g1, r.m, storeUrl(r.id, state.region)];
    });
  }
  const csv = [headers.join(','), ...lines.map((l) => l.map(csvEsc).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `game-trends_${state.store}_${state.region}_${state.chart}_${state.view}_${(isSteam() ? index.steam : index).date}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------- chi tiết
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function lineDs(label, data, color, fill = false) {
  return {
    label, data, tension: 0.3, pointRadius: data.filter((v) => v != null).length <= 3 ? 4 : 0, pointHoverRadius: 5, pointHitRadius: 12, borderWidth: 2.5,
    borderColor: color, pointBackgroundColor: color, pointBorderColor: css('--panel'), pointBorderWidth: 2,
    fill: fill ? 'origin' : false,
    backgroundColor: fill ? (c) => {
      const { ctx, chartArea } = c.chart;
      if (!chartArea) return 'transparent';
      const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
      g.addColorStop(0, `${color}44`); g.addColorStop(1, `${color}00`);
      return g;
    } : color,
  };
}
function chartOpts(y) {
  return {
    maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false } },
    scales: {
      y: { ticks: { color: css('--muted'), precision: 0, callback: (v) => cf.format(v) }, grid: { color: css('--line') }, ...y },
      x: { ticks: { color: css('--muted'), maxRotation: 0, autoSkip: true }, grid: { display: false } },
    },
  };
}
function drawCharts(r, metric) {
  histChart?.destroy();
  metricChart?.destroy();
  $('#metricBox').hidden = !metric;
  if (!window.Chart) return;
  histChart = new Chart($('#histChart'), {
    type: 'line',
    data: { labels: current.dates.map((d) => fmtDate(d, true)), datasets: [lineDs(t('rank'), r.hist, css('--accent'))] },
    options: chartOpts({ reverse: true, min: 1 }),
  });
  if (metric) {
    $('#metricTitle').textContent = metric.label;
    metricChart = new Chart($('#metricChart'), {
      type: 'line',
      data: { labels: current.dates.map((d) => fmtDate(d, true)), datasets: [lineDs(metric.label, metric.data, css('--up'), true)] },
      options: chartOpts({}),
    });
  }
}
const stat = (k, v, title = '') => `<div class="stat"${title ? ` title="${esc(title)}"` : ''}><div class="k">${k}</div><div class="v">${v}</div></div>`;
function showDialog(id) {
  const dlg = $('#detail');
  $('#charts').hidden = false;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  dlg.dataset.id = id;
}

function openDetail(id) {
  if (isTapTap()) return;
  const r = current.rows.find((x) => String(x.id) === String(id));
  if (!r) return;
  if (isSteam()) return openSteamDetail(r);
  const a = appOf(id);
  const isGlobal = state.region === 'global';
  const where = isGlobal ? t('global') : countryName(state.region);
  $('#dlgTag').textContent = `${PLATFORM[state.store]} · ${where}`;
  const q = encodeURIComponent(a.n ?? id);
  $('#detailBody').innerHTML = `
    <div class="d-head">
      <img src="${esc(a.i)}" alt="">
      <div>
        <h2>${esc(a.n ?? id)}${a.sc ? `<span class="score-pill">★ ${a.sc}</span>` : ''}</h2>
        <div class="flat">${esc(a.d)} · ${esc(a.g ?? '—')}${a.rd ? ` · ${t('released')} ${esc(fmtDate(a.rd))}` : ''}</div>
        <a href="${storeUrl(id, state.region)}" target="_blank" rel="noopener">${t('openOn', { s: PLATFORM[state.store] })} ↗</a>
      </div>
    </div>
    <div class="stats">
      ${stat(t('rankIn', { w: where }), `#${r.rank}`)}
      ${stat(t('vs7'), deltaHtml(r.d7, r.n7))}
      ${stat(t('colTotal', { m: metricName() }), r.m == null ? '—' : nf.format(r.m))}
      ${stat(t('plus1', { m: metricName() }), growthHtml(r.g1))}
      ${stat(t('plus7', { m: metricName() }), growthHtml(r.g7))}
      ${state.chart !== 'paid' ? stat(estLabel(), estHtml(estDaily(r)), t('estTip')) : ''}
      ${a.iap ? stat('IAP', esc(iapText(a.iap) ?? t('yes'))) : ''}
      ${a.ads != null ? stat(t('ads'), a.ads ? t('hasAds') : t('noAds')) : ''}
      ${a.sz ? stat(t('size'), `${a.sz} MB`) : ''}
    </div>
    ${a.nets?.length ? `<div class="nets"><span class="spy-label">app-ads.txt</span>${a.nets.map((n) => `<span class="net-chip">${esc(n)}</span>`).join('')}</div>` : ''}
    <div class="spy-bar">
      <span class="spy-label">Ad Spy</span>
      <a class="spy-btn" href="https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&q=${q}" target="_blank" rel="noopener">Meta Ad Library ↗</a>
      <a class="spy-btn" href="${a.gads?.id ? `https://adstransparency.google.com/advertiser/${encodeURIComponent(a.gads.id)}?region=anywhere` : `https://adstransparency.google.com/?region=anywhere&text=${encodeURIComponent(a.d ?? a.n ?? id)}`}" target="_blank" rel="noopener">Google Ads${a.gads?.c ? ` (${a.gads.c})` : ''} ↗</a>
      <a class="spy-btn" href="https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en?keyword=${q}" target="_blank" rel="noopener">TikTok Top Ads ↗</a>
    </div>
    ${isGlobal ? `<div class="ccs d-ccs">${r.countries.map(([cc, k]) => `<span class="cc${k <= 10 ? ' top10' : ''}">${esc(countryName(cc))} <b>#${k}</b></span>`).join('')}</div>` : ''}`;
  showDialog(String(id));
  renderListing(String(id), a);
  drawCharts(r, null);
}

function openSteamDetail(r) {
  const id = String(r.id);
  const a = appOf(id);
  const c = steamChart();
  const range = (v, lo, hi) => (v ? `${cf.format(v * lo)}–${cf.format(v * hi)}` : '—');
  const where = state.region === 'global' ? t('global') : countryName(state.region);
  $('#dlgTag').textContent = `Steam · ${chartLabel(c.key)} · ${where}`;
  $('#detailBody').innerHTML = `
    ${a.h ? `<div class="d-hero"><img class="header-img" src="${esc(a.h)}" alt=""></div>` : ''}
    <div class="d-head steam">
      <div>
        <h2>${esc(a.n ?? id)}${steamBadges(a, r)}</h2>
        <div>${esc(a.dev ?? '—')}${a.pub && a.pub !== a.dev ? ` · ${t('publishedBy')} ${esc(a.pub)}` : ''}</div>
        <div class="flat">${esc((a.tags ?? []).join(' · '))}</div>
        <div>${esc(a.price ?? '')}${a.price ? ' · ' : ''}${a.cs ? t('expected') : t('released')} ${esc(a.rd ?? '—')} · ${t('trackedSince')} ${esc(fmtDate(a.first))}</div>
        <a href="${steamUrl(id)}" target="_blank" rel="noopener">${t('openOn', { s: 'Steam' })} ↗</a> ·
        <a href="https://steamdb.info/app/${id}/" target="_blank" rel="noopener">SteamDB ↗</a>
        ${a.demo ? ` · <a href="${steamUrl(a.demo)}" target="_blank" rel="noopener">Demo ↗</a>` : ''}
      </div>
    </div>
    <div class="stats">
      ${stat(t('rankIn', { w: where }), `#${r.rank}`)}
      ${stat(t('vs7'), deltaHtml(r.d7, r.n7))}
      ${a.cs ? '' : stat(t('reviews'), r.rv == null ? '—' : `${nf.format(r.rv)} ${pctHtml(r.rv ? r.pct : null)}`)}
      ${a.cs ? '' : stat(t('reviews7'), growthHtml(r.rv7 ?? r.rv1))}
      ${a.cs ? '' : stat(t('estSales'), range(r.rv, 30, 60), t('estSalesTip'))}
      ${stat(t('followers'), r.fol == null ? '—' : nf.format(r.fol))}
      ${stat(t('followers7'), growthHtml(r.fol7 ?? r.fol1))}
      ${a.cs ? stat(t('estWishlist'), range(r.fol, 7, 10), t('estWishlistTip')) : ''}
      ${a.cs ? '' : stat(c.key === 'mostplayed' ? t('peakToday') : t('ccuNow'), nf.format((c.key === 'mostplayed' ? r.peak : r.ccu) ?? 0))}
    </div>
    ${a.rdh?.length ? `<p class="hint">${t('delayHistory')}: ${a.rdh.map((h) => `${esc(fmtDate(h.t))}: ${esc(h.from)} → ${esc(h.to)}`).join(' · ')}</p>` : ''}
    <div class="spy-bar">
      <span class="spy-label">Ad Spy</span>
      <a class="spy-btn" href="https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&q=${encodeURIComponent(a.n ?? id)}" target="_blank" rel="noopener">Meta Ad Library ↗</a>
      <a class="spy-btn" href="https://www.youtube.com/results?search_query=${encodeURIComponent(`${a.n ?? id} trailer`)}" target="_blank" rel="noopener">YouTube ↗</a>
    </div>
    ${r.countries ? `<div class="ccs d-ccs">${r.countries.map(([cc, k]) => `<span class="cc${k <= 10 ? ' top10' : ''}">${esc(countryName(cc))} <b>#${k}</b></span>`).join('')}</div>` : ''}`;
  showDialog(id);
  renderSteamListing(id);
  drawCharts(r, a.cs ? { label: t('followers'), data: r.hfol } : { label: t('reviews'), data: r.hrv });
}

// ---------------------------------------------------------------- store listing
// Đổi kích thước ảnh qua URL: Apple (mzstatic) dùng hậu tố /WxHbb.jpg, Google dùng =wN / =hN.
function imgUrl(u, store, big) {
  if (store === 'ios') return u.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, big ? '/2000x2000bb.jpg' : '/0x480h.jpg');
  return `${u.replace(/=[whs]\d+.*$/, '')}=${big ? 'h1600' : 'h400'}`;
}
const ytWatch = (u) => { const m = u?.match(/embed\/([\w-]+)/); return m ? `https://www.youtube.com/watch?v=${m[1]}` : u; };
const shotsHtml = (shots, store) => `<div class="shots">${shots.map((s) => `<a href="${esc(imgUrl(s, store, true))}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(imgUrl(s, store, false))}" alt=""></a>`).join('')}</div>`;
function histogramHtml(hist) {
  if (!hist || typeof hist !== 'object') return '';
  const stars = [5, 4, 3, 2, 1];
  const total = stars.reduce((s, k) => s + (hist[k] ?? 0), 0);
  if (!total) return '';
  return `<div class="hist-bars">${stars.map((k) => {
    const c = hist[k] ?? 0;
    return `<div class="hist-row"><span>${k}★</span><div class="hist-track"><div class="hist-fill" style="width:${((c / total) * 100).toFixed(1)}%"></div></div><span class="num">${cf.format(c)}</span></div>`;
  }).join('')}</div>`;
}
async function renderListing(id, a) {
  const box = $('#listing');
  const store = state.store;
  const h = `<h3>${t('listing')}</h3>`;
  if (!a.ls) { box.innerHTML = `${h}<p class="hint">${t(store === 'android' ? 'noListingAndroid' : 'noListing')}</p>`; return; }
  box.innerHTML = `${h}<p class="hint">${t('loading')}</p>`;
  try {
    const l = await getJson(`data/listing/${store}/${encodeURIComponent(id)}.json`);
    if ($('#detail').dataset.id !== id) return;
    const meta = [
      l.ver && `${t('version')} ${esc(l.ver)}`,
      l.vd && `${t('updatedLower')} ${esc(fmtDate(l.vd))}`,
      t('setSince', { d: fmtDate(l.t) }),
      store === 'ios' && l.cc && `storefront ${esc(l.cc.toUpperCase())}`,
    ].filter(Boolean).join(' · ');
    box.innerHTML = `${h}
      <p class="hint">${meta}${l.vid ? ` · <a href="${esc(ytWatch(l.vid))}" target="_blank" rel="noopener">${t('watchVideo')} ↗</a>` : ''}</p>
      ${l.sum ? `<p class="summary">${esc(l.sum)}</p>` : ''}
      ${l.rn ? `<details class="old-set"><summary>${t('whatsNew')}</summary><div class="rel-notes">${esc(l.rn)}</div></details>` : ''}
      ${histogramHtml(l.hist)}
      ${l.hd ? `<a href="${esc(imgUrl(l.hd, store, true))}" target="_blank" rel="noopener"><img class="header-img" loading="lazy" src="${esc(imgUrl(l.hd, store, false))}" alt=""></a>` : ''}
      ${shotsHtml(l.s, store)}
      ${(l.h ?? []).map((x) => `<details class="old-set"><summary>${t('oldSet', { d: fmtDate(x.t) })}</summary>${shotsHtml(x.s, store)}</details>`).join('')}`;
  } catch {
    box.innerHTML = `${h}<p class="hint">${t('listingFail')}</p>`;
  }
}
async function renderSteamListing(id) {
  const box = $('#listing');
  box.innerHTML = `<h3>${t('storePage')}</h3><p class="hint">${t('loading')}</p>`;
  try {
    const l = await getJson(`data/listing/steam/${id}.json`);
    if ($('#detail').dataset.id !== id) return;
    box.innerHTML = `<h3>${t('storePage')}</h3>
      ${l.sd ? `<p class="summary">${esc(l.sd)}</p>` : ''}
      ${l.ai != null ? `<div class="ai-note"><b>${t('aiTitle')}</b><p>${esc(l.ai || t('aiNoText'))}</p><span>${t('aiChecked', { d: fmtDate(l.ait) })}</span></div>` : ''}
      ${l.s?.length ? `<div class="shots">${l.s.map((f) => `<a href="${esc(steamShot(f, true))}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(steamShot(f, false))}" alt=""></a>`).join('')}</div>` : ''}`;
  } catch {
    box.innerHTML = '';
  }
}

async function openKeywords() {
  $('#dlgTag').textContent = t('kwTitle');
  $('#charts').hidden = true;
  $('#listing').innerHTML = '';
  $('#detailBody').innerHTML = `<p class="hint">${t('loading')}</p>`;
  const dlg = $('#detail');
  dlg.dataset.id = '';
  if (!dlg.open) dlg.showModal();
  try {
    const kw = await getJson('data/keywords.json');
    $('#detailBody').innerHTML = `
      <p class="hint">${t('kwHint', { d: fmtDate(kw.date) })}</p>
      <div class="kw-grid">
        ${Object.entries(kw.seeds ?? {}).map(([seed, list]) => `
          <div><div class="spy-label">${esc(seed)}</div>
            <div class="ccs d-ccs">${list.map((x) => `<span class="cc">${esc(x.term)} <b>${x.score}</b></span>`).join('')}</div>
          </div>`).join('')}
      </div>`;
  } catch {
    $('#detailBody').innerHTML = `<p class="hint">${t('kwNone')}</p>`;
  }
}

// ---------------------------------------------------------------- controls
function syncControls() {
  const tt = isTapTap();
  const charts = isSteam()
    ? (index.steam?.charts ?? []).map((c) => c.key)
    : tt ? [] : index.charts;
  if (!tt && !charts.includes(state.chart)) state.chart = charts[0] ?? '';
  $('#chart').innerHTML = charts.map((k) => `<button data-v="${k}">${esc(chartLabel(k))}</button>`).join('');
  const views = viewsFor();
  if (!views.some(([k]) => k === state.view)) state.view = 'top';
  $('#view').innerHTML = `${views.map(([k, l]) => `<button data-v="${k}">${esc(l)}</button>`).join('')}<span class="ink" aria-hidden="true"></span>`;
  document.body.dataset.store = state.store;

  const visible = STORES.filter((s) => (s === 'taptap' ? index.hasTapTap : true));
  $('#taptapBtn').hidden = !index.hasTapTap;
  $('#store').style.setProperty('--n', visible.length);
  $('#store').style.setProperty('--i', Math.max(0, visible.indexOf(state.store)));
  for (const k of ['store', 'chart', 'view']) document.querySelectorAll(`#${k} button`).forEach((b) => b.classList.toggle('on', b.dataset.v === state[k]));

  $('#fRegion').hidden = tt;
  $('#fChart').hidden = tt;
  $('#fGenre').hidden = tt;
  $('#kwBtn').hidden = !(isMobile() && index.hasKeywords);

  if (!tt) {
    const regions = [{ cc: 'global' }, ...(isSteam()
      ? (steamChart()?.perCountry ? index.steam.countries : [])
      : index.countries.filter((c) => c.stores.includes(state.store)))];
    if (!regions.some((r) => r.cc === state.region)) state.region = 'global';
    $('#region').disabled = regions.length < 2;
    $('#region').innerHTML = regions.map((r) => `<option value="${r.cc}" ${r.cc === state.region ? 'selected' : ''}>${r.cc === 'global' ? `🌍 ${esc(t('global'))}` : `${esc(countryName(r.cc))} (${r.cc.toUpperCase()})`}</option>`).join('');
    const genres = isSteam() ? STEAM_FILTERS() : index.genres[state.store] ?? [];
    if (state.genre && !genres.some((g) => g.key === state.genre)) state.genre = '';
    $('#genre').innerHTML = `<option value="">${esc(t('allGames'))}</option>${genres.map((g) => `<option value="${g.key}" ${g.key === state.genre ? 'selected' : ''}>${esc(g.label)}</option>`).join('')}`;
    $('#fGenre').hidden = !genres.length;
    $('#genreLabel').textContent = t(isSteam() ? 'indieFilter' : 'genre');
  }
  $('#q').value = state.q;
}

function showError(msg) {
  $('#tbl thead').innerHTML = '';
  $('#tbl tbody').innerHTML = '';
  $('#kpis').innerHTML = '';
  $('#hint').textContent = '';
  $('#count').textContent = '';
  $('#empty').hidden = false;
  $('#empty').textContent = t('noDataFor', { e: msg });
}

async function load() {
  if ($('#detail').open) $('#detail').close();
  syncControls();
  moveInk();
  writeHash();
  animateRows = true;
  $('#tbl tbody').innerHTML = Array.from({ length: 8 }, () => '<tr class="sk"><td colspan="12"><div class="sk-row"><i></i><i></i><i></i><i></i></div></td></tr>').join('');
  $('#empty').hidden = true;
  try {
    if (isTapTap()) {
      taptapData = await getJson('data/taptap.json');
    } else if (isSteam()) {
      if (!index.steam) throw new Error(t('noSteam'));
      apps.steam ??= await getJson('data/steam/apps.json');
      current = await getJson(`data/steam/${state.region}_${state.chart}_${steamVariant()}.json`);
    } else {
      current = await getJson(`data/${state.store}/${state.region}_${state.chart}_${state.genre || 'all'}.json`);
    }
    renderStatus();
    render();
  } catch (e) {
    renderStatus();
    showError(e.message);
  }
}

function bindSeg(id) {
  $(`#${id}`).addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (!v || v === state[id]) return;
    state[id] = v;
    sortState.key = null;
    if (id === 'view') { syncControls(); moveInk(); writeHash(); animateRows = true; render(); } else load();
  });
}

function setLang(l) {
  if (l === lang) return;
  lang = l;
  localStorage.setItem('gt_lang', l);
  setLocale();
  applyStatic();
  syncControls();
  moveInk();
  renderStatus();
  if ($('#detail').open) $('#detail').close();
  if (current || taptapData) render();
}

async function init() {
  applyStatic();
  initTheme();
  readHash();
  [index, apps] = await Promise.all([getJson('data/index.json'), getJson('data/apps.json')]);

  ['store', 'chart', 'view'].forEach(bindSeg);
  $('#lang').addEventListener('click', (e) => { const v = e.target.closest('button')?.dataset.v; if (v) setLang(v); });
  $('#region').addEventListener('change', (e) => { state.region = e.target.value; sortState.key = null; load(); });
  $('#genre').addEventListener('change', (e) => { state.genre = e.target.value; sortState.key = null; load(); });
  let timer;
  $('#q').addEventListener('input', (e) => { clearTimeout(timer); timer = setTimeout(() => { state.q = e.target.value; writeHash(); render(); }, 150); });
  $('#tbl thead').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-sort]');
    if (!th) return;
    const k = th.dataset.sort;
    if (sortState.key === k) sortState.dir = sortState.dir === 'asc' ? 'desc' : 'asc';
    else { sortState.key = k; sortState.dir = k === 'rank' ? 'asc' : 'desc'; }
    render();
  });
  $('#tbl tbody').addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    const tr = e.target.closest('tr[data-id]');
    if (tr) openDetail(tr.dataset.id);
  });
  $('#kpis').addEventListener('click', (e) => {
    const b = e.target.closest('.kpi');
    if (b?.dataset.id) openDetail(b.dataset.id);
    else if (b?.dataset.view) { state.view = b.dataset.view; sortState.key = null; syncControls(); moveInk(); writeHash(); animateRows = true; render(); }
  });
  $('#detail').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $('#exportBtn').addEventListener('click', exportCsv);
  $('#kwBtn').addEventListener('click', openKeywords);
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== $('#q') && !$('#detail').open) { e.preventDefault(); $('#q').focus(); }
    else if (e.key === 'Escape' && document.activeElement === $('#q')) $('#q').blur();
  });
  window.addEventListener('hashchange', () => { readHash(); load(); });
  window.addEventListener('resize', moveInk);
  await load();
  requestAnimationFrame(() => { $('#store').classList.add('ready'); $('#view').classList.add('ready'); moveInk(); }); // không trượt pill ở lần tải đầu
}

init().catch((e) => {
  $('#status').innerHTML = `<span class="status bad"><i class="dot"></i><span>${esc(t('loadFail'))}</span></span>`;
  $('#status').title = e.message;
});
