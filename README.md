# Game Trends

Công cụ nội bộ theo dõi **game mobile đang trend theo từng quốc gia và toàn cầu** trên App Store và Google Play, và **game trên Steam** (top bán chạy, chơi nhiều nhất, sắp ra mắt, đặc biệt là indie). Hoàn toàn miễn phí: không cần API key, không cần server.

- **Thu thập:** GitHub Actions chạy mỗi ngày lúc 08:17 giờ VN. Dữ liệu được commit vào `data/`.
- **Hiển thị:** trang tĩnh deploy lên GitHub Pages (`site/` + JSON do `scripts/build.mjs` sinh ra).

## Nguồn dữ liệu

| Store | Bảng xếp hạng | Chỉ số tăng trưởng |
|---|---|---|
| App Store | Apple iTunes RSS (chính chủ), thể loại Games, theo quốc gia | Số đánh giá theo từng nước (iTunes Lookup API), dùng thay cho lượt tải |
| Google Play | `google-play-scraper` (scrape), danh mục GAME, theo quốc gia | Số lượt cài thực tế (top 50 mỗi bảng) |

## Dashboard có gì

- **Thể loại:** mỗi thể loại (Puzzle, RPG, Strategy…) có bảng xếp hạng riêng do store cung cấp, top 50 mỗi nước. Bảng toàn cầu của thể loại cũng được tính riêng. iOS có 16 thể loại, Android có 17.
- **Ảnh store listing:** cửa sổ chi tiết game hiện screenshot hiện tại (Android có thêm ảnh header, video và mô tả ngắn). Khi game đổi bộ ảnh, tool ghi lại ngày đổi và giữ 5 bộ ảnh cũ gần nhất để theo dõi creative. Tool chỉ lưu URL ảnh trong `data/listings.json`, không tải file ảnh về repo.
- **Bảng xếp hạng:** Top Free / Top Grossing theo nước, hoặc **Toàn cầu**. Điểm toàn cầu = Σ trọng số nước × (101 − hạng) / 100; trọng số đặt trong `config.json`.
- **Đang lên:** tăng hạng nhiều nhất so với 7 ngày trước.
- **Mới vào top:** không có mặt trong top ở bất kỳ ngày nào trong 7 ngày trước.
- **Tăng lượt cài / đánh giá:** sắp xếp theo mức tăng tuyệt đối trong 7 ngày.
- Lọc theo thể loại, tìm kiếm, bấm vào một game để xem biểu đồ hạng theo thời gian. Bộ lọc được lưu trên URL nên copy link gửi team được.

> Các cột 1 ngày / 7 ngày cần đủ số ngày dữ liệu tương ứng mới hiển thị. Dữ liệu lịch sử bắt đầu tính từ lần chạy đầu tiên.

## Chạy trên máy

```bash
npm install
npm run collect   # ~25 phút (phần iOS chậm nhất do Apple giới hạn tốc độ gọi Lookup API)
npm run collect:steam   # ~15–25 phút
npm run dev       # build + mở http://localhost:5173
```

Chỉ chạy một store: `STORE=ios npm run collect` hoặc `STORE=android npm run collect`.

## Deploy lên GitHub

1. Tạo repo trên GitHub rồi push code lên nhánh `main`.
2. **Settings → Pages → Source: GitHub Actions**.
3. **Actions → Collect & deploy → Run workflow** để chạy lần đầu. Từ đó workflow tự chạy mỗi ngày.

**Lưu ý về repo private:** GitHub Pages với repo private chỉ có ở gói trả phí (Pro/Team). Nếu dùng tài khoản free:
- Để repo **public**. Dữ liệu chỉ là bảng xếp hạng công khai, không có gì nhạy cảm. Hoặc:
- Để repo private và deploy `dist/` sang **Cloudflare Pages** (miễn phí với repo private, có thể khoá bằng Cloudflare Access). Hoặc:
- Để repo private, không dùng Pages, mọi người `git pull` rồi chạy `npm run dev` trên máy.

GitHub Actions không giới hạn số phút với repo public. Với repo private, gói free có 2.000 phút/tháng, trong khi mỗi lần chạy mất khoảng 25–30 phút (khoảng 900 phút/tháng), vẫn nằm trong hạn mức. Muốn chạy nhanh hơn thì đặt `genres.enabled: false`.

## Tuỳ chỉnh (`config.json`)

