const $ = (s) => document.querySelector(s);
const nf = new Intl.NumberFormat('vi-VN');
const cf = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 });
const GLOBAL_TOP = 200;

const state = { store: 'android', region: 'global', chart: 'free', view: 'top', genre: '', q: '' };
let index, apps, current, histChart, metricChart;
const STORES = ['android', 'ios', 'steam'];
const cache = new Map();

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
const appOf = (id) => apps[state.store][id] ?? {};
const storeUrl = (id, cc) => state.store === 'ios'
  ? `https://apps.apple.com/${cc === 'global' ? 'us' : cc}/app/id${id}`
  : `https://play.google.com/store/apps/details?id=${encodeURIComponent(id)}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const metricName = () => (state.store === 'ios' ? 'đánh giá' : 'lượt cài');
const countryName = (cc) => index.countries.find((c) => c.cc === cc)?.name ?? cc.toUpperCase();

function deltaHtml(d, isEntry) {
  if (isEntry) return '<span class="up" title="Không có trong top kỳ trước">▲ mới</span>';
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
  const d = pts.map(([i, r], k) => `${k ? 'L' : 'M'}${((i / n) * w).toFixed(1)},${(((r - 1) / (max - 1)) * (h - 2) + 1).toFixed(1)}`).join('');
  const x0 = ((pts[0][0] / n) * w).toFixed(1), x1 = ((pts.at(-1)[0] / n) * w).toFixed(1);
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="area" d="${d}L${x1},${h}L${x0},${h}Z"/><path d="${d}"/></svg>`;
}

// ---------------------------------------------------------------- views
function chartLimit() { return current?.limit ?? GLOBAL_TOP; }
const genreLabel = () => index.genres[state.store].find((g) => g.key === state.genre)?.label;

function selectRows() {
  let rows = current.rows;
  const q = state.q.trim().toLowerCase();
  if (q) rows = rows.filter((r) => { const a = appOf(r.id); return `${a.n} ${a.d} ${r.id}`.toLowerCase().includes(q); });

  const L = chartLimit();
  switch (state.view) {
    case 'rising':
      return rows
        .filter((r) => r.n7 || r.d7 > 0)
        .map((r) => ({ r, s: r.n7 ? L + 1 - r.rank : r.d7 }))
        .sort((a, b) => b.s - a.s)
        .map((x) => x.r);
    case 'new':
      return rows.filter((r) => r.isNew);
    case 'growth':
      return rows.filter((r) => (r.g7 ?? r.g1) != null).sort((a, b) => (b.g7 ?? b.g1) - (a.g7 ?? a.g1));
    default:
      return rows;
  }
}

function hintText() {
  const days = index.days;
  const need = (n) => (days < n ? ` Cần ít nhất ${n} ngày dữ liệu (hiện có ${days}) để so sánh.` : '');
  const where = state.region === 'global' ? 'toàn cầu (gộp điểm các quốc gia theo trọng số)' : countryName(state.region);
  const what = state.genre ? `game ${genreLabel()}` : 'game';
  return {
    top: `Top ${chartLimit()} ${what} ${where}.${need(2)}`,
    rising: `Game tăng hạng nhiều nhất so với 7 ngày trước, gồm cả game mới lọt vào top.${need(8)}`,
    new: `Game có mặt hôm nay nhưng không xuất hiện trong top ở bất kỳ ngày nào trong 7 ngày trước.${need(2)}`,
    growth: `Sắp theo số ${metricName()} tăng thêm trong 7 ngày (hoặc 1 ngày nếu chưa đủ 7).${need(2)}`,
  }[state.view];
}

