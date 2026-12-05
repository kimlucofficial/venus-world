/* ============================================================
   ONYX COMMUNITY — SCRIPT DÙNG CHUNG CHO MỌI TRANG
   Không cần sửa file này. Đổi Discord / IP / ngày mở ở config.js.
   ============================================================ */
(function(){
  'use strict';
  var CFG = window.CONFIG || {};
  var doc = document, root = doc.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var touch = matchMedia('(hover: none)').matches;
  var $ = function(s, c){ return (c || doc).querySelector(s); };
  var $$ = function(s, c){ return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };
  root.classList.add('js');

  /* ---------- link gọn: bỏ đuôi .html trên thanh địa chỉ ---------- */
  if (location.protocol.indexOf('http') === 0 && /index\.html$/.test(location.pathname)){
    var clean = location.pathname.replace(/index\.html$/, '');
    try { history.replaceState(null, '', clean + location.search + location.hash); } catch(e){}
  }

  /* ---------- toast ---------- */
  var toast = doc.getElementById('toast'), tt;
  function say(m){ if (!toast) return; toast.textContent = m; toast.classList.add('show'); clearTimeout(tt); tt = setTimeout(function(){ toast.classList.remove('show'); }, 1800); }
  window.onyxSay = say;
  window.onyxCopy = function(text, ok){
    function fb(){ say('Không copy được, hãy chọn và copy thủ công'); }
    try { navigator.clipboard.writeText(text).then(function(){ say(ok || 'Đã copy'); }, fb); } catch(e){ fb(); }
  };

  /* ---------- Discord / IP từ config ---------- */
  $$('[data-discord]').forEach(function(a){ if (CFG.discord) a.href = CFG.discord; });
  $$('[data-ip]').forEach(function(s){ if (CFG.ip) s.textContent = CFG.ip; });
  $$('[data-copy-ip]').forEach(function(b){
    b.addEventListener('click', function(){
      window.onyxCopy(CFG.ip || '', 'Đã copy lệnh kết nối');
      var lbl = b.querySelector('[data-copy-label]');
      if (lbl){ var old = lbl.textContent; lbl.textContent = 'Đã copy ✓'; setTimeout(function(){ lbl.textContent = old; }, 1800); }
    });
  });

  /* ---------- đếm ngược / trạng thái mở cửa ---------- */
  var cd = $$('[data-countdown]');
  if (cd.length){
    var target = CFG.openDate ? new Date(CFG.openDate).getTime() : NaN;
    var pad = function(n){ return (n < 10 ? '0' : '') + n; };
    var tick = function(){
      var left = target - Date.now();
      var txt = (!isFinite(left) || left <= 0) ? 'Đang mở cửa' :
        'Mở cửa sau ' + Math.floor(left / 864e5) + 'n ' + pad(Math.floor(left / 36e5) % 24) + ':' + pad(Math.floor(left / 6e4) % 60) + ':' + pad(Math.floor(left / 1e3) % 60);
      cd.forEach(function(e){ e.textContent = txt; });
      if (isFinite(left) && left > 0) setTimeout(tick, 1000);
    };
    tick();
  }

  /* ---------- màn mở đầu: chỉ chạy lần đầu mỗi phiên ---------- */
  var loader = $('.loader');
  if (loader){
    var seen = false; try { seen = sessionStorage.getItem('onyx-intro') === '1'; sessionStorage.setItem('onyx-intro', '1'); } catch(e){}
    if (seen || reduce) loader.classList.add('done');
    else setTimeout(function(){ loader.classList.add('done'); }, 1900);
  }

  /* ---------- menu điện thoại ---------- */
  var burger = $('.burger');
  if (burger){
    burger.addEventListener('click', function(){ var o = !root.classList.contains('menu-open'); root.classList.toggle('menu-open', o); burger.setAttribute('aria-expanded', o); });
    $$('.drawer a').forEach(function(a){ a.addEventListener('click', function(){ root.classList.remove('menu-open'); burger.setAttribute('aria-expanded', false); }); });
    addEventListener('keydown', function(e){ if (e.key === 'Escape') root.classList.remove('menu-open'); });
  }

  /* ---------- nhiễu hạt ---------- */
  var g = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  g.setAttribute('class', 'grain'); g.setAttribute('aria-hidden', 'true');
  g.innerHTML = '<filter id="onyxNoise"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(#onyxNoise)"/>';
  doc.body.appendChild(g);

  /* ---------- tia lửa bay ---------- */
  if (!reduce) $$('[data-embers]').forEach(function(box){
    var n = +box.getAttribute('data-embers') || 24, f = doc.createDocumentFragment();
    if (touch) n = Math.round(n / 2);
    for (var i = 0; i < n; i++){
      var s = doc.createElement('span'), z = [2,3,3,4,5,6][Math.floor(Math.random() * 6)];
      s.style.cssText = 'left:' + (Math.random() * 100).toFixed(1) + '%;width:' + z + 'px;height:' + z + 'px;animation-duration:' + (7 + Math.random() * 9).toFixed(1) + 's;animation-delay:' + (-Math.random() * 16).toFixed(1) + 's';
      f.appendChild(s);
    }
    box.appendChild(f);
  });

  /* ---------- xuất hiện khi cuộn ---------- */
  var rv = $$('.rv');
  if ('IntersectionObserver' in window && !reduce){
    var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if (e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }); }, {rootMargin: '0px 0px -10% 0px'});
    rv.forEach(function(e){ io.observe(e); });
  } else rv.forEach(function(e){ e.classList.add('in'); });

  /* ---------- ánh sáng đỏ đi theo chuột ---------- */
  if (!touch && !reduce) $$('[data-spot]').forEach(function(el){
    el.addEventListener('pointermove', function(e){ var r = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - r.left) + 'px'); el.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
  });

  /* ---------- parallax ảnh nền ---------- */
  var par = $$('[data-parallax]');
  if (par.length && !reduce){
    var busy = false;
    var run = function(){
      busy = false;
      par.forEach(function(img){
        var box = img.parentNode.getBoundingClientRect(), k = +img.getAttribute('data-parallax') || .15;
        if (box.bottom < 0 || box.top > innerHeight) return;
        img.style.transform = 'translate3d(0,' + ((box.top + box.height / 2 - innerHeight / 2) * -k).toFixed(1) + 'px,0)';
      });
    };
    addEventListener('scroll', function(){ if (!busy){ busy = true; requestAnimationFrame(run); } }, {passive: true});
    run();
  }
})();
