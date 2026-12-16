// Thu thập dữ liệu Steam hằng ngày (không cần API key):
//  - Top Sellers theo từng nước (Steam Store search, xếp theo doanh thu) + bản chỉ game tag Indie
//  - Most Played (ISteamChartsService, số người chơi đỉnh trong ngày)
//  - Popular Upcoming (game sắp ra xếp theo lượng wishlist) + bản chỉ Indie
//  - Chi tiết mọi game: tag, giá, ngày phát hành, review (IStoreBrowseService/GetItems)
//  - Follower (thành viên community hub, proxy cho wishlist) và CCU lúc thu thập
//  - Khai báo "AI Generated Content" trên trang store (xem steam-ai.mjs)
// Kết quả: data/steam/daily/YYYY-MM-DD.json.gz, data/steam/apps.json, data/steam/ai.json
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile, mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { loadConfig, today, sleep, retry, pool, readJson, writeJson, DATA_DIR } from './lib.mjs';
import { collectAi } from './steam-ai.mjs';

export const STEAM_DIR = path.join(DATA_DIR, 'steam');
const APPS = path.join(STEAM_DIR, 'apps.json');
const UA = 'Mozilla/5.0 (game-trends-tool)';
const INDIE_TAG = 492;
const ASSET = 'https://shared.fastly.steamstatic.com/store_item_assets/';

const cfg = await loadConfig();
const sc = cfg.steam;
const date = process.env.DATE || today();
const snap = { date, v: 1, ranks: { global: {} }, metrics: {}, peak: {}, errors: [] };
const apps = await readJson(APPS, {});

// Hạn chót cho phần follower (chậm nhất, hay bị 429 trên runner GitHub): quá hạn thì dừng và vẫn ghi file.
const STARTED = Date.now();
const DEADLINE = STARTED + (Number(process.env.STEAM_BUDGET_MIN) || sc.budgetMin || 30) * 60_000;

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const fail = (msg) => { snap.errors.push(msg); console.warn('  !', msg); };

// ---------------------------------------------------------------- http
// Ở một số mạng, store.steampowered.com ngắt kết nối TLS của Node (curl vẫn được) → chuyển sang curl cho riêng host đó.
const curlHosts = new Set();
const run = promisify(execFile);
async function getText(url, headers = {}) {
  const host = new URL(url).host;
  if (!curlHosts.has(host)) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, ...headers }, signal: AbortSignal.timeout(30_000) });
      if (res.status === 429) throw Object.assign(new Error(`HTTP 429 ${url}`), { http: true });
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} ${url}`), { http: true });
      return await res.text();
    } catch (e) {
      if (e.http) throw e;
      log(`fetch ${host} lỗi (${e.cause?.code ?? e.message}), chuyển sang curl cho host này`);
      curlHosts.add(host);
    }
  }
  const { stdout } = await run('curl', ['-sSfL', '--compressed', '-A', UA, ...Object.entries(headers).flatMap(([k, v]) => ['-H', `${k}: ${v}`]), '--max-time', '30', url], { maxBuffer: 32 << 20 });
  return stdout;
}
const getJson = async (url) => JSON.parse(await getText(url));
const api = (svc, input) => getJson(`https://api.steampowered.com/${svc}/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`);

// ---------------------------------------------------------------- bảng xếp hạng
/** Steam Store search: trả về appid theo thứ tự hiển thị. */
async function search({ filter, cc, tags, count }) {
  const ids = [];
  for (let start = 0; start < count; start += 100) {
    const url = `https://store.steampowered.com/search/results/?query&start=${start}&count=100&filter=${filter}&cc=${cc}&l=english&infinite=1&category1=998${tags ? `&tags=${tags}` : ''}`;
    const j = await retry(() => getJson(url), { label: `search ${filter} ${cc}${tags ? ' indie' : ''}`, tries: 2, base: 3000 });
    const page = [...(j.results_html ?? '').matchAll(/data-ds-appid="(\d+)"/g)].map((m) => Number(m[1]));
    ids.push(...page);
    if (page.length < 100) break;
    await sleep(800);
  }
  return [...new Set(ids)].slice(0, count);
}