- `countries`: danh sách nước và trọng số khi tính điểm toàn cầu.
- `charts`: `free`, `grossing` (có thể thêm `paid`).
- `limit`: số hạng mỗi bảng (tối đa 200 với iOS).
- `genres.enabled` / `genres.limit`: bật bảng theo thể loại và số hạng mỗi bảng thể loại.
- `android.detailTopN` / `genreDetailTopN`: lấy lượt cài và ảnh listing cho top N game mỗi bảng chung / bảng thể loại.
- `historyDays`: số ngày lịch sử hiển thị trên dashboard.

## Steam

Thu thập bằng `npm run collect:steam` (khoảng 15–25 phút), không cần API key. Workflow chạy bước này sau phần mobile; nếu Steam lỗi thì dữ liệu mobile vẫn được commit.

| Bảng | Nguồn | Ghi chú |
|---|---|---|
| Top Sellers | Steam Store search `filter=topsellers`, theo từng nước trong `steam.countries` | Steam xếp theo doanh thu gần đây. Bảng toàn cầu gộp điểm theo trọng số giống phần mobile |
| Most Played | `ISteamChartsService/GetMostPlayedGames` | Top 100 theo số người chơi đỉnh trong ngày |
| Sắp ra mắt | Steam Store search `filter=popularwishlist` | Game chưa phát hành, Steam xếp theo lượng wishlist. Top 200 |

Top Sellers và Sắp ra mắt có **bản Indie lấy riêng từ Steam** (tag Indie, thứ hạng trong nhóm indie), nên game indie nhỏ không bị game lớn đẩy ra khỏi bảng. Bộ lọc "Indie tự phát hành" chỉ giữ game có developer đồng thời là publisher.

Mỗi game được theo dõi mỗi ngày:
- **Chi tiết** (`IStoreBrowseService/GetItems`): studio, publisher, tag, giá, ngày phát hành (giữ đúng độ chính xác dev công bố: ngày / tháng / quý / năm / TBA), demo, ảnh.
- **Review**: tổng số và % tích cực. Review tăng thêm là proxy cho doanh số (khoảng 30–60 bản bán cho mỗi review).
- **Follower**: số thành viên community hub. Đây là proxy cho wishlist (wishlist khoảng 7–10 lần follower).
- **CCU**: số người đang chơi lúc thu thập.
- **Khai báo AI Generated Content**: đọc mục "AI Generated Content Disclosure" trên trang store (API không có trường này). Game mới được kiểm tra ngay, game cũ được kiểm tra lại định kỳ. Dashboard có nhãn GEN AI, hai bộ lọc và nội dung khai báo trong chi tiết game. Đây là thông tin nhà phát triển tự khai nên game không khai sẽ không hiện.
- **Dời ngày phát hành**: khi game sắp ra đổi ngày, tool ghi lại ngày đổi, ngày cũ và ngày mới.

Tab trên dashboard: Bảng xếp hạng, Đang lên, Mới vào top, Tăng review (game đã ra) hoặc Tăng follower (game sắp ra), Mới phát hành (60 ngày) hoặc Dời ngày phát hành.

Không lấy được: doanh số và doanh thu thật, số wishlist chính xác. SteamDB không có API.

Tuỳ chỉnh trong `config.json` → `steam`:
- `countries`: nước lấy Top Sellers và trọng số khi gộp toàn cầu.
- `limit` / `upcomingLimit`: số hạng mỗi bảng Top Sellers / Sắp ra mắt.
- `watch`: danh sách appid luôn theo dõi dù không nằm trong bảng nào (ví dụ game đối thủ). Các game này chưa có màn hình riêng trên dashboard.
- `followerConcurrency` / `followerDelayMs`: tốc độ gọi steamcommunity.com. Giảm xuống nếu bị giới hạn tốc độ.
- `ai`: `delayMs` giữa hai trang store, `recheckDays` số ngày trước khi kiểm tra lại, `recheckPerRun` số game kiểm tra lại tối đa mỗi lần chạy.

Dữ liệu nằm ở `data/steam/daily/`, `data/steam/apps.json` và `data/steam/ai.json`.

## Dung lượng

Mỗi ngày khoảng 360 KB (gzip) trong `data/daily/`, tức khoảng 130 MB/năm. `data/listings.json` (URL ảnh) khoảng 14 MB, git chỉ lưu phần thay đổi giữa các ngày. Khi repo quá nặng, có thể chuyển các file daily cũ sang nơi khác.

## Giới hạn

- Google Play không có API chính thức. Nếu scraper hỏng, chạy `npm update google-play-scraper`. Workflow vẫn ghi dữ liệu iOS nếu chỉ phần Android lỗi.
- Không có số doanh thu thật. Top Grossing chỉ cho biết vị trí tương đối.
- GitHub có thể tạm dừng workflow hẹn giờ nếu repo không có hoạt động trong 60 ngày.