function render() {
  if (state.store === 'steam') return renderSteam();
  const isGlobal = state.region === 'global';
  const growthLabel = state.store === 'ios' ? 'Đánh giá +7n' : 'Lượt cài +7n';

  $('#tbl thead').innerHTML = `<tr>
    <th class="num">#</th>
    <th class="num hide-sm">1 ngày</th>
    <th class="num">7 ngày</th>
    <th>Game</th>
    <th class="hide-sm">Thể loại</th>
    ${isGlobal ? '<th>Quốc gia lọt top</th>' : ''}
    <th class="num">${growthLabel}</th>
    <th class="num hide-sm">Tổng ${metricName()}</th>
    <th class="hide-sm">Hạng ${index.days} ngày</th>
  </tr>`;

  const rows = selectRows();
  const L = chartLimit();
  $('#tbl tbody').innerHTML = rows.map((r, i) => {
    const a = appOf(r.id);
    const hot = !r.isNew && r.d7 >= 20 && r.rank <= 50;
    const ccs = isGlobal
      ? `<td><div class="ccs"><span class="cc"><b>${r.countries.length}</b> nước</span>${r.countries.slice(0, 4).map(([cc, k]) => `<span class="cc" title="${esc(countryName(cc))}">${cc.toUpperCase()} <b>#${k}</b></span>`).join('')}</div></td>`
      : '';
    return `<tr data-id="${esc(r.id)}"${i < 25 ? ` class="a" style="--i:${i}"` : ''}>
      <td class="num rank">${rankHtml(r.rank)}</td>
      <td class="num hide-sm">${deltaHtml(r.d1, false)}</td>
      <td class="num">${deltaHtml(r.d7, r.n7)}</td>
      <td><div class="game"><img loading="lazy" src="${esc(a.i)}" alt=""><div>
        <div class="t">${esc(a.n ?? r.id)}${r.isNew ? '<span class="badge">MỚI</span>' : ''}${hot ? '<span class="badge hot">HOT</span>' : ''}</div>
        <div class="d">${esc(a.d)}</div></div></div></td>
      <td class="genre hide-sm">${esc(a.g ?? '—')}</td>
      ${ccs}
      <td class="num">${growthHtml(r.g7 ?? r.g1)}</td>
      <td class="num hide-sm">${r.m == null ? '—' : cf.format(r.m)}</td>
      <td class="hide-sm">${sparkline(r.hist, L)}</td>
    </tr>`;
  }).join('');
  $('#empty').hidden = rows.length > 0;
  $('#hint').textContent = hintText();
  renderKpis({
    growth: (r) => r.g7 ?? r.g1,
    growthLabel: `${cap(metricName())} tăng nhiều nhất (7 ngày)`,
    wide: false,
  });
  $('#count').textContent = `${rows.length} game`;
  afterRender();
}

// ---------------------------------------------------------------- hiệu ứng
let animateRows = true;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rankHtml = (k) => `<span class="rk${k <= 3 ? ` m${k}` : ''}">${k}</span>`;
const PLATFORM = { android: 'Google Play', ios: 'App Store', steam: 'Steam' };

