# Onyx Community — Website

Website tĩnh, chuyển từ web Venus World cũ sang Onyx Community. Không cần build, không cần Node, không framework.

```
onyx-city/
├─ trangchu/index.html   ← Trang chủ → link /trangchu/  (các trang luật cũng là thư mục, xem mục 8)
├─ index.html            ← chỉ để vào onyxcommunity.asia/ tự chuyển sang /trangchu (giữ thẻ Discord)
├─ luat.html             ← Luật thành phố (luật roleplay cơ bản)
├─ luat-hinh-su.html     ← Luật Hình sự & Dân sự
├─ luat-family.html        ← Luật Family
├─ luat-cay-xang.html    ← Luật Cây Xăng
├─ luat-airdrop.html     ← Luật Airdrop
├─ gioi-thieu.html, thanh-pho.html, vao-server.html, hoi-dap.html
│                        ← trang cũ, giờ tự chuyển về đúng mục trên trang chủ
├─ favicon.ico
└─ assets/
   ├─ img/               ← logo + ảnh nhân vật / ảnh in-game
   ├─ css/onyx.css       ← giao diện chung   ·  css/luat.css ← giao diện trang luật
   └─ js/
      ├─ config.js       ← ★ Discord / IP / ngày mở — sửa 1 lần, cả site đổi theo
      ├─ core.js         ← script chung (copy IP, đếm ngược, menu, hiệu ứng)
      ├─ luat.js         ← script trang luật (mục lục, tìm kiếm, mở/thu điều)
      ├─ data-luat.js            ← ★ nội dung Luật thành phố
      ├─ data-luat-hinh-su.js    ← ★ nội dung Luật Hình sự & Dân sự
      ├─ data-luat-family.js       ← ★ nội dung Luật Family
      ├─ data-luat-cay-xang.js   ← ★ nội dung Luật Cây Xăng
      ├─ data-luat-airdrop.js    ← ★ nội dung Luật Airdrop
      └─ data-faq.js             ← ★ nội dung Hỏi đáp
```

## 1. Chạy thử

Chạy bằng một server tĩnh (mở file trực tiếp sẽ thiếu ảnh/CSS vì đường dẫn bắt đầu bằng `/`):

```
cd onyx-city
python3 -m http.server
```

rồi vào `localhost:8000`.

## 2. Đổi Discord / IP / ngày mở

Mở `assets/js/config.js`:

```js
var CONFIG = {
  discord : 'https://discord.gg/ONYX-DIEN-LINK-VAO-DAY',
  ip      : 'connect [IP SERVER]',
  openDate: ''   // ví dụ '2026-12-20T19:00:00+07:00'
};
```

- `discord`: mọi nút Discord trên mọi trang.
- `ip`: ô lệnh kết nối + nút Sao chép.
- `openDate`: có ngày thì huy hiệu đầu trang chủ chạy đếm ngược; để trống thì hiện "Đang mở cửa".

## 3. Sửa luật

Mỗi bộ luật là một file `data-luat-*.js`, cùng một cấu trúc:

```js
var ONYX_LUAT = {
  "nhan": "Phần",              // bỏ được — chữ trước số chương, mặc định "Chương"
  "capNhat": "04.12.2026",     // ngày hiện ở đầu trang
  "chuong": [
    { "id": "c1-quy-dinh-chung",   // không dấu, dùng làm link #c1-...
      "ten": "QUY ĐỊNH CHUNG",
      "muc": "Quy định chung",     // tên ngắn ở mục lục (bỏ được)
      "mo": "Mô tả ngắn",          // bỏ được
      "dieu": [
        { "so": "1.1",
          "t": "Tiêu đề hiện khi chưa mở",
          "n": ["Đoạn 1", "Đoạn 2", { "ds": ["Gạch đầu dòng 1", "Gạch đầu dòng 2"] }],
          "phat": "Xử phạt dòng 1\nDòng 2" }   // bỏ được
      ] }
  ]
};
```

Trang tự dựng mục lục, số chương / số điều, ô tìm kiếm (gõ không dấu vẫn ra), tô sáng từ khoá, nút "Copy link điều" (`luat.html#dieu-3-2`) và nhận từ khoá từ URL (`luat.html?q=camp xac`). Ô "Tra luật nhanh" ở trang chủ gửi sang `luat.html?q=...`.

