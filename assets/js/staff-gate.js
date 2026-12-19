/* ============================================================
   ONYX COMMUNITY — CỔNG STAFF BÍ MẬT
   Bấm logo ở chân trang 5 lần liên tiếp (trong 3 giây) để mở ô đăng nhập.
   Đăng nhập xong chọn tên (danh sách ở config.js → staff). Nhiều người đăng nhập cùng lúc được.
   Mật khẩu không nằm trong file: chỉ lưu mã băm SHA-256 của "tàikhoản\nmậtkhẩu".
   Đổi mật khẩu: chạy  printf 'taikhoan\nmatkhau' | sha256sum  rồi dán vào HASH.
   ============================================================ */
(function(){
  'use strict';
  var HASH = '88a99c73cfb915ef873f1f70ef375846f075f68987307dfe25e39b5d5cb9ca71';
  var KEY = 'onyx-staff';
  var doc = document;

  function sha256(text){
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error('insecure'));
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function(buf){
      return Array.prototype.map.call(new Uint8Array(buf), function(b){ return ('0' + b.toString(16)).slice(-2); }).join('');
    });
  }
  window.onyxStaffCheck = function(){ try { return sessionStorage.getItem(KEY) === HASH || localStorage.getItem(KEY) === HASH; } catch(e){ return false; } };

  var css = ''
  + '.sg{position:fixed;inset:0;z-index:120;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(7,6,6,.78);backdrop-filter:blur(8px);opacity:0;visibility:hidden;transition:opacity .25s,visibility .25s}'
  + '.sg.open{opacity:1;visibility:visible}'
  + '.sg form{position:relative;width:min(420px,100%);background:#0e0b0b;border:1px solid #2a2324;padding:34px 30px 28px;clip-path:polygon(18px 0,100% 0,100% calc(100% - 18px),calc(100% - 18px) 100%,0 100%,0 18px);transform:translateY(14px);transition:transform .25s}'
  + '.sg.open form{transform:none}'
  + '.sg form::before{content:"";position:absolute;left:0;top:0;width:100%;height:3px;background:var(--red,#e3121b)}'
  + '.sg h3{font-family:var(--fh,Impact);font-weight:400;font-size:34px;line-height:1;text-transform:uppercase;letter-spacing:1px}'
  + '.sg h3 em{font-style:normal;color:var(--red,#e3121b)}'
  + '.sg .sg-sub{color:#7d766d;font-size:13px;margin:6px 0 22px;letter-spacing:.5px}'
  + '.sg label{display:block;font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#b5aea4;margin:14px 0 6px}'
  + '.sg input{width:100%;background:#070606;border:1px solid #2a2324;color:#f2ede6;font:500 16px var(--fb,system-ui);padding:12px 14px;outline:0;transition:border-color .2s}'
  + '.sg input:focus{border-color:var(--red,#e3121b)}'
  + '.sg .err{min-height:20px;margin-top:12px;color:#ff2b35;font-size:13px;font-weight:600}'
  + '.sg .row{display:flex;gap:10px;margin-top:8px}'
  + '.sg .row .btn{flex:1;justify-content:center}'
  + '.sg .x{position:absolute;right:12px;top:10px;font-size:26px;line-height:1;color:#7d766d}'
  + '.sg .x:hover{color:#f2ede6}'
  + '.sg.shake form{animation:sgshake .35s}'
  + '.sg .who{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:4px}'
  + '.sg .who button{border:1px solid #2a2324;background:#070606;padding:12px 6px;font-weight:700;font-size:15px;color:#f2ede6;transition:border-color .2s,background .2s,color .2s}'
  + '.sg .who button:hover,.sg .who button:focus-visible{border-color:var(--red,#e3121b);background:rgba(227,18,27,.12);color:#fff}'
  + '.sg [hidden]{display:none!important}'
  + '@keyframes sgshake{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}';

  var box;
  function build(){
    var st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st);
    box = doc.createElement('div'); box.className = 'sg'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Đăng nhập staff');
    var names = (window.CONFIG && window.CONFIG.staff) || [];
    box.innerHTML = '<form autocomplete="off" novalidate>'
      + '<button type="button" class="x" aria-label="Đóng">×</button>'
      + '<h3>Onyx <em>Staff</em></h3>'
      + '<div class="s1"><p class="sg-sub">Khu vực dành riêng cho đội ngũ Onyx Community</p>'
      + '<label for="sgU">Tài khoản</label><input id="sgU" name="u" autocapitalize="off" spellcheck="false">'
      + '<label for="sgP">Mật khẩu</label><input id="sgP" name="p" type="password">'
      + '<div class="err" aria-live="polite"></div>'
      + '<div class="row"><button class="btn btn-red btn-sm" type="submit">Đăng nhập</button></div></div>'
      + '<div class="s2" hidden><p class="sg-sub">Bạn là ai? Mọi thứ bạn ghi lên dashboard sẽ gắn tên này</p>'
      + '<div class="who">' + names.map(function(n){ return '<button type="button" data-who="' + n.replace(/"/g, '&quot;') + '">' + n.replace(/</g, '&lt;') + '</button>'; }).join('') + '</div></div>'
      + '</form>';
    doc.body.appendChild(box);
    var f = box.querySelector('form'), err = box.querySelector('.err'), fails = 0, lockUntil = 0;
    box.querySelector('.who').addEventListener('click', function(e){
      var b = e.target.closest('[data-who]'); if (!b) return;
      try { sessionStorage.setItem(KEY + '-who', b.getAttribute('data-who')); } catch(x){}
      location.href = '/staff/';
    });
    /* danh sách tên lấy từ tab Đội ngũ trên kho chung; lỗi hoặc chưa có thì dùng config.js */
    function drawNames(list){
      var esc = function(t){ return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); };
      box.querySelector('.who').innerHTML = list.map(function(n){ return '<button type="button" data-who="' + esc(n) + '">' + esc(n) + '</button>'; }).join('');
    }
    function loadTeam(){
      var C = window.CONFIG || {};
      if (!C.supabaseUrl || !C.supabaseKey || !window.fetch) return;
      var h = { apikey: C.supabaseKey }; if (/^eyJ/.test(C.supabaseKey)) h.Authorization = 'Bearer ' + C.supabaseKey;
      fetch(C.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/onyx_staff?select=data&key=eq.team', { headers: h })
        .then(function(r){ return r.ok ? r.json() : []; })
        .then(function(rows){
          var t = rows && rows[0] && rows[0].data, out = [];
          (t || []).forEach(function(m){ var n = (m && m.name || '').trim(); if (n && out.indexOf(n) < 0) out.push(n); });
          if (out.length) drawNames(out);
        }, function(){});
    }
    function step2(){
      box.querySelector('.s1').hidden = true; box.querySelector('.s2').hidden = false;
      loadTeam();
      var first = box.querySelector('.who button'); if (first) first.focus();
    }
    box.step2 = step2;
    box.querySelector('.x').addEventListener('click', close);
    box.addEventListener('click', function(e){ if (e.target === box) close(); });
    addEventListener('keydown', function(e){ if (e.key === 'Escape' && box.classList.contains('open')) close(); });
    f.addEventListener('submit', function(e){
      e.preventDefault();
      if (Date.now() < lockUntil){ err.textContent = 'Thử lại sau ' + Math.ceil((lockUntil - Date.now()) / 1000) + ' giây'; return; }
      if (box.querySelector('.s1').hidden) return;
      var u = f.u.value.trim().toLowerCase(), p = f.p.value;
      if (!u || !p){ err.textContent = 'Nhập đủ tài khoản và mật khẩu'; return; }
      sha256(u + '\n' + p).then(function(h){
        if (h === HASH){
          try { sessionStorage.setItem(KEY, HASH); } catch(x){}
          err.textContent = '';
          step2();
        } else {
          fails++; f.p.value = '';
          if (fails >= 5){ lockUntil = Date.now() + 30000; fails = 0; err.textContent = 'Sai quá nhiều lần, thử lại sau 30 giây'; }
          else err.textContent = 'Sai tài khoản hoặc mật khẩu';
          box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
        }
      }, function(){ err.textContent = 'Trình duyệt không hỗ trợ, hãy mở web bằng https'; });
    });
  }
  function open(){
    var who = ''; try { who = sessionStorage.getItem(KEY + '-who') || ''; } catch(e){}
    if (window.onyxStaffCheck() && who){ location.href = '/staff/'; return; }
    if (!box) build();
    box.classList.add('open');
    if (window.onyxStaffCheck()){ box.step2(); return; }
    setTimeout(function(){ box.querySelector('#sgU').focus(); }, 60);
  }
  function close(){ if (box) box.classList.remove('open'); }

  /* ---------- nút bí mật: bấm logo chân trang 5 lần ---------- */
  var logo = doc.querySelector('.foot .wrap img');
  if (logo){
    var hits = [];
    logo.addEventListener('click', function(){
      var now = Date.now();
      hits = hits.filter(function(t){ return now - t < 3000; });
      hits.push(now);
      if (hits.length >= 5){ hits = []; open(); }
    });
  }
})();
