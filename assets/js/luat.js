/* ============================================================
   ONYX COMMUNITY — SCRIPT TRANG LUẬT (dùng chung cho 5 bộ luật)
   Đọc dữ liệu từ window.ONYX_LUAT (file data-luat-*.js của từng trang).
   Không cần sửa file này.
   ============================================================ */
(function(){
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function(s, c){ return (c || document).querySelector(s); };
  var $$ = function(s, c){ return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var say = window.onyxSay || function(){}, copy = window.onyxCopy || function(){};

  var DATA = window.ONYX_LUAT || {chuong: []};
  var NHAN = DATA.nhan || 'Chương';
  var boDau = function(s){ return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); };
  var gon = function(s){ return (s || '').replace(/^[\s\-–•+]+/, '').trim(); };
  var chuong = (DATA.chuong || []).filter(function(c){ return c && c.ten && (c.dieu || []).some(function(d){ return d && d.t; }); });
  var host = $('#luatBody'), toc = $('#luatToc'), khoi = [], tong = 0;
  function el(tag, cls, text){ var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function pad(n){ return n < 10 ? '0' + n : '' + n; }

  /* ---------- dựng nội dung ---------- */
  chuong.forEach(function(c, ci){
    var dieu = c.dieu.filter(function(d){ return d && d.t; });
    tong += dieu.length;
    var sec = el('section', 'chap'); sec.id = c.id || ('chuong-' + (ci + 1));
    var h = el('div', 'chap-h');
    h.appendChild(el('span', 'no', pad(ci + 1)));
    var hx = el('div'); hx.appendChild(el('small', null, NHAN + ' ' + pad(ci + 1))); hx.appendChild(el('h2', 'hl', c.ten));
    if (c.mo) hx.appendChild(el('p', 'hl', c.mo));
    h.appendChild(hx); sec.appendChild(h);

    var rules = [];
    dieu.forEach(function(d, di){
      var r = el('article', 'rule'); r.id = 'dieu-' + (ci + 1) + '-' + (di + 1);
      var q = el('button', 'rule-q'); q.type = 'button'; q.setAttribute('aria-expanded', 'false');
      q.appendChild(el('span', 'n', d.so || ((ci + 1) + '.' + (di + 1))));
      q.appendChild(el('span', 't hl', d.t));
      q.appendChild(el('span', 'plus'));
      q.insertBefore(el('span', d.phat ? 'tag' : 'tag none', d.phat ? 'Có xử phạt' : ''), q.lastChild);
      var b = el('div', 'rule-b'), inner = el('div'), box = el('div', 'rule-in');
      b.appendChild(inner); inner.appendChild(box);
      var find = d.t + ' ';
      (d.n || []).forEach(function(part, pi){
        if (typeof part === 'string'){
          if (pi === 0 && gon(part) === gon(d.t)) { find += part + ' '; return; }
          box.appendChild(el('p', 'hl', part)); find += part + ' ';
        } else if (part && part.ds){
          var ul = el('ul'); part.ds.forEach(function(x){ ul.appendChild(el('li', 'hl', x)); find += x + ' '; }); box.appendChild(ul);
        }
      });
      if (d.phat){
        var ph = el('div', 'phat'); ph.appendChild(el('small', null, 'Xử phạt'));
        String(d.phat).split('\n').forEach(function(line){ if (line.trim()) ph.appendChild(el('span', 'hl', line)); });
        box.appendChild(ph); find += d.phat;
      }
      if (!box.children.length) box.appendChild(el('p', null, d.t));
      var tools = el('div', 'rule-tools'), cp = el('button', null, 'Copy link điều ' + (d.so || ''));
      cp.type = 'button';
      cp.addEventListener('click', function(){ copy(location.href.split('#')[0].split('?')[0] + '#' + r.id, 'Đã copy link điều ' + (d.so || '')); });
      tools.appendChild(cp); box.appendChild(tools);
      q.addEventListener('click', function(){ setOpen(r, !r.classList.contains('open')); r.classList.remove('auto'); });
      r.appendChild(q); r.appendChild(b); sec.appendChild(r);
      r.dataset.find = boDau(find + ' ' + c.ten + ' ' + (c.mo || ''));
      rules.push(r);
    });
    host.appendChild(sec);

    var a = el('a'); a.href = '#' + sec.id;
    a.appendChild(el('span', null, pad(ci + 1))); a.appendChild(el('span', null, c.muc || (c.ten.charAt(0) + c.ten.slice(1).toLowerCase()))); a.appendChild(el('span', null, dieu.length));
    toc.appendChild(a);
    khoi.push({sec: sec, link: a, rules: rules});
  });
  function setOpen(r, o){ r.classList.toggle('open', o); $('.rule-q', r).setAttribute('aria-expanded', o); }

  $('#mDate').textContent = DATA.capNhat || '—';
  var countEl = $('#luatCount'); countEl.textContent = '';

  /* ---------- mở / thu tất cả ---------- */
  var allBtn = $('#luatAll'), allOpen = false;
  allBtn.addEventListener('click', function(){
    allOpen = !allOpen; $$('.rule', host).forEach(function(r){ if (r.style.display !== 'none') setOpen(r, allOpen); });
    allBtn.textContent = allOpen ? 'Thu gọn' : 'Mở tất cả';
  });

  /* ---------- tìm kiếm bỏ dấu + tô sáng ---------- */
  var search = $('#luatSearch'), clear = $('#luatClear'), empty = $('#luatEmpty');
  var hls = $$('.hl', host); hls.forEach(function(e){ e.dataset.goc = e.textContent; });
  function toSang(qk){
    hls.forEach(function(e){
      var goc = e.dataset.goc;
      if (!qk){ if (e.firstElementChild) e.textContent = goc; return; }
      var chuan = ''; for (var i = 0; i < goc.length; i++) chuan += (boDau(goc[i])[0] || goc[i]);
      var idx = chuan.indexOf(qk);
      if (idx < 0){ if (e.firstElementChild) e.textContent = goc; return; }
      e.textContent = ''; var from = 0;
      while (idx > -1){
        if (idx > from) e.appendChild(document.createTextNode(goc.slice(from, idx)));
        var m = document.createElement('mark'); m.textContent = goc.slice(idx, idx + qk.length); e.appendChild(m);
        from = idx + qk.length; idx = chuan.indexOf(qk, from);
      }
      if (from < goc.length) e.appendChild(document.createTextNode(goc.slice(from)));
    });
  }
  function loc(){
    var raw = search.value.trim(), qk = boDau(raw), hien = 0;
    clear.hidden = !raw;
    khoi.forEach(function(k){
      var con = 0;
      k.rules.forEach(function(r){ var ok = !qk || r.dataset.find.indexOf(qk) > -1; r.style.display = ok ? '' : 'none'; if (ok) con++; });
      k.sec.style.display = con ? '' : 'none'; k.link.style.display = con ? '' : 'none';
      k.link.lastChild.textContent = con; hien += con;
    });
    toSang(qk.length > 1 ? qk : '');
    $$('.rule', host).forEach(function(r){
      var mo = qk && hien <= 10 && r.style.display !== 'none';
      if (mo && !r.classList.contains('open')){ setOpen(r, true); r.classList.add('auto'); }
      else if (!mo && r.classList.contains('auto')){ setOpen(r, false); r.classList.remove('auto'); }
    });
    empty.hidden = !!hien;
    countEl.textContent = qk ? ('Tìm thấy ' + hien + ' điều') : '';
    $$('.chips button').forEach(function(b){ b.classList.toggle('on', boDau(b.dataset.q) === qk); });
    try { var u = new URL(location.href); if (raw) u.searchParams.set('q', raw); else u.searchParams.delete('q'); history.replaceState(null, '', u.toString()); } catch(e){}
    spy();
  }
  var tq; search.addEventListener('input', function(){ clearTimeout(tq); tq = setTimeout(loc, 90); });
  clear.addEventListener('click', function(){ search.value = ''; loc(); search.focus(); });
  document.addEventListener('keydown', function(e){
    var tag = (document.activeElement || {}).tagName;
    if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA'){ e.preventDefault(); search.focus(); search.select(); }
    else if (e.key === 'Escape' && document.activeElement === search && search.value){ search.value = ''; loc(); }
  });
  $$('.chips button').forEach(function(b){
    b.addEventListener('click', function(){
      search.value = b.dataset.q; loc();
      var first = khoi.filter(function(k){ return k.sec.style.display !== 'none'; })[0];
      if (first) first.sec.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'start'});
    });
  });
  try { var q0 = new URL(location.href).searchParams.get('q'); if (q0){ search.value = q0; loc(); } } catch(e){}

  /* ---------- mở thẳng điều khi link có #dieu-x-y ---------- */
  (function(){
    var id = decodeURIComponent((location.hash || '').slice(1)); if (id.indexOf('dieu-') !== 0) return;
    var r = document.getElementById(id); if (!r) return;
    setOpen(r, true); setTimeout(function(){ r.scrollIntoView({block: 'center'}); r.classList.add('flash'); }, 200);
  })();

  /* ---------- thanh dính + mục lục sáng theo vị trí cuộn ---------- */
  var tools = $('#tools');
  function setStick(){ document.documentElement.style.setProperty('--stick', tools.offsetHeight + 'px'); }
  setStick(); addEventListener('resize', setStick);
  var raf = 0;
  function spy(){
    if (raf) return;
    raf = requestAnimationFrame(function(){
      raf = 0;
      var cur = null, lim = tools.offsetHeight + innerHeight * .25;
      khoi.forEach(function(k){ if (k.sec.style.display !== 'none' && k.sec.getBoundingClientRect().top <= lim) cur = k; });
      if (!cur) cur = khoi.filter(function(k){ return k.sec.style.display !== 'none'; })[0];
      khoi.forEach(function(k){ k.link.classList.toggle('on', k === cur); });
      if (cur && toc.scrollWidth > toc.clientWidth + 4){ var L = cur.link.offsetLeft - 20; if (Math.abs(toc.scrollLeft - L) > 40) toc.scrollTo({left: L, behavior: 'smooth'}); }
    });
  }
  addEventListener('scroll', spy, {passive: true}); spy();
})();