Đổi chip "Hay tra" của từng trang: sửa các nút `data-q` trong file HTML của trang đó.

## 4. Sửa hỏi đáp

`assets/js/data-faq.js`, mỗi dòng `['Câu hỏi', 'Câu trả lời']`.

## 5. Thay / thêm ảnh

Ảnh nằm trong `assets/img/`. Nên xuất `.webp`, ngang ~1600px, dưới 300KB.
- Ảnh nền đầu trang chủ: banner động `banner.webm` / `banner.mp4` (ảnh chờ `banner-poster.jpg`) trong `assets/img/`
- Phần "Vì sao là Onyx": `girls4.webp` · phần Family + đầu trang luật: `mafia.webp` · phần "Couple Rank & Sự kiện": `couple.webp`
- Thay ảnh cùng tên là xong, không phải sửa HTML.

## 6. Deploy

Upload cả thư mục lên hosting hiện tại (hoặc Netlify Drop / Cloudflare Pages / Vercel). Link giữa các trang là đường dẫn tương đối, chạy được cả ở thư mục con.

## 7. Ghi chú

- Font: Anton (tiêu đề), Be Vietnam Pro (nội dung), Sriracha (chữ viết tay) — đều có tiếng Việt, tải từ Google Fonts.
- Màn mở đầu chỉ chạy lần đầu mỗi phiên trình duyệt.
- Hiệu ứng nặng tự tắt khi máy bật `prefers-reduced-motion`; nội dung vẫn hiện nếu JS lỗi.
- Không dùng thư viện ngoài (đã bỏ three.js của bản Venus).

## 8. Link gọn (không có .html)

Mỗi trang nằm trong một thư mục riêng, nên link không cần đuôi `.html` và chạy được trên mọi hosting (GitHub Pages, Vercel, cPanel…):

| Link | File thật |
|---|---|
| `/trangchu/` | `trangchu/index.html` |
| `/luat/` | `luat/index.html` |
| `/luat-hinh-su/` | `luat-hinh-su/index.html` |
| `/luat-family/` | `luat-family/index.html` |
| `/luat-cay-xang/` | `luat-cay-xang/index.html` |
| `/luat-airdrop/` | `luat-airdrop/index.html` |
| `/police/` | `police/index.html` |

- Gõ thiếu dấu `/` cuối (vd `/luat`) hosting tự thêm vào.
- `index.html` ở thư mục gốc chỉ chuyển sang `/trangchu/` (vẫn giữ thẻ og: để dán link vào Discord hiện khung có ảnh).
- Các file `.html` ở thư mục gốc (`luat.html`, `trangchu.html`, `luat-gang.html`, `hoi-dap.html`…) chỉ còn là trang chuyển hướng cho link cũ — **sửa nội dung trong thư mục**, không sửa các file này.
- Ảnh, CSS, JS dùng đường dẫn bắt đầu bằng `/assets/...`, nên mở file trực tiếp trên máy sẽ không hiện đủ — chạy thử bằng `python3 -m http.server` rồi vào `localhost:8000`.
- Thêm trang mới: tạo thư mục `ten-trang/` chứa `index.html` → link `/ten-trang/`.

## 9. Khu vực Staff (bí mật)

- Mở: kéo xuống chân trang (trang chủ hoặc trang luật nào cũng được), **bấm logo Onyx ở chân trang 5 lần liên tiếp** → hiện ô đăng nhập.
- Đăng nhập xong chọn tên mình (Tý, Lebill, Sonzee, Pika, Lildy, Lynkay, Phát, Voi, Jetray). Mọi thứ ghi lên dashboard tự gắn tên người đó, xem lại ở **Hoạt động gần đây**. Bấm **Đổi** ở góc trên để đổi tên.
- Nhiều người đăng nhập cùng lúc ở nhiều máy được, không giới hạn.
- Thêm / bớt tên: sửa `staff` trong `assets/js/config.js`.
- Đổi mật khẩu: chạy `printf 'taikhoan\nmatkhau' | sha256sum` (tài khoản viết thường), dán mã vào `HASH` ở **2 chỗ**: `assets/js/staff-gate.js` và đầu `staff/index.html`.