function afterRender() {
  renderHero();
  const tb = $('#tbl tbody');
  if (animateRows && !reduceMotion) { tb.classList.remove('enter'); void tb.offsetWidth; tb.classList.add('enter'); }
  animateRows = false;
  // Số KPI chạy từ 0 lên giá trị thật.
  document.querySelectorAll('#kpis [data-n]').forEach((el) => {
    const target = Number(el.dataset.n);
    if (reduceMotion || !target) { el.textContent = nf.format(target); return; }
    const t0 = performance.now();
    const step = (t) => { const p = Math.min(1, (t - t0) / 700); el.textContent = nf.format(Math.round(target * (1 - (1 - p) ** 3))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

function renderHero() {
  const chartName = isSteam() ? steamChart()?.label : MOBILE_CHARTS[state.chart] ?? state.chart;
  const region = state.region === 'global' ? 'Toàn cầu' : countryName(state.region);
  const filt = isSteam()
    ? STEAM_FILTERS.find((f) => f.key === state.genre)?.label
    : index.genres[state.store]?.find((g) => g.key === state.genre)?.label;
  $('#heroEyebrow').textContent = `${PLATFORM[state.store]} · Bảng xếp hạng`;
  $('#heroTitle').innerHTML = `${esc(chartName)} <span class="sep">/</span> ${esc(region)}${filt ? ` <span class="sep">/</span> <span class="hl">${esc(filt)}</span>` : ''}`;
  const [y, m, d] = current.date.split('-');
  $('#heroDate').textContent = `${d}/${m}/${y}`;
}

function moveInk() {
  const on = $('#view button.on'), ink = $('#view .ink');
  if (!on || !ink) return;
  ink.style.width = `${on.offsetWidth}px`;
  ink.style.transform = `translateX(${on.offsetLeft}px)`;
}

const ICONS = {
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
  rise: '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>',
  rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2"/><path d="M9 12l3 3c4-2 7-6 8-12-6 1-10 4-12 8z"/><circle cx="15" cy="9" r="1.5"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;

// ---------------------------------------------------------------- KPI
// Tóm tắt toàn bảng đang chọn (không phụ thuộc tab xem), mỗi ô có thể bấm để mở game.
function renderKpis({ growth, growthLabel, wide, rows = current.rows }) {
  const best = (f) => rows.reduce((b, r) => { const v = f(r); return v != null && v > 0 && (b == null || v > b.v) ? { r, v } : b; }, null);
  const rise = best((r) => (r.n7 ? null : r.d7));
  const grow = best(growth);
  const nNew = rows.filter((r) => r.isNew).length;
  const game = (x, val) => {
    const a = appOf(x.r.id);
    return `<div class="g"><img class="${wide ? 'wide' : ''}" src="${esc(a.i)}" alt=""><div style="min-width:0"><div class="n">${esc(a.n ?? x.r.id)}</div><div class="s">#${x.r.rank} · ${val}</div></div></div>`;
  };
  const tile = (k, body, ic, tone, id) => {
    const head = `<div class="kh"><span class="ki ${tone}">${icon(ic)}</span><span class="k">${k}</span></div>`;
    return id != null
      ? `<button class="kpi" data-id="${esc(id)}">${head}${body}<span class="go" aria-hidden="true">→</span></button>`
      : `<div class="kpi">${head}${body}</div>`;
  };
  const days = (isSteam() ? index.steam : index).days;
  const na = (n) => `<div class="v flat">—</div><div class="sub">Cần ít nhất ${n} ngày dữ liệu (hiện có ${days})</div>`;
  $('#kpis').innerHTML = [
    tile('Game trong bảng', `<div class="v" data-n="${rows.length}">0</div><div class="sub">Dữ liệu ngày ${esc(current.date)}</div>`, 'list', 't1'),
    tile('Mới vào bảng (7 ngày)', days < 2 ? na(2) : `<div class="v" data-n="${nNew}">0</div><div class="sub">Không có mặt trong 7 ngày trước</div>`, 'spark', 't2'),
    tile('Tăng hạng mạnh nhất (7 ngày)', rise ? game(rise, `<span class="up">▲ ${rise.v}</span>`) : na(8), 'rise', 't3', rise?.r.id),
    tile(growthLabel, grow ? game(grow, `<span class="up">+${cf.format(grow.v)}</span>`) : na(2), 'rocket', 't4', grow?.r.id),
  ].join('');
}

// ---------------------------------------------------------------- detail
function openDetail(id) {
  const r = current.rows.find((x) => String(x.id) === id);
  if (!r) return;
  if (state.store === 'steam') return openSteamDetail(r);
  const a = appOf(id);
  const isGlobal = state.region === 'global';
  $('#detailBody').innerHTML = `
    <div class="d-head">
      <img src="${esc(a.i)}" alt="">
      <div>
        <h2>${esc(a.n ?? id)}</h2>
        <div>${esc(a.d)} · ${esc(a.g ?? '—')}${a.rd ? ` · phát hành ${esc(a.rd)}` : ''}</div>
        <a href="${storeUrl(id, state.region)}" target="_blank" rel="noopener">Mở trên ${state.store === 'ios' ? 'App Store' : 'Google Play'} ↗</a>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><div class="k">Hạng ${isGlobal ? 'toàn cầu' : countryName(state.region)}</div><div class="v">#${r.rank}</div></div>
      <div class="stat"><div class="k">So với 7 ngày</div><div class="v">${deltaHtml(r.d7, r.n7)}</div></div>
      <div class="stat"><div class="k">Tổng ${metricName()}</div><div class="v">${r.m == null ? '—' : nf.format(r.m)}</div></div>
      <div class="stat"><div class="k">${cap(metricName())} +1 ngày</div><div class="v">${growthHtml(r.g1)}</div></div>
      <div class="stat"><div class="k">${cap(metricName())} +7 ngày</div><div class="v">${growthHtml(r.g7)}</div></div>
    </div>
    ${isGlobal ? `<div class="ccs d-ccs">${r.countries.map(([cc, k]) => `<span class="cc">${esc(countryName(cc))} <b>#${k}</b></span>`).join('')}</div>` : ''}`;

  const dlg = $('#detail');
  dlg.showModal();
  dlg.scrollTop = 0;
  dlg.dataset.id = id;
  renderListing(id, a);
  $('#metricBox').hidden = true;
  metricChart?.destroy();
  if (!window.Chart) return;
  histChart?.destroy();
  const css = getComputedStyle(document.documentElement);
  histChart = new Chart($('#histChart'), {
    type: 'line',
    data: {
      labels: current.dates,
      datasets: [{
        label: 'Hạng', data: r.hist, spanGaps: false, tension: 0.25, pointRadius: 2,
        borderColor: css.getPropertyValue('--accent').trim(), backgroundColor: css.getPropertyValue('--accent').trim(),
      }],
    },
    options: {
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { reverse: true, min: 1, suggestedMax: Math.min(chartLimit(), Math.max(...r.hist.filter(Boolean)) + 5), ticks: { precision: 0, color: css.getPropertyValue('--muted').trim() }, grid: { color: css.getPropertyValue('--line').trim() } },
        x: { ticks: { color: css.getPropertyValue('--muted').trim(), maxRotation: 0, autoSkip: true }, grid: { display: false } },
      },
    },
  });
}

// ---------------------------------------------------------------- store listing
// Đổi kích thước ảnh qua URL: Apple (mzstatic) dùng hậu tố /WxHbb.jpg, Google dùng =wN / =hN.
function imgUrl(u, store, big) {
  if (store === 'ios') return u.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, big ? '/2000x2000bb.jpg' : '/0x480h.jpg');
  return `${u.replace(/=[whs]\d+.*$/, '')}=${big ? 'h1600' : 'h400'}`;
}
const ytWatch = (u) => { const m = u?.match(/embed\/([\w-]+)/); return m ? `https://www.youtube.com/watch?v=${m[1]}` : u; };

function shotsHtml(shots, store) {
  return `<div class="shots">${shots.map((s) => `<a href="${esc(imgUrl(s, store, true))}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(imgUrl(s, store, false))}" alt=""></a>`).join('')}</div>`;
}

async function renderListing(id, a) {
  const box = $('#listing');
  const store = state.store;
  if (!a.ls) {
    box.innerHTML = `<h3>Ảnh store listing</h3><p class="hint">Chưa có ảnh cho game này${store === 'android' ? ' (Android chỉ lấy chi tiết cho các game top đầu mỗi bảng)' : ''}.</p>`;
    return;
  }
  box.innerHTML = '<h3>Ảnh store listing</h3><p class="hint">Đang tải…</p>';
  try {
    const l = await getJson(`data/listing/${store}/${encodeURIComponent(id)}.json`);
    if ($('#detail').dataset.id !== id) return; // người dùng đã mở game khác
    const meta = [
      l.ver && `Phiên bản ${esc(l.ver)}`,
      l.vd && `cập nhật ${esc(l.vd)}`,
      `bộ ảnh này từ ${esc(l.t)}`,
      store === 'ios' && l.cc && `storefront ${esc(l.cc.toUpperCase())}`,
    ].filter(Boolean).join(' · ');
    box.innerHTML = `
      <h3>Ảnh store listing</h3>
      <p class="hint">${meta}${l.vid ? ` · <a href="${esc(ytWatch(l.vid))}" target="_blank" rel="noopener">Xem video ↗</a>` : ''}</p>
      ${l.sum ? `<p class="summary">${esc(l.sum)}</p>` : ''}
      ${l.hd ? `<a href="${esc(imgUrl(l.hd, store, true))}" target="_blank" rel="noopener"><img class="header-img" loading="lazy" src="${esc(imgUrl(l.hd, store, false))}" alt=""></a>` : ''}
      ${shotsHtml(l.s, store)}
      ${(l.h ?? []).map((h) => `<details class="old-set"><summary>Bộ ảnh cũ (từ ${esc(h.t)})</summary>${shotsHtml(h.s, store)}</details>`).join('')}`;
  } catch {
    box.innerHTML = '<h3>Ảnh store listing</h3><p class="hint">Không tải được ảnh.</p>';
  }
}

// ---------------------------------------------------------------- Steam
const STEAM_FILTERS = [{ key: 'indie', label: 'Chỉ Indie' }, { key: 'selfpub', label: 'Indie tự phát hành' }];
const STEAM_ASSET = 'https://shared.fastly.steamstatic.com/store_item_assets/';
// Bảng có bản Indie lấy thẳng từ Steam (thứ hạng riêng trong nhóm Indie); Most Played thì lọc phía giao diện.
const steamVariant = () => (state.genre && state.chart !== 'mostplayed' ? 'indie' : 'all');
const steamUrl = (id) => `https://store.steampowered.com/app/${id}/`;
const steamShot = (f, big) => STEAM_ASSET + (big ? f : f.replace(/\.jpg(\?|$)/, '.600x338.jpg$1'));
const DAY = 86_400_000;
const pctHtml = (p) => (p == null ? '' : `<span class="${p >= 80 ? 'up' : p < 50 ? 'down' : 'flat'}">${p}%</span>`);

function steamBadges(a, r) {
  const hot = !r.isNew && r.d7 >= 20 && r.rank <= 50;
  return [
    a.indie && '<span class="badge indie" title="Có tag Indie trên Steam">INDIE</span>',
    a.indie && a.sp && '<span class="badge indie" title="Developer cũng là publisher">TỰ PH</span>',
    a.demo && '<span class="badge demo" title="Đang có bản demo">DEMO</span>',
    a.rdh?.length && daysAgo(a.rdh[0].t) <= 30 && `<span class="badge" title="Dời từ ${esc(a.rdh[0].from)} sang ${esc(a.rdh[0].to)}">DỜI NGÀY</span>`,
    r.isNew && '<span class="badge">MỚI</span>',
    hot && '<span class="badge hot">HOT</span>',
  ].filter(Boolean).join('');
}
const daysAgo = (d) => (Date.parse(index.steam.date) - Date.parse(d)) / DAY;

function selectSteamRows() {
  let rows = current.rows;
  if (state.genre) rows = rows.filter((r) => { const a = appOf(r.id); return a.indie && (state.genre !== 'selfpub' || a.sp); });
  const q = state.q.trim().toLowerCase();
  if (q) rows = rows.filter((r) => { const a = appOf(r.id); return `${a.n} ${a.dev} ${a.pub} ${(a.tags ?? []).join(' ')} ${r.id}`.toLowerCase().includes(q); });
  const up = steamChart()?.upcoming;
  const L = current.limit;
  const g = (r) => (up ? r.fol7 ?? r.fol1 : r.rv7 ?? r.rv1);
  const now = Date.parse(index.steam.date);
  switch (state.view) {
    case 'rising':
      return rows.filter((r) => r.n7 || r.d7 > 0).map((r) => ({ r, s: r.n7 ? L + 1 - r.rank : r.d7 })).sort((a, b) => b.s - a.s).map((x) => x.r);
    case 'new': return rows.filter((r) => r.isNew);
    case 'growth': return rows.filter((r) => g(r) != null).sort((a, b) => g(b) - g(a));
    case 'fresh': return rows.filter((r) => { const a = appOf(r.id); return !a.cs && a.rt && (now - a.rt * 1000) / DAY <= 60; });
    case 'delay': return rows.filter((r) => appOf(r.id).rdh?.length).sort((a, b) => appOf(b.id).rdh[0].t.localeCompare(appOf(a.id).rdh[0].t));
    default: return rows;
  }
}

function steamHint() {
  const days = index.steam.days;
  const need = (n) => (days < n ? ` Cần ít nhất ${n} ngày dữ liệu (hiện có ${days}) để so sánh.` : '');
  const c = steamChart();
  const where = state.region === 'global' ? (c.perCountry ? 'toàn cầu (gộp điểm các nước theo trọng số)' : 'toàn cầu') : countryName(state.region);
  const indie = state.genre === 'selfpub' ? 'Indie tự phát hành' : state.genre ? 'Indie' : '';
  const base = {
    topsellers: `Top Sellers ${where}: Steam xếp theo doanh thu gần đây.${indie ? ` Bảng ${indie} lấy riêng từ Steam (thứ hạng trong nhóm game có tag Indie).` : ''}`,
    mostplayed: `Most Played: xếp theo số người chơi đỉnh trong ngày.${indie ? ` Đang lọc game ${indie}, giữ thứ hạng gốc.` : ''}`,
    upcoming: `Popular Upcoming: game chưa phát hành, Steam xếp theo lượng wishlist.${indie ? ` Bảng ${indie} lấy riêng từ Steam.` : ''} Follower ≈ wishlist / 7–10.`,
  }[c.key];
  return {
    top: `${base}${need(2)}`,
    rising: `Tăng hạng nhiều nhất so với 7 ngày trước, gồm cả game mới lọt vào bảng.${need(8)}`,
    new: `Có mặt hôm nay nhưng không xuất hiện trong bảng ở bất kỳ ngày nào trong 7 ngày trước.${need(2)}`,
    growth: c.upcoming
      ? `Sắp theo số follower tăng thêm trong 7 ngày (hoặc 1 ngày nếu chưa đủ 7): game sắp ra đang được chú ý nhanh nhất.${need(2)}`
      : `Sắp theo số review tăng thêm trong 7 ngày (hoặc 1 ngày): proxy cho doanh số, khoảng 30–60 bản bán cho mỗi review.${need(2)}`,
    fresh: 'Game phát hành trong 60 ngày gần đây có mặt trong bảng này.',
    delay: 'Game đã đổi ngày phát hành kể từ khi tool bắt đầu theo dõi, mới nhất lên đầu.',
  }[state.view];
}

function renderSteam() {
  const c = steamChart();
  const up = c.upcoming;
  const isGlobal = state.region === 'global' && c.perCountry;
  const ccuLabel = c.key === 'mostplayed' ? 'Peak CCU' : 'CCU';
  $('#tbl thead').innerHTML = `<tr>
    <th class="num">#</th>
    <th class="num hide-sm">1 ngày</th>
    <th class="num">7 ngày</th>
    <th>Game</th>
    <th class="hide-sm">Tag</th>
    <th class="hide-sm">Giá</th>
    <th>Phát hành</th>
    ${isGlobal ? '<th>Quốc gia lọt top</th>' : ''}
    ${up
      ? '<th class="num">Follower</th><th class="num">Follower +7n</th>'
      : `<th class="num">Review</th><th class="num">Review +7n</th><th class="num hide-sm">${ccuLabel}</th>`}
    <th class="hide-sm">Hạng ${index.steam.days} ngày</th>
  </tr>`;

  const rows = selectSteamRows();
  $('#tbl tbody').innerHTML = rows.map((r, i) => {
    const a = appOf(r.id);
    const ccs = isGlobal
      ? `<td><div class="ccs"><span class="cc"><b>${r.countries.length}</b> nước</span>${r.countries.slice(0, 5).map(([cc, k]) => `<span class="cc" title="${esc(countryName(cc))}">${cc.toUpperCase()} <b>#${k}</b></span>`).join('')}</div></td>`
      : '';
    const ccu = c.key === 'mostplayed' ? r.peak : r.ccu;
    const rd = state.view === 'delay' && a.rdh?.length
      ? `<span class="flat"><s>${esc(a.rdh[0].from)}</s></span> → ${esc(a.rdh[0].to)}<div class="d">${esc(a.rdh[0].t)}</div>`
      : esc(a.rd ?? '—');
    return `<tr data-id="${r.id}"${i < 25 ? ` class="a" style="--i:${i}"` : ''}>
      <td class="num rank">${rankHtml(r.rank)}</td>
      <td class="num hide-sm">${deltaHtml(r.d1, false)}</td>
      <td class="num">${deltaHtml(r.d7, r.n7)}</td>
      <td><div class="game steam"><img loading="lazy" src="${esc(a.i)}" alt=""><div>
        <div class="t">${esc(a.n ?? r.id)}${steamBadges(a, r)}</div>
        <div class="d">${esc(a.dev ?? '')}${a.pub && a.pub !== a.dev ? ` · ${esc(a.pub)}` : ''}</div></div></div></td>
      <td class="genre hide-sm tags">${esc((a.tags ?? []).filter((t) => t !== 'Indie').slice(0, 3).join(', ') || '—')}</td>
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
  $('#empty').hidden = rows.length > 0;
  $('#empty').textContent = 'Không có game nào khớp bộ lọc.';
  $('#hint').textContent = steamHint();
  let base = current.rows;
  if (state.genre) base = base.filter((r) => { const a = appOf(r.id); return a.indie && (state.genre !== 'selfpub' || a.sp); });
  renderKpis({
    rows: base,
    growth: up ? (r) => r.fol7 ?? r.fol1 : (r) => r.rv7 ?? r.rv1,
    growthLabel: up ? 'Follower tăng nhiều nhất (7 ngày)' : 'Review tăng nhiều nhất (7 ngày)',
    wide: true,
  });
  $('#count').textContent = `${rows.length} game`;
  afterRender();
}

function openSteamDetail(r) {
  const id = String(r.id);
  const a = appOf(id);
  const c = steamChart();
  const range = (v, lo, hi) => (v ? `${cf.format(v * lo)}–${cf.format(v * hi)}` : '—');
  const stat = (k, v, title = '') => `<div class="stat"${title ? ` title="${esc(title)}"` : ''}><div class="k">${k}</div><div class="v">${v}</div></div>`;
  const where = state.region === 'global' ? 'toàn cầu' : countryName(state.region);
  $('#detailBody').innerHTML = `
    ${a.h ? `<div class="d-hero"><img class="header-img" src="${esc(a.h)}" alt=""></div>` : ''}
    <div class="d-head steam">
      <div>
        <h2>${esc(a.n ?? id)}${steamBadges(a, r)}</h2>
        <div>${esc(a.dev ?? '—')}${a.pub && a.pub !== a.dev ? ` · phát hành bởi ${esc(a.pub)}` : ''}</div>
        <div class="flat">${esc((a.tags ?? []).join(' · '))}</div>
        <div>${esc(a.price ?? '')}${a.price ? ' · ' : ''}${a.cs ? 'dự kiến' : 'phát hành'} ${esc(a.rd ?? '—')} · theo dõi từ ${esc(a.first ?? '—')}</div>
        <a href="${steamUrl(id)}" target="_blank" rel="noopener">Mở trên Steam ↗</a> ·
        <a href="https://steamdb.info/app/${id}/" target="_blank" rel="noopener">SteamDB ↗</a>
        ${a.demo ? ` · <a href="${steamUrl(a.demo)}" target="_blank" rel="noopener">Demo ↗</a>` : ''}
      </div>
    </div>
    <div class="stats">
      ${stat(`Hạng ${c.label} ${where}`, `#${r.rank}`)}
      ${stat('So với 7 ngày', deltaHtml(r.d7, r.n7))}
      ${a.cs ? '' : stat('Review', r.rv == null ? '—' : `${nf.format(r.rv)} ${pctHtml(r.rv ? r.pct : null)}`)}
      ${a.cs ? '' : stat('Review +7 ngày', growthHtml(r.rv7 ?? r.rv1))}
      ${a.cs ? '' : stat('Ước tính bản bán', range(r.rv, 30, 60), 'Ước tính thô: 30–60 bản bán cho mỗi review')}
      ${stat('Follower', r.fol == null ? '—' : nf.format(r.fol))}
      ${stat('Follower +7 ngày', growthHtml(r.fol7 ?? r.fol1))}
      ${a.cs ? stat('Ước tính wishlist', range(r.fol, 7, 10), 'Ước tính thô: wishlist ≈ 7–10 × follower') : ''}
      ${a.cs ? '' : stat(c.key === 'mostplayed' ? 'Peak CCU hôm nay' : 'CCU lúc thu thập', nf.format((c.key === 'mostplayed' ? r.peak : r.ccu) ?? 0))}
    </div>
    ${a.rdh?.length ? `<div class="hint">Lịch sử dời ngày: ${a.rdh.map((h) => `${esc(h.t)}: ${esc(h.from)} → ${esc(h.to)}`).join(' · ')}</div>` : ''}
    ${r.countries ? `<div class="ccs d-ccs">${r.countries.map(([cc, k]) => `<span class="cc">${esc(countryName(cc))} <b>#${k}</b></span>`).join('')}</div>` : ''}`;

  const dlg = $('#detail');
  dlg.showModal();
  dlg.scrollTop = 0;
  dlg.dataset.id = id;
  renderSteamListing(id);
  if (!window.Chart) return;
  histChart?.destroy();
  const css = getComputedStyle(document.documentElement);
  const col = (v) => css.getPropertyValue(v).trim();
  const metric = a.cs ? { label: 'Follower', data: r.hfol } : { label: 'Review', data: r.hrv };
  const scales = (y) => ({
    y: { ticks: { color: col('--muted'), precision: 0, callback: (v) => cf.format(v) }, grid: { color: col('--line') }, ...y },
    x: { ticks: { color: col('--muted'), maxRotation: 0, autoSkip: true }, grid: { display: false } },
  });
  const line = (label, data, color, fill = false) => ({
    label, data, tension: 0.3, pointRadius: data.filter((v) => v != null).length <= 3 ? 4 : 0, pointHoverRadius: 5, pointHitRadius: 12, borderWidth: 2.5, borderColor: color,
    pointBackgroundColor: color, pointBorderColor: col('--panel'), pointBorderWidth: 2,
    fill: fill ? 'origin' : false,
    backgroundColor: fill ? (c) => {
      const { ctx, chartArea } = c.chart;
      if (!chartArea) return 'transparent';
      const g = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
      g.addColorStop(0, `${color}44`); g.addColorStop(1, `${color}00`);
      return g;
    } : color,
  });
  const opts = (y) => ({ maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false } }, scales: scales(y) });
  histChart = new Chart($('#histChart'), {
    type: 'line',
    data: { labels: current.dates, datasets: [line('Hạng', r.hist, col('--accent'))] },
    options: opts({ reverse: true, min: 1 }),
  });
  metricChart?.destroy();
  $('#metricBox').hidden = false;
  $('#metricTitle').textContent = metric.label;
  metricChart = new Chart($('#metricChart'), {
    type: 'line',
    data: { labels: current.dates, datasets: [line(metric.label, metric.data, col('--up'), true)] },
    options: opts({}),
  });
}

async function renderSteamListing(id) {
  const box = $('#listing');
  box.innerHTML = '<h3>Store page</h3><p class="hint">Đang tải…</p>';
  try {
    const l = await getJson(`data/listing/steam/${id}.json`);
    if ($('#detail').dataset.id !== id) return;
    box.innerHTML = `<h3>Store page</h3>
      ${l.sd ? `<p class="summary">${esc(l.sd)}</p>` : ''}
      ${l.s?.length ? `<div class="shots">${l.s.map((f) => `<a href="${esc(steamShot(f, true))}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(steamShot(f, false))}" alt=""></a>`).join('')}</div>` : ''}`;
  } catch {
    box.innerHTML = '';
  }
}

// ---------------------------------------------------------------- controls
const MOBILE_CHARTS = { free: 'Top Free', grossing: 'Top Grossing', paid: 'Top Paid' };
const isSteam = () => state.store === 'steam';
const steamChart = () => index.steam?.charts.find((c) => c.key === state.chart);

function viewsFor() {
  if (!isSteam()) {
    return [['top', 'Bảng xếp hạng'], ['rising', 'Đang lên (7 ngày)'], ['new', 'Mới vào top'],
      ['growth', state.store === 'ios' ? 'Tăng đánh giá' : 'Tăng lượt cài']];
  }
  const up = steamChart()?.upcoming;
  return [['top', 'Bảng xếp hạng'], ['rising', 'Đang lên (7 ngày)'], ['new', 'Mới vào top'],
    up ? ['growth', 'Tăng follower'] : ['growth', 'Tăng review'],
    up ? ['delay', 'Dời ngày phát hành'] : ['fresh', 'Mới phát hành (60 ngày)']];
}

// Chip trạng thái bên phải header: ngày cập nhật ngắn gọn; lỗi thu thập là chip riêng, rê chuột xem chi tiết.
function renderStatus(meta) {
  if (!meta) { $('#status').innerHTML = '<span class="status bad"><i class="dot"></i>Chưa có dữ liệu</span>'; return; }
  const [y, m, d] = meta.date.split('-');
  const errs = meta.errors ?? [];
  $('#status').innerHTML = `<span class="status" title="Dữ liệu ngày ${esc(meta.date)}, lịch sử ${meta.days} ngày (từ ${esc(meta.firstDate)})"><i class="dot"></i><span><span class="long">Cập nhật </span>${d}/${m}<span class="long">/${y} · ${meta.days} ngày</span></span></span>${errs.length
    ? `<span class="status warn" title="${esc(`${errs.length} lỗi ở lần thu thập gần nhất:\n${errs.slice(0, 15).join('\n')}${errs.length > 15 ? '\n…' : ''}`)}">${errs.length} lỗi</span>` : ''}`;
}

function syncControls() {
  // Bảng xếp hạng và tab xem khác nhau giữa mobile và Steam.
  const charts = isSteam()
    ? (index.steam?.charts ?? []).map((c) => [c.key, c.label])
    : index.charts.map((c) => [c, MOBILE_CHARTS[c] ?? c]);
  if (!charts.some(([k]) => k === state.chart)) state.chart = charts[0]?.[0] ?? '';
  $('#chart').innerHTML = charts.map(([k, l]) => `<button data-v="${k}">${esc(l)}</button>`).join('');
  const views = viewsFor();
  if (!views.some(([k]) => k === state.view)) state.view = 'top';
  $('#view').innerHTML = `${views.map(([k, l]) => `<button data-v="${k}">${esc(l)}</button>`).join('')}<span class="ink" aria-hidden="true"></span>`;
  document.body.dataset.store = state.store;
  renderStatus(isSteam() ? index.steam : index);

  $('#store').style.setProperty('--i', Math.max(0, STORES.indexOf(state.store)));
  $('#genreLabel').textContent = isSteam() ? 'Lọc Indie' : 'Thể loại';

  for (const k of ['store', 'chart', 'view']) {
    document.querySelectorAll(`#${k} button`).forEach((b) => b.classList.toggle('on', b.dataset.v === state[k]));
  }
  const regions = [{ cc: 'global', name: '🌍 Toàn cầu' }, ...(isSteam()
    ? (steamChart()?.perCountry ? index.steam.countries : [])
    : index.countries.filter((c) => c.stores.includes(state.store)))];
  if (!regions.some((r) => r.cc === state.region)) state.region = 'global';
  $('#region').disabled = regions.length < 2;
  $('#region').innerHTML = regions.map((r) => `<option value="${r.cc}" ${r.cc === state.region ? 'selected' : ''}>${esc(r.name)}${r.cc === 'global' ? '' : ` (${r.cc.toUpperCase()})`}</option>`).join('');

  const genres = isSteam() ? STEAM_FILTERS : index.genres[state.store] ?? [];
  if (state.genre && !genres.some((g) => g.key === state.genre)) state.genre = '';
  $('#genre').innerHTML = `<option value="">Tất cả game</option>${genres.map((g) => `<option value="${g.key}" ${g.key === state.genre ? 'selected' : ''}>${esc(g.label)}</option>`).join('')}`;
  $('#genre').hidden = !genres.length;
  $('#q').value = state.q;
}

async function load() {
  if ($('#detail').open) $('#detail').close();
  syncControls();
  moveInk();
  writeHash();
  animateRows = true;
  $('#tbl tbody').innerHTML = Array.from({ length: 8 }, () => `<tr class="sk"><td colspan="12"><div class="sk-row"><i></i><i></i><i></i><i></i></div></td></tr>`).join('');
  $('#empty').hidden = true;
  try {
    if (isSteam()) {
      if (!index.steam) throw new Error('chưa có dữ liệu Steam');
      apps.steam ??= await getJson('data/steam/apps.json');
      current = await getJson(`data/steam/${state.region}_${state.chart}_${steamVariant()}.json`);
    } else {
      current = await getJson(`data/${state.store}/${state.region}_${state.chart}_${state.genre || 'all'}.json`);
    }
    render();
  } catch (e) {
    $('#tbl thead').innerHTML = '';
    $('#tbl tbody').innerHTML = '';
    $('#kpis').innerHTML = '';
    $('#hint').textContent = '';
    $('#count').textContent = '';
    $('#empty').hidden = false;
    $('#empty').textContent = `Không có dữ liệu cho lựa chọn này (${e.message}).`;
  }
}

function bindSeg(id) {
  $(`#${id}`).addEventListener('click', (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (!v || v === state[id]) return;
    state[id] = v;
    if (id === 'view') { syncControls(); moveInk(); writeHash(); animateRows = true; render(); } else load();
  });
}

async function init() {
  readHash();
  [index, apps] = await Promise.all([getJson('data/index.json'), getJson('data/apps.json')]);

  ['store', 'chart', 'view'].forEach(bindSeg);
  $('#region').addEventListener('change', (e) => { state.region = e.target.value; load(); });
  $('#genre').addEventListener('change', (e) => { state.genre = e.target.value; load(); });
  let t;
  $('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value; writeHash(); render(); }, 150); });
  $('#kpis').addEventListener('click', (e) => { const b = e.target.closest('.kpi[data-id]'); if (b) openDetail(b.dataset.id); });
  $('#tbl tbody').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) openDetail(tr.dataset.id); });
  $('#detail').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  window.addEventListener('hashchange', () => { readHash(); load(); });
  await load();
  requestAnimationFrame(() => { $('#store').classList.add('ready'); $('#view').classList.add('ready'); moveInk(); }); // không trượt pill ở lần tải đầu
  window.addEventListener('resize', moveInk);
}

init().catch((e) => { $('#status').innerHTML = `<span class="status bad"><i class="dot"></i>Lỗi tải dữ liệu</span>`; $('#status').title = e.message; });
