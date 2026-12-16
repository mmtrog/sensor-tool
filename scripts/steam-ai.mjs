// Mục "AI Generated Content Disclosure" trên trang store Steam: nhà phát triển tự khai game có dùng AI tạo sinh.
// API của Steam không trả trường này nên phải đọc HTML từng trang. Kết quả lưu ở data/steam/ai.json:
//   { [appid]: { t: ngày kiểm tra, ai: nội dung khai báo | null nếu không khai } }
// Game chưa có trong file = chưa kiểm tra được (khác với "không khai").
import path from 'node:path';
import { DATA_DIR, sleep, readJson, writeJson, daysBetween } from './lib.mjs';

export const AI_FILE = path.join(DATA_DIR, 'steam', 'ai.json');
// Bỏ qua trang xác nhận tuổi.
const COOKIE = 'birthtime=0; lastagecheckage=1-0-1990; wants_mature_content=1; mature_content=1';
const MAX_TEXT = 1500;

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n <= 0x10ffff ? String.fromCodePoint(n) : m;
});

/** undefined = không phải trang game (bị chuyển hướng, chặn tuổi, lỗi); null = không khai báo; chuỗi = nội dung khai báo. */
export function parseAiDisclosure(html) {
  if (!/class="apphub_AppName"/.test(html)) return undefined;
  const at = html.search(/<h2>\s*AI Generated Content Disclosure\s*<\/h2>/i);
  if (at < 0) return null;
  const block = html.slice(at).split(/<\/div>/i, 1)[0];
  const body = block.match(/<i>([\s\S]*)<\/i>/i)?.[1] ?? '';
  return decode(body.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, MAX_TEXT);
}

/** Kiểm tra game mới trước, rồi kiểm tra lại một phần game cũ nhất để không dồn vào một ngày. */
export async function collectAi({ ids, date, deadline, getText, opts = {}, log, fail }) {
  const { delayMs = 1000, recheckDays = 14, recheckPerRun = 80 } = opts;
  const db = await readJson(AI_FILE, {});
  const fresh = ids.filter((id) => !db[id]);
  const stale = ids.filter((id) => db[id] && daysBetween(db[id].t, date) >= recheckDays)
    .sort((a, b) => db[a].t.localeCompare(db[b].t)).slice(0, recheckPerRun);
  let ok = 0, skipped = 0, streak = 0;
  const todo = [...fresh, ...stale];
  for (const id of todo) {
    if (Date.now() >= deadline) { fail('ai: hết thời gian, phần còn lại sẽ lấy ở lần chạy sau'); break; }
    if (streak >= 10) { fail('ai: store.steampowered.com lỗi liên tiếp, đã bỏ qua phần còn lại'); break; }
    try {
      const ai = parseAiDisclosure(await getText(`https://store.steampowered.com/app/${id}/?l=english&cc=us`, { Cookie: COOKIE }));
      streak = 0;
      if (ai === undefined) skipped++;
      else { db[id] = { t: date, ai }; ok++; }
    } catch (e) {
      streak++;
      if (/\b429\b/.test(e.message)) {
        log('ai: bị giới hạn tốc độ, tạm dừng 60 giây');
        await sleep(Math.max(0, Math.min(60_000, deadline - Date.now())));
      }
    }
    await sleep(delayMs);
  }
  if (ok) await writeJson(AI_FILE, db);
  log(`ai: kiểm tra ${ok}/${todo.length} (không đọc được ${skipped}), có khai báo ${ids.filter((id) => db[id]?.ai != null).length}/${ids.length} game`);
}
