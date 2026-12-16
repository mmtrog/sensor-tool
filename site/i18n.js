// Chuỗi giao diện. Mặc định tiếng Anh; người dùng chọn VI ở góc phải phần tiêu đề (lưu trong localStorage).
// Giá trị là chuỗi hoặc hàm nhận tham số.
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export const STR = {
  en: {
    // chung
    rankings: 'Rankings', dataDate: 'Data date', region: 'Region', chart: 'Chart', genre: 'Genre', search: 'Search',
    searchPh: 'Game, studio, tag… (press /)', allGames: 'All games', global: 'Global', theme: 'Toggle light / dark', close: 'Close',
    aso: 'ASO Keywords', csv: 'Export CSV', loading: 'Loading…', noData: 'No data', loadFail: 'Failed to load data',
    noMatch: 'No games match the filters.', noDataFor: (p) => `No data for this selection (${p.e}).`, noSteam: 'no Steam data yet',
    updated: 'Updated', updatedLower: 'updated', source: 'Source',
    nGames: (p) => `${p.n} games`, nDays: (p) => `${p.n} ${p.n === 1 ? 'day' : 'days'}`, nErrors: (p) => `${p.n} errors`,
    nCountries: 'countries', statusTip: (p) => `Data from ${p.d}, ${p.n} days of history`,
    errorsTip: (p) => `${p.n} errors in the latest collection:`,
    needDays: (p) => `Needs at least ${p.n} days of data (have ${p.days}).`,
    dataOf: (p) => `Data as of ${p.d}`,
    footer: 'Data: Apple iTunes RSS & Lookup API, Google Play (scraped), Steam Store & Steam Web API, TapTap. Internal use only. Growth: iOS = new ratings (download proxy), Android = new installs, Steam = new reviews (sales proxy) and new followers (wishlist proxy).',

    // bảng xếp hạng
    chart_free: 'Top Free', chart_grossing: 'Top Grossing', chart_paid: 'Top Paid',
    chart_topsellers: 'Top Sellers', chart_mostplayed: 'Most Played', chart_upcoming: 'Upcoming',
    vTop: 'Rankings', vRising: 'Rising (7d)', vNew: 'New entries', vGrowthIos: 'Rating growth', vGrowthAndroid: 'Install growth',
    vGrowthRv: 'Review growth', vGrowthFol: 'Follower growth', vFresh: 'New releases (60d)', vDelay: 'Release date changes',
    ttHot: 'Hot', ttReserve: 'Pre-register', ttNew: 'New releases',

    // cột
    d1: '1d', d7: '7d', game: 'Game', tags: 'Tags', price: 'Price', release: 'Release', countriesTop: 'Charting in',
    colGrowthIos: 'Ratings +7d', colGrowthAndroid: 'Installs +7d', colTotal: (p) => `Total ${p.m}`,
    rankDays: (p) => `Rank, ${p.n}d`, mRatings: 'ratings', mInstalls: 'installs',
    estDl: 'Est. DL/day', estRev: 'Est. rev/day', estTip: 'Rough power-law estimate from rank',
    reviews: 'Reviews', reviews7: 'Reviews +7d', followers: 'Followers', followers7: 'Followers +7d', peakCcu: 'Peak CCU',
    ttScore: 'TapTap score', ttHits: 'Followers', links: 'Links',
    newShort: 'new', newEntryTip: 'Not in the chart last period', bNew: 'NEW', bSelfpub: 'SELF-PUB', bDelayed: 'DELAYED',
    indieTip: 'Tagged Indie on Steam', selfpubTip: 'Developer is also the publisher', demoTip: 'Has a playable demo',
    delayTip: (p) => `Moved from ${p.from} to ${p.to}`,

    // gợi ý
    games: 'games', gamesOf: (p) => `${p.g} games`, globalWeighted: 'globally (country scores weighted)',
    hintTop: (p) => `Top ${p.n} ${p.what}, ${p.where}.`,
    hintRising: 'Biggest rank gains vs. 7 days ago, including games that just entered.',
    hintNew: 'In the chart today but absent on every day of the previous 7.',
    hintGrowth: (p) => `Sorted by new ${p.m} in 7 days (or 1 day if fewer than 7).`,
    hTopsellers: (p) => `Top Sellers ${p.where}: Steam ranks by recent revenue.${p.indie ? ` The ${p.indie} list comes straight from Steam (rank within Indie-tagged games).` : ''}`,
    hMostplayed: (p) => `Most Played: ranked by peak concurrent players today.${p.indie ? ` Filtered to ${p.indie} games, original ranks kept.` : ''}`,
    hUpcoming: (p) => `Popular Upcoming: unreleased games ranked by Steam wishlists.${p.indie ? ` The ${p.indie} list comes straight from Steam.` : ''} Followers ≈ wishlists ÷ 7–10.`,
    hGrowthFol: 'Sorted by new followers in 7 days (or 1 day): upcoming games gaining attention fastest.',
    hGrowthRv: 'Sorted by new reviews in 7 days (or 1 day): a sales proxy, roughly 30–60 copies per review.',
    hFresh: 'Games released in the last 60 days that appear in this chart.',
    hDelay: 'Games that changed their release date since tracking began, newest first.',
    ttHint: (p) => `TapTap China ${p.label} chart (${p.date}). Links open TapTap or the iOS store.`,

    // KPI
    kInList: 'Games in chart', kNew: 'New entries (7d)', kNewSub: 'Absent in the previous 7 days', kRise: 'Biggest climber (7d)',
    kGrowth: (p) => `Most new ${p.m} (7d)`, kGrowthRv: 'Most new reviews (7d)', kGrowthFol: 'Most new followers (7d)',
    ttBest: 'Top rated', ttCross: 'Cross-store', ttCrossSub: 'Have an App Store / Play ID',

    // bộ lọc Steam
    indieFilter: 'Filter', fIndie: 'Indie only', fSelfpub: 'Self-published indie', fAi: 'AI Generated Content', fIndieAi: 'Indie + AI Generated Content',
    hAi: (p) => `Filtered to games whose developer discloses AI Generated Content on Steam, ranks kept (${p.checked}/${p.total} games checked).`,
    aiTip: 'Developer discloses AI Generated Content on Steam', aiTitle: 'AI Generated Content disclosure',
    aiNoText: 'Disclosed without a description.', aiChecked: (p) => `From the developer, checked ${p.d}`,

    // chi tiết
    rank: 'Rank', rankHistory: 'Rank history', rankIn: (p) => `Rank · ${p.w}`, vs7: 'vs. 7 days ago',
    plus1: (p) => `${cap(p.m)} +1d`, plus7: (p) => `${cap(p.m)} +7d`, yes: 'Yes', ads: 'Ads', hasAds: 'Has ads', noAds: 'No ads', size: 'Size',
    released: 'released', expected: 'expected', trackedSince: 'tracked since', publishedBy: 'published by',
    openOn: (p) => `Open on ${p.s}`, estSales: 'Est. copies sold', estSalesTip: 'Rough: 30–60 copies per review',
    estWishlist: 'Est. wishlists', estWishlistTip: 'Rough: wishlists ≈ 7–10 × followers',
    peakToday: 'Peak CCU today', ccuNow: 'CCU at collection', delayHistory: 'Release date history',
    listing: 'Store listing', storePage: 'Store page', noListing: 'No screenshots for this game yet.',
    noListingAndroid: 'No screenshots for this game yet (Android details are fetched for top games only).',
    listingFail: 'Could not load screenshots.', version: 'Version', setSince: (p) => `this set since ${p.d}`,
    watchVideo: 'Watch video', whatsNew: "What's new", oldSet: (p) => `Previous set (from ${p.d})`,
    kwTitle: 'ASO hot keywords · App Store US', kwHint: (p) => `Updated ${p.d} · App Store search suggestions with priority score.`,
    kwNone: 'No keyword data yet.',
  },

  vi: {
    rankings: 'Bảng xếp hạng', dataDate: 'Dữ liệu ngày', region: 'Khu vực', chart: 'Bảng xếp hạng', genre: 'Thể loại', search: 'Tìm kiếm',
    searchPh: 'Tên game, studio, tag… (nhấn /)', allGames: 'Tất cả game', global: 'Toàn cầu', theme: 'Đổi giao diện sáng / tối', close: 'Đóng',
    aso: 'Từ khoá ASO', csv: 'Xuất CSV', loading: 'Đang tải…', noData: 'Chưa có dữ liệu', loadFail: 'Lỗi tải dữ liệu',
    noMatch: 'Không có game nào khớp bộ lọc.', noDataFor: (p) => `Không có dữ liệu cho lựa chọn này (${p.e}).`, noSteam: 'chưa có dữ liệu Steam',
    updated: 'Cập nhật', updatedLower: 'cập nhật', source: 'Nguồn',
    nGames: (p) => `${p.n} game`, nDays: (p) => `${p.n} ngày`, nErrors: (p) => `${p.n} lỗi`,
    nCountries: 'nước', statusTip: (p) => `Dữ liệu ngày ${p.d}, lịch sử ${p.n} ngày`,
    errorsTip: (p) => `${p.n} lỗi ở lần thu thập gần nhất:`,
    needDays: (p) => `Cần ít nhất ${p.n} ngày dữ liệu (hiện có ${p.days}).`,
    dataOf: (p) => `Dữ liệu ngày ${p.d}`,
    footer: 'Dữ liệu: Apple iTunes RSS & Lookup API, Google Play (scrape), Steam Store & Steam Web API, TapTap. Chỉ dùng nội bộ. Tăng trưởng: iOS = số đánh giá tăng thêm (proxy lượt tải), Android = lượt cài tăng thêm, Steam = review tăng thêm (proxy doanh số) và follower tăng thêm (proxy wishlist).',

    chart_free: 'Top Free', chart_grossing: 'Top Grossing', chart_paid: 'Top Paid',
    chart_topsellers: 'Top Sellers', chart_mostplayed: 'Most Played', chart_upcoming: 'Sắp ra mắt',
    vTop: 'Bảng xếp hạng', vRising: 'Đang lên (7 ngày)', vNew: 'Mới vào top', vGrowthIos: 'Tăng đánh giá', vGrowthAndroid: 'Tăng lượt cài',
    vGrowthRv: 'Tăng review', vGrowthFol: 'Tăng follower', vFresh: 'Mới phát hành (60 ngày)', vDelay: 'Dời ngày phát hành',
    ttHot: 'Hot', ttReserve: 'Đặt trước', ttNew: 'Mới ra mắt',

    d1: '1 ngày', d7: '7 ngày', game: 'Game', tags: 'Tag', price: 'Giá', release: 'Phát hành', countriesTop: 'Quốc gia lọt top',
    colGrowthIos: 'Đánh giá +7n', colGrowthAndroid: 'Lượt cài +7n', colTotal: (p) => `Tổng ${p.m}`,
    rankDays: (p) => `Hạng ${p.n} ngày`, mRatings: 'đánh giá', mInstalls: 'lượt cài',
    estDl: 'Ước tính tải/ngày', estRev: 'Ước tính DT/ngày', estTip: 'Ước tính thô theo mô hình power-law từ thứ hạng',
    reviews: 'Review', reviews7: 'Review +7n', followers: 'Follower', followers7: 'Follower +7n', peakCcu: 'Peak CCU',
    ttScore: 'Điểm TapTap', ttHits: 'Lượt quan tâm', links: 'Liên kết',
    newShort: 'mới', newEntryTip: 'Không có trong top kỳ trước', bNew: 'MỚI', bSelfpub: 'TỰ PH', bDelayed: 'DỜI NGÀY',
    indieTip: 'Có tag Indie trên Steam', selfpubTip: 'Developer cũng là publisher', demoTip: 'Đang có bản demo',
    delayTip: (p) => `Dời từ ${p.from} sang ${p.to}`,

    games: 'game', gamesOf: (p) => `game ${p.g}`, globalWeighted: 'toàn cầu (gộp điểm các nước theo trọng số)',
    hintTop: (p) => `Top ${p.n} ${p.what} ${p.where}.`,
    hintRising: 'Tăng hạng nhiều nhất so với 7 ngày trước, gồm cả game mới lọt vào bảng.',
    hintNew: 'Có mặt hôm nay nhưng không xuất hiện trong bảng ở bất kỳ ngày nào trong 7 ngày trước.',
    hintGrowth: (p) => `Sắp theo số ${p.m} tăng thêm trong 7 ngày (hoặc 1 ngày nếu chưa đủ 7).`,
    hTopsellers: (p) => `Top Sellers ${p.where}: Steam xếp theo doanh thu gần đây.${p.indie ? ` Bảng ${p.indie} lấy riêng từ Steam (thứ hạng trong nhóm game có tag Indie).` : ''}`,
    hMostplayed: (p) => `Most Played: xếp theo số người chơi đỉnh trong ngày.${p.indie ? ` Đang lọc game ${p.indie}, giữ thứ hạng gốc.` : ''}`,
    hUpcoming: (p) => `Popular Upcoming: game chưa phát hành, Steam xếp theo lượng wishlist.${p.indie ? ` Bảng ${p.indie} lấy riêng từ Steam.` : ''} Follower ≈ wishlist ÷ 7–10.`,
    hGrowthFol: 'Sắp theo số follower tăng thêm trong 7 ngày (hoặc 1 ngày): game sắp ra đang được chú ý nhanh nhất.',
    hGrowthRv: 'Sắp theo số review tăng thêm trong 7 ngày (hoặc 1 ngày): proxy cho doanh số, khoảng 30–60 bản bán cho mỗi review.',
    hFresh: 'Game phát hành trong 60 ngày gần đây có mặt trong bảng này.',
    hDelay: 'Game đã đổi ngày phát hành kể từ khi tool bắt đầu theo dõi, mới nhất lên đầu.',
    ttHint: (p) => `Bảng ${p.label} trên TapTap Trung Quốc (${p.date}). Liên kết mở TapTap hoặc App Store.`,

    kInList: 'Game trong bảng', kNew: 'Mới vào bảng (7 ngày)', kNewSub: 'Không có mặt trong 7 ngày trước', kRise: 'Tăng hạng mạnh nhất (7 ngày)',
    kGrowth: (p) => `${cap(p.m)} tăng nhiều nhất (7 ngày)`, kGrowthRv: 'Review tăng nhiều nhất (7 ngày)', kGrowthFol: 'Follower tăng nhiều nhất (7 ngày)',
    ttBest: 'Điểm cao nhất', ttCross: 'Có mặt store khác', ttCrossSub: 'Có ID App Store / Google Play',

    indieFilter: 'Bộ lọc', fIndie: 'Chỉ Indie', fSelfpub: 'Indie tự phát hành', fAi: 'AI Generated Content', fIndieAi: 'Indie + AI Generated Content',
    hAi: (p) => `Chỉ gồm game có khai báo AI Generated Content trên Steam, giữ nguyên thứ hạng (đã kiểm tra ${p.checked}/${p.total} game).`,
    aiTip: 'Nhà phát triển khai có dùng AI Generated Content trên Steam', aiTitle: 'Khai báo AI Generated Content',
    aiNoText: 'Có khai báo nhưng không mô tả.', aiChecked: (p) => `Nội dung do nhà phát triển khai, kiểm tra ngày ${p.d}`,

    rank: 'Hạng', rankHistory: 'Thứ hạng', rankIn: (p) => `Hạng · ${p.w}`, vs7: 'So với 7 ngày',
    plus1: (p) => `${cap(p.m)} +1 ngày`, plus7: (p) => `${cap(p.m)} +7 ngày`, yes: 'Có', ads: 'Quảng cáo', hasAds: 'Có Ads', noAds: 'Không Ads', size: 'Dung lượng',
    released: 'phát hành', expected: 'dự kiến', trackedSince: 'theo dõi từ', publishedBy: 'phát hành bởi',
    openOn: (p) => `Mở trên ${p.s}`, estSales: 'Ước tính bản bán', estSalesTip: 'Ước tính thô: 30–60 bản bán cho mỗi review',
    estWishlist: 'Ước tính wishlist', estWishlistTip: 'Ước tính thô: wishlist ≈ 7–10 × follower',
    peakToday: 'Peak CCU hôm nay', ccuNow: 'CCU lúc thu thập', delayHistory: 'Lịch sử dời ngày',
    listing: 'Ảnh store listing', storePage: 'Trang store', noListing: 'Chưa có ảnh cho game này.',
    noListingAndroid: 'Chưa có ảnh cho game này (Android chỉ lấy chi tiết cho các game top đầu mỗi bảng).',
    listingFail: 'Không tải được ảnh.', version: 'Phiên bản', setSince: (p) => `bộ ảnh này từ ${p.d}`,
    watchVideo: 'Xem video', whatsNew: 'Có gì mới', oldSet: (p) => `Bộ ảnh cũ (từ ${p.d})`,
    kwTitle: 'Từ khoá ASO hot · App Store US', kwHint: (p) => `Cập nhật ${p.d} · Gợi ý tìm kiếm App Store kèm điểm phổ biến.`,
    kwNone: 'Chưa có dữ liệu từ khoá.',
  },
};