async function collectCharts() {
  // Lượt 2 thử lại các nước lỗi ở lượt 1 (mạng chập chờn / bị giới hạn tạm thời).
  const todo = [];
  for (const { cc } of sc.countries) for (const [key, tags] of [['topsellers', null], ['topsellers_indie', INDIE_TAG]]) todo.push({ cc, key, tags });
  for (let pass = 1; pass <= 2 && todo.length; pass++) {
    if (pass === 2) { log(`thử lại ${todo.length} bảng Top Sellers lỗi`); await sleep(20_000); }
    for (const t of todo.splice(0)) {
      try {
        const ids = await search({ filter: 'topsellers', cc: t.cc, tags: t.tags, count: sc.limit });
        if (ids.length) (snap.ranks[t.cc] ??= {})[t.key] = ids;
      } catch (e) {
        if (pass === 2) fail(e.message); else todo.push(t);
      }
      await sleep(800);
    }
  }
  for (const { cc } of sc.countries) log(`topsellers ${cc}: ${snap.ranks[cc]?.topsellers?.length ?? 0} / indie ${snap.ranks[cc]?.topsellers_indie?.length ?? 0}`);

  for (const [key, tags] of [['upcoming', null], ['upcoming_indie', INDIE_TAG]]) {
    try {
      snap.ranks.global[key] = await search({ filter: 'popularwishlist', cc: 'us', tags, count: sc.upcomingLimit });
    } catch (e) { fail(e.message); }
    await sleep(800);
  }
  log(`upcoming: ${snap.ranks.global.upcoming?.length ?? 0} / indie ${snap.ranks.global.upcoming_indie?.length ?? 0}`);

  try {
    const j = await retry(() => getJson('https://api.steampowered.com/ISteamChartsService/GetMostPlayedGames/v1/'), { label: 'mostplayed' });
    const ranks = j.response?.ranks ?? [];
    snap.ranks.global.mostplayed = ranks.map((r) => r.appid);
    for (const r of ranks) snap.peak[r.appid] = r.peak_in_game;
    log(`mostplayed: ${ranks.length}`);
  } catch (e) { fail(e.message); }
}

// ---------------------------------------------------------------- chi tiết game
const fmtDate = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Ngày phát hành dạng hiển thị, giữ đúng độ chính xác mà dev công bố (ngày / tháng / quý / năm / TBA). */
function releaseText(rel = {}) {
  const t = rel.steam_release_date;
  if (!rel.is_coming_soon) return t ? fmtDate(t) : undefined;
  const d = t ? new Date(t * 1000) : null;
  switch (rel.coming_soon_display) {
    case 'date_full': return d ? fmtDate(t) : 'TBA';
    case 'date_month': return d ? `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : 'TBA';
    case 'date_quarter': return d ? `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${d.getUTCFullYear()}` : 'TBA';
    case 'date_year': return d ? String(d.getUTCFullYear()) : 'TBA';
    default: return rel.custom_release_date_message || 'Coming soon';
  }
}

let tagNames = {};
async function loadTags() {
  try {
    const j = await retry(() => getJson('https://api.steampowered.com/IStoreService/GetTagList/v1/?language=english'), { label: 'taglist' });
    tagNames = Object.fromEntries((j.response?.tags ?? []).map((t) => [t.tagid, t.name]));
  } catch (e) { fail(e.message); }
}

async function collectDetails(ids) {
  let ok = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);
    try {
      const j = await retry(() => api('IStoreBrowseService/GetItems', {
        ids: batch.map((appid) => ({ appid })),
        context: { language: 'english', country_code: 'US' },
        data_request: {
          include_basic_info: true, include_tag_count: 20, include_reviews: true, include_release: true,
          include_assets: true, include_screenshots: true, include_platforms: true,
        },
      }), { label: 'GetItems', base: 3000 });
      for (const it of j.response?.store_items ?? []) {
        if (it.success !== 1 || !it.appid) continue;
        ok++;
        const id = it.appid;
        const prev = apps[id] ?? {};
        const asset = (f) => (f && it.assets?.asset_url_format ? ASSET + it.assets.asset_url_format.replace('${FILENAME}', f) : undefined);
        const tagids = it.tagids ?? [];
        const dev = it.basic_info?.developers?.map((d) => d.name) ?? [];
        const pub = it.basic_info?.publishers?.map((d) => d.name) ?? [];
        const rd = releaseText(it.release);
        const cs = !!it.release?.is_coming_soon;
        // Ghi lại lịch sử dời ngày phát hành của game chưa ra.
        let rdh = prev.rdh ?? [];
        if (prev.rd && rd && prev.rd !== rd && (prev.cs || cs)) rdh = [{ t: date, from: prev.rd, to: rd }, ...rdh].slice(0, 10);
        const rv = it.reviews?.summary_filtered;
        apps[id] = {
          n: it.name,
          dev: dev.join(', ') || undefined,
          pub: pub.join(', ') || undefined,
          sp: dev.length > 0 && dev.some((d) => pub.includes(d)) || undefined, // tự phát hành
          indie: tagids.includes(INDIE_TAG) || undefined,
          tags: tagids.slice(0, 6).map((t) => tagNames[t]).filter(Boolean),
          i: asset(it.assets?.small_capsule) ?? prev.i,
          h: asset(it.assets?.header) ?? prev.h,
          sd: it.basic_info?.short_description,
          price: it.is_free ? 'Free' : it.best_purchase_option?.formatted_final_price,
          rd, cs: cs || undefined,
          rt: it.release?.steam_release_date,
          rdh: rdh.length ? rdh : undefined,
          demo: it.related_items?.demo_appid?.[0],
          s: (it.screenshots?.all_ages_screenshots ?? []).slice(0, 8).map((s) => s.filename),
          first: prev.first ?? date,
        };
        snap.metrics[id] = [rv?.review_count ?? 0, rv?.percent_positive ?? null, null, null];
      }
    } catch (e) { fail(e.message); }
    await sleep(500);
  }
  log(`details: ${ok}/${ids.length}`);
}

/** Follower = số thành viên community hub của game. */
async function collectFollowers(ids) {
  let ok = 0, failStreak = 0, pauseUntil = 0;
  await pool(ids, sc.followerConcurrency, async (id) => {
    if (failStreak >= 25) return; // nguồn hỏng hẳn (bị chặn mạng / giới hạn kéo dài): bỏ qua phần còn lại
    if (Date.now() >= DEADLINE) return; // hết thời gian: giữ phần đã lấy được
    for (let attempt = 0; attempt < 2; attempt++) {
      const wait = Math.min(pauseUntil, DEADLINE) - Date.now();
      if (wait > 0) await sleep(wait);
      if (Date.now() >= DEADLINE) return;
      try {
        const xml = await getText(`https://steamcommunity.com/games/${id}/memberslistxml/?xml=1`);
        const m = xml.match(/<memberCount>(\d+)<\/memberCount>/);
        if (m && snap.metrics[id]) { snap.metrics[id][2] = Number(m[1]); ok++; }
        failStreak = 0;
        break;
      } catch (e) {
        if (/HTTP 429/.test(e.message)) { if (pauseUntil < Date.now()) log('followers: bị giới hạn tốc độ, tạm dừng 90 giây'); pauseUntil = Math.max(pauseUntil, Date.now() + 90_000); continue; }
        failStreak++;
        break; // 404 / game không có hub
      }
    }
    await sleep(sc.followerDelayMs);
    if ((ok + 1) % 200 === 0) log(`followers: ${ok}…`);
  });
  if (failStreak >= 25) fail('followers: steamcommunity.com lỗi liên tiếp, đã bỏ qua phần còn lại');
  if (Date.now() >= DEADLINE) fail('followers: hết thời gian, đã bỏ qua phần còn lại');
  log(`followers: ${ok}/${ids.length}`);
  if (ok < ids.length * 0.5) fail(`followers: chỉ lấy được ${ok}/${ids.length}`);
}

