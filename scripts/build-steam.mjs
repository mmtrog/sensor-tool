// Phần Steam của build: đọc data/steam/daily, tính xu hướng, xuất dist/data/steam/*.json.
import { readFile, readdir } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { DATA_DIR, readJson, writeJson, daysBetween } from './lib.mjs';
import { AI_FILE } from './steam-ai.mjs';

const STEAM_DIR = path.join(DATA_DIR, 'steam');
const DAILY = path.join(STEAM_DIR, 'daily');
const GLOBAL_TOP = 100;
export const STEAM_CHARTS = [
  { key: 'topsellers', label: 'Top Sellers', perCountry: true },
  { key: 'mostplayed', label: 'Most Played' },
  { key: 'upcoming', label: 'Sắp ra mắt', upcoming: true },
];

export async function buildSteam({ cfg, DIST, emit }) {
  const files = (await readdir(DAILY).catch(() => [])).filter((f) => /^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(f)).sort();
  if (!files.length) return null;
  const allDates = files.map((f) => f.slice(0, 10));
  const lastDate = allDates.at(-1);
  const dates = allDates.filter((d) => daysBetween(d, lastDate) < cfg.historyDays);
  const snaps = await Promise.all(dates.map(async (d) => JSON.parse(gunzipSync(await readFile(path.join(DAILY, `${d}.json.gz`))).toString('utf8'))));
  const latest = snaps.at(-1);
  const weight = Object.fromEntries(cfg.steam.countries.map((c) => [c.cc, c.weight ?? 1]));

  const ago = (n) => {
    for (let i = snaps.length - 2; i >= 0; i--) if (daysBetween(snaps[i].date, latest.date) >= n) return i;
    return -1;
  };
  const i1 = ago(1), i7 = ago(7);
  const recentIdx = snaps.map((s, i) => i).filter((i) => i < snaps.length - 1 && daysBetween(snaps[i].date, latest.date) <= 7);

  // metrics[id] = [reviews, %positive, followers, ccu]
  const met = (s, id, k) => s?.metrics?.[id]?.[k] ?? null;
  const diff = (id, k, i) => { const a = met(latest, id, k), b = i >= 0 ? met(snaps[i], id, k) : null; return a != null && b != null ? a - b : null; };
  const stats = (id) => ({
    rv: met(latest, id, 0), pct: met(latest, id, 1), fol: met(latest, id, 2), ccu: met(latest, id, 3),
    peak: latest.peak?.[id] ?? null,
    rv1: diff(id, 0, i1), rv7: diff(id, 0, i7), fol1: diff(id, 2, i1), fol7: diff(id, 2, i7),
    hrv: snaps.map((s) => met(s, id, 0)), hfol: snaps.map((s) => met(s, id, 2)),
  });

  const used = new Set();
  const rowsFor = (posMaps, ids, extra = () => ({})) => {
    const now = posMaps.at(-1);
    const p1 = i1 >= 0 ? posMaps[i1] : null, p7 = i7 >= 0 ? posMaps[i7] : null;
    const recent = recentIdx.map((i) => posMaps[i]).filter((m) => m?.size);
    const dl = (m, id, rank) => (!m?.size ? { d: null, n: false } : m.has(id) ? { d: m.get(id) - rank, n: false } : { d: null, n: true });
    return ids.map((id, i) => {
      const rank = i + 1;
      used.add(id);
      const a = dl(p1, id, rank), b = dl(p7, id, rank);
      return {
        id, rank, d1: a.d, d7: b.d, n7: b.n,
        isNew: recent.length > 0 && recent.every((m) => !m.has(id)),
        hist: posMaps.map((m) => m?.get(id) ?? null),
        ...stats(id), ...extra(id, now),
      };
    });
  };
  const toPos = (ids) => (ids ? new Map(ids.map((id, i) => [id, i + 1])) : null);
  const out = (region, chart, variant, rows, limit) =>
    emit(`steam/${region}_${chart}_${variant}.json`, { store: 'steam', region, chart, genre: variant, limit, date: latest.date, dates, rows });

  for (const variant of ['all', 'indie']) {
    const sfx = variant === 'indie' ? '_indie' : '';
    // ---- theo quốc gia (Top Sellers) + toàn cầu gộp theo trọng số
    const ck = `topsellers${sfx}`;
    for (const cc of Object.keys(latest.ranks)) {
      const ids = latest.ranks[cc]?.[ck];
      if (cc === 'global' || !ids?.length) continue;
      await out(cc, 'topsellers', variant, rowsFor(snaps.map((s) => toPos(s.ranks?.[cc]?.[ck])), ids), cfg.steam.limit);
    }
    const scoreOf = (s) => {
      const sc = new Map(), where = new Map();
      for (const [cc, charts] of Object.entries(s.ranks ?? {})) {
        const ids = charts[ck];
        if (cc === 'global' || !ids) continue;
        const L = ids.length || 1;
        ids.forEach((id, i) => {
          sc.set(id, (sc.get(id) ?? 0) + (weight[cc] ?? 1) * (L - i) / L);
          if (!where.has(id)) where.set(id, []);
          where.get(id).push([cc, i + 1]);
        });
      }
      const sorted = [...sc].sort((a, b) => b[1] - a[1]).slice(0, GLOBAL_TOP);
      return { sorted, where };
    };
    const per = snaps.map(scoreOf);
    const nowG = per.at(-1);
    if (nowG.sorted.length) {
      await out('global', 'topsellers', variant, rowsFor(per.map((p) => toPos(p.sorted.map(([id]) => id))), nowG.sorted.map(([id]) => id),
        (id) => ({ countries: nowG.where.get(id).sort((a, b) => a[1] - b[1]) })), GLOBAL_TOP);
    }

    // ---- bảng toàn cầu có sẵn từ nguồn
    const upIds = latest.ranks.global?.[`upcoming${sfx}`];
    if (upIds?.length) await out('global', 'upcoming', variant, rowsFor(snaps.map((s) => toPos(s.ranks?.global?.[`upcoming${sfx}`])), upIds), upIds.length);
  }
  // Most Played không có bản Indie từ nguồn: bản indie lọc phía giao diện.
  const mp = latest.ranks.global?.mostplayed;
  if (mp?.length) await out('global', 'mostplayed', 'all', rowsFor(snaps.map((s) => toPos(s.ranks?.global?.mostplayed)), mp), mp.length);

  const apps = await readJson(path.join(STEAM_DIR, 'apps.json'), {});
  const aiDb = await readJson(AI_FILE, {});
  const appsOut = {};
  for (const id of used) {
    const { s, sd, ...a } = apps[id] ?? {};
    const ai = aiDb[id]?.ai ?? undefined; // chuỗi rỗng = có khai nhưng không mô tả
    appsOut[id] = ai == null ? a : { ...a, ai: 1 };
    if (s?.length || sd || ai != null) await writeJson(path.join(DIST, 'data', 'listing', 'steam', `${id}.json`), { s, sd, ai, ait: ai == null ? undefined : aiDb[id].t });
  }
  await writeJson(path.join(DIST, 'data', 'steam', 'apps.json'), appsOut);
  return {
    date: latest.date,
    days: dates.length,
    firstDate: allDates[0],
    charts: STEAM_CHARTS,
    countries: cfg.steam.countries.filter((c) => latest.ranks[c.cc]?.topsellers?.length).map(({ cc, name }) => ({ cc, name })),
    ai: { checked: [...used].filter((id) => aiDb[id]).length, total: used.size },
    errors: latest.errors ?? [],
  };
}
