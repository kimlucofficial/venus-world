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
- Ảnh nền đầu trang chủ: `street.webp`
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

- Gõ thiếu dấu `/` cuối (vd `/luat`) hosting tự thêm vào.
- `index.html` ở thư mục gốc chỉ chuyển sang `/trangchu/` (vẫn giữ thẻ og: để dán link vào Discord hiện khung có ảnh).
- Các file `.html` ở thư mục gốc (`luat.html`, `trangchu.html`, `luat-gang.html`, `hoi-dap.html`…) chỉ còn là trang chuyển hướng cho link cũ — **sửa nội dung trong thư mục**, không sửa các file này.
- Ảnh, CSS, JS dùng đường dẫn bắt đầu bằng `/assets/...`, nên mở file trực tiếp trên máy sẽ không hiện đủ — chạy thử bằng `python3 -m http.server` rồi vào `localhost:8000`.
- Thêm trang mới: tạo thư mục `ten-trang/` chứa `index.html` → link `/ten-trang/`.