/** Số người đang chơi lúc thu thập (chỉ game đã phát hành). */
async function collectCcu(ids) {
  let ok = 0;
  await pool(ids, 6, async (id) => {
    try {
      const j = await getJson(`https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${id}`);
      if (j.response?.result === 1 && snap.metrics[id]) { snap.metrics[id][3] = j.response.player_count; ok++; }
    } catch { /* 404 với game chưa có người chơi */ }
  });
  log(`ccu: ${ok}/${ids.length}`);
}

// ---------------------------------------------------------------- main
log(`steam collect ${date}`);
await loadTags();
await collectCharts();

const tracked = new Set(sc.watch ?? []);
for (const charts of Object.values(snap.ranks)) for (const ids of Object.values(charts)) ids.forEach((id) => tracked.add(id));
const ids = [...tracked];
log(`tracked apps: ${ids.length}`);
if (!ids.length) {
  console.error('Không lấy được bảng xếp hạng Steam nào, không ghi dữ liệu.');
  process.exit(1);
}

await collectDetails(ids);
const known = ids.filter((id) => snap.metrics[id]);
// Follower quan trọng nhất với game sắp ra và indie → lấy trước, phòng khi bị giới hạn tốc độ giữa chừng.
const prio = (id) => (apps[id]?.cs ? 0 : apps[id]?.indie ? 1 : 2);
await Promise.all([
  collectFollowers([...known].sort((a, b) => prio(a) - prio(b))),
  collectCcu(known.filter((id) => !apps[id]?.cs)),
  // Lỗi ở phần này không được làm mất snapshot trong ngày.
  collectAi({ ids: known, date, deadline: DEADLINE, getText, opts: sc.ai, log, fail }).catch((e) => fail(`ai: ${e.message}`)),
]);

await mkdir(path.join(STEAM_DIR, 'daily'), { recursive: true });
await writeFile(path.join(STEAM_DIR, 'daily', `${date}.json.gz`), gzipSync(JSON.stringify(snap)));
await writeJson(APPS, apps);
log(`done: ${known.length} game, ${snap.errors.length} lỗi`);
