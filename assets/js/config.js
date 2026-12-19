/* ============================================================
   ONYX COMMUNITY — CẤU HÌNH CHUNG
   Sửa 3 dòng dưới đây là đổi cho TOÀN BỘ các trang.
   - discord : link mời Discord
   - ip      : lệnh kết nối FiveM (người chơi dán vào F8)
   - openDate: giờ mở cửa để chạy đồng hồ đếm ngược.
               Để trống '' thì trang hiện "Đang mở cửa".
   ============================================================ */
var CONFIG = {
  discord : 'https://discord.gg/ONYX-DIEN-LINK-VAO-DAY',
  ip      : 'connect [IP SERVER]',
  openDate: '',  /* ví dụ: '2026-12-20T19:00:00+07:00' */

  /* Dashboard staff (/staff/): điền Supabase để cả team dùng chung dữ liệu.
     Để trống thì dữ liệu chỉ lưu trên trình duyệt của từng người. */
  supabaseUrl: 'https://oveusamqkuksbqdlpblj.supabase.co',   /* ví dụ: 'https://abcxyz.supabase.co' */
  supabaseKey: 'sb_publishable_m0wuHQBkEF-nCqAogceZAA_lwcbXAIw',   /* anon public key */

  /* Tên đội ngũ: chọn sau khi đăng nhập staff, mọi thứ ghi lên dashboard sẽ gắn tên này */
  staff: ['Tý', 'Lebill', 'Sonzee', 'Pika', 'Lildy', 'Lynkay', 'Phát', 'Voi', 'Jetray']
};