Dashboard (`/staff/`):
- **Tổng quan**: thông báo nội bộ (ghim được), bảng việc Cần làm / Đang làm / Đã xong, hoạt động gần đây, tra luật nhanh.
- **Chế tạo**: 5 nhóm có sẵn Vũ khí, Balo, Item linh tinh, Gacha, Đồ (thêm được); nguyên liệu ghi nguồn Nghề sạch / Nghề bẩn (thêm nguồn được).
  - *Sơ đồ* (mặc định): mindmap Chế tạo → nhóm → bàn → công thức → nguyên liệu → nơi lấy. Đồ chế tạo dùng làm nguyên liệu tự mở tiếp nhánh của nó. Bấm ô để sửa, bấm + để thêm, bấm vòng tròn để thu gọn; kéo để di chuyển, cuộn để phóng to; ô tìm kiếm tô đỏ chỗ khớp. Ô viền đỏ = nguyên liệu chưa khai báo nguồn, bấm vào là khai báo luôn.
  - *Nguyên liệu*: mỗi món ghi nguồn (Nghề sạch / Nghề bẩn / …) và lấy từ đâu. Món nào đang dùng trong công thức mà chưa ai khai báo nguồn sẽ hiện ô đỏ để bấm khai báo.
  - *Công thức*: nhóm → bàn chế tạo → công thức. Mỗi nguyên liệu trong công thức tự hiện nguồn. Món do bàn khác chế ra được nhận là nguyên liệu trung gian.
  - **Xuất Lua**: ra file theo định dạng `ox_inventory/data/crafting.lua` (tự điền `points` / `zones` của bàn). **Sao lưu / Khôi phục**: file `.json` toàn bộ dữ liệu.
- **Nhiệm vụ**: sơ đồ Cá nhân / Ban ngành (Police, Ambulance, Nhà Đài) / Cặp đôi → nhiệm vụ → từng bước yêu cầu + phần thưởng. Mỗi nhiệm vụ có kiểu làm lại (một lần, hằng ngày…) và trạng thái (ý tưởng, đang làm, đã có trong game). Thêm / đổi tên / xoá nhóm ngay trên sơ đồ.
- **Đội ngũ**: danh sách thành viên, vị trí, phụ trách.

### Dữ liệu dùng chung cả team (Supabase)

Mọi thay đổi tự lưu ngay, không có nút Lưu. Mặc định dữ liệu chỉ lưu trên trình duyệt của từng người. Để cả team thấy chung:

1. Tạo project miễn phí ở supabase.com.
2. Vào **SQL Editor**, chạy:

```sql
create table if not exists onyx_staff (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);
alter table onyx_staff enable row level security;
create policy "onyx staff read"   on onyx_staff for select using (true);
create policy "onyx staff insert" on onyx_staff for insert with check (true);
create policy "onyx staff update" on onyx_staff for update using (true);
alter publication supabase_realtime add table onyx_staff;
```

3. **Project Settings → API**: copy *Project URL* và *anon public key* vào `supabaseUrl` / `supabaseKey` trong `assets/js/config.js`.
4. Góc trên dashboard hiện "Dữ liệu: trực tiếp cả team" là xong — ai lưu gì, màn hình người khác đổi theo ngay. (Nếu hiện "dùng chung cả team" thì vẫn dùng chung, chỉ chậm hơn ~20 giây.)

> Lưu ý bảo mật: web tĩnh nên mật khẩu chỉ là lớp che, không phải khoá thật — ai biết đường dẫn `/staff/` và đọc code vẫn mở được trang, và anon key nằm công khai trong `config.js`. Không để thông tin nhạy cảm (mật khẩu, key server, IP admin, dữ liệu cá nhân) trên dashboard. Muốn khoá thật thì bật Cloudflare Access cho đường dẫn `/staff/` và cho bảng Supabase.

## 10. Web Onyx Police (`/police/`)

Web police gốc nằm nguyên trong thư mục `police/`, mở bằng mục **Onyx Police** trên thanh menu.

- Sửa nhân sự, xếp hạng: `police/data.js` · sửa luật: `police/laws.js`.
- Thư mục `api/` ở gốc lấy tên, avatar và danh sách sĩ quan từ Discord, chỉ chạy trên Vercel. Vào Vercel → project của web chính → Settings → Environment Variables, thêm lại `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID` (và các biến `DISCORD_...` khác nếu project police cũ có dùng), rồi Redeploy.
