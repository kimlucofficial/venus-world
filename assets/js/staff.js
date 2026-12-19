/* ============================================================
   ONYX COMMUNITY — STAFF PANEL
   Dữ liệu: nếu config.js có supabaseUrl + supabaseKey thì cả team dùng chung,
   nếu không thì lưu trên trình duyệt (localStorage) của từng người.
   ============================================================ */
(function(){
  'use strict';
  var CFG = window.CONFIG || {};
  var doc = document;
  var $ = function(s, c){ return (c || doc).querySelector(s); };
  var $$ = function(s, c){ return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };
  var say = window.onyxSay || function(){};
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var uid = function(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };

  /* ---------- dữ liệu mặc định ---------- */
  var DEFAULTS = {
    notes: [],
    tasks: [],
    crafting: {
      v: 2,
      /* nhóm chế tạo */
      cats: [ { id: 'vukhi', ten: 'Vũ khí' }, { id: 'balo', ten: 'Balo' }, { id: 'linhtinh', ten: 'Item linh tinh' }, { id: 'gacha', ten: 'Gacha' }, { id: 'do', ten: 'Đồ' } ],
      benches: [
        { id: 'b-vukhi', ten: 'Bàn chế vũ khí', cat: 'vukhi', items: [] },
        { id: 'b-balo', ten: 'Bàn chế balo', cat: 'balo', items: [] },
        { id: 'b-linhtinh', ten: 'Bàn chế item linh tinh', cat: 'linhtinh', items: [] },
        { id: 'b-gacha', ten: 'Bàn chế gacha', cat: 'gacha', items: [] },
        { id: 'b-do', ten: 'Bàn chế đồ', cat: 'do', items: [] }
      ],
      /* nguồn của nguyên liệu */
      srcs: [ { id: 'sach', ten: 'Nghề sạch' }, { id: 'ban', ten: 'Nghề bẩn' } ],
      mats: []
    },
    missions: {
      groups: [
        { id: 'canhan', ten: 'Cá nhân', parent: '' },
        { id: 'bannganh', ten: 'Ban ngành', parent: '' },
        { id: 'police', ten: 'Police', parent: 'bannganh' },
        { id: 'ambulance', ten: 'Ambulance', parent: 'bannganh' },
        { id: 'nhadai', ten: 'Nhà Đài', parent: 'bannganh' },
        { id: 'capdoi', ten: 'Cặp đôi', parent: '' }
      ],
      items: []
    },
    meta: { seeds: [] },
    team: (CFG.staff || []).map(function(n, i){ return { id: 't' + (i + 1), name: n, role: 'Staff', dc: '', note: '' }; }),
    log: []
  };
  var LOG_MAX = 60;

  /* ---------- người đang đăng nhập ---------- */
  var NAMES = CFG.staff || [];
  var ME = ''; try { ME = sessionStorage.getItem('onyx-staff-who') || ''; } catch(e){}
  if (NAMES.indexOf(ME) < 0) ME = '';
  var KEYS = Object.keys(DEFAULTS);
  var DB = {};
  var clone = function(o){ return JSON.parse(JSON.stringify(o)); };

  /* ---------- nơi lưu ---------- */
  var remote = !!(CFG.supabaseUrl && CFG.supabaseKey);
  var API = remote ? CFG.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/onyx_staff' : '';
  var HEAD = remote ? { apikey: CFG.supabaseKey, 'Content-Type': 'application/json' } : null;
  /* key kiểu cũ (eyJ…) cần thêm Authorization; key mới sb_publishable_… chỉ cần apikey */
  if (remote && /^eyJ/.test(CFG.supabaseKey)) HEAD.Authorization = 'Bearer ' + CFG.supabaseKey;

  function rGet(keys){
    var q = keys ? '&key=in.(' + keys.join(',') + ')' : '';
    return fetch(API + '?select=key,data' + q, { headers: HEAD }).then(function(r){ if (!r.ok) throw r; return r.json(); });
  }
  function rPut(key, data){
    var h = clone(HEAD); h.Prefer = 'resolution=merge-duplicates,return=minimal';
    return fetch(API + '?on_conflict=key', { method: 'POST', headers: h, body: JSON.stringify({ key: key, data: data, updated_at: new Date().toISOString() }) })
      .then(function(r){ if (!r.ok) throw r; });
  }
  /* đọc lý do lỗi từ Supabase để hiện cho người dùng */
  function explain(r){
    if (!r || typeof r.json !== 'function') return Promise.resolve('không kết nối được Supabase');
    return r.json().then(function(j){
      var m = (j && (j.message || j.msg || j.error)) || '';
      console.warn('[Onyx Staff] Supabase', r.status, j);
      if (r.status === 401 || /permission denied|row-level security/i.test(m)) return 'chưa cấp quyền cho bảng onyx_staff (mã ' + r.status + ')';
      if (r.status === 404 || /does not exist|schema cache/i.test(m)) return 'không tìm thấy bảng onyx_staff (mã ' + r.status + ')';
      return 'mã ' + r.status + (m ? ' — ' + m : '');
    }, function(){ return 'mã ' + r.status; });
  }
  function lGet(key){ try { var v = localStorage.getItem('onyx-staff-data:' + key); return v ? JSON.parse(v) : null; } catch(e){ return null; } }
  function lPut(key, data){ try { localStorage.setItem('onyx-staff-data:' + key, JSON.stringify(data)); } catch(e){ say('Không lưu được dữ liệu'); } }

  var syncEl = $('#sync');
  function syncMsg(t, bad){ syncEl.innerHTML = 'Dữ liệu: <b>' + esc(t) + '</b>'; syncEl.classList.toggle('err', !!bad); }

  function loadAll(){
    if (!remote){
      KEYS.forEach(function(k){ DB[k] = lGet(k) || clone(DEFAULTS[k]); });
      syncMsg('chỉ trên máy này');
      return Promise.resolve();
    }
    return rGet().then(function(rows){
      KEYS.forEach(function(k){ DB[k] = clone(DEFAULTS[k]); });
      rows.forEach(function(r){ if (KEYS.indexOf(r.key) > -1 && r.data != null) DB[r.key] = r.data; });
      syncMsg('dùng chung cả team');
    }, function(r){
      KEYS.forEach(function(k){ DB[k] = DB[k] || clone(DEFAULTS[k]); });
      syncMsg('lỗi kết nối', true);
      explain(r).then(function(m){ say('Không tải được dữ liệu: ' + m); });
    });
  }

  /* Sửa dữ liệu: lấy bản mới nhất trước rồi mới ghi, để 2 người sửa cùng lúc không đè mất của nhau */
  var busy = false;
  function save(key, fn){
    if (!remote){ fn(DB[key]); lPut(key, DB[key]); return Promise.resolve(true); }
    return rGet([key]).then(function(rows){
      if (rows[0] && rows[0].data != null) DB[key] = rows[0].data;
      fn(DB[key]);
      return rPut(key, DB[key]);
    }).then(function(){ syncMsg(live ? 'trực tiếp cả team' : 'dùng chung cả team'); return true; }, function(r){
      syncMsg('lỗi lưu, thử lại', true);
      return explain(r).then(function(m){ say('Lưu thất bại: ' + m); return false; });
    });
  }
  /* logText: ghi vào "Hoạt động gần đây" kèm tên người đang đăng nhập */
  function mutate(key, fn, logText){
    busy = true;
    return save(key, fn).then(function(ok){
      if (ok && logText) return save('log', function(a){ a.unshift({ who: ME, text: logText, at: Date.now() }); a.length = Math.min(a.length, LOG_MAX); });
    }).then(function(){ busy = false; renderAll(); });
  }

  /* tự cập nhật khi người khác sửa: trực tiếp qua Supabase Realtime, dự phòng tải lại mỗi 60 giây */
  var live = false;
  if (remote){
    try {
      if (window.supabase && window.supabase.createClient){
        var sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey);
        var pending = null;
        sb.channel('onyx-staff-live')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'onyx_staff' }, function(p){
            var r = p.new; if (!r || KEYS.indexOf(r.key) < 0 || r.data == null) return;
            DB[r.key] = r.data;
            clearTimeout(pending); pending = setTimeout(function(){ if (!busy) renderAll(); }, 120);
          })
          .subscribe(function(st){
            live = st === 'SUBSCRIBED';
            if (live) syncMsg('trực tiếp cả team');
            else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') syncMsg('dùng chung cả team');
          });
      }
    } catch(e){}
    setInterval(function(){
      if (busy || doc.hidden || $$('.sp-modal:not([hidden])').length) return;
      loadAll().then(function(){ if (live) syncMsg('trực tiếp cả team'); renderAll(); });
    }, live ? 60000 : 20000);
  }

  var whoWait = false;
  var meEl = $('#me'), whoModal = $('#whoModal'), whoList2 = $('#whoList2');
  whoList2.innerHTML = NAMES.map(function(n){ return '<button type="button" data-who="' + esc(n) + '">' + esc(n) + '</button>'; }).join('');
  function setMe(n){
    ME = n; meEl.textContent = n || '—';
    try { sessionStorage.setItem('onyx-staff-who', n); } catch(e){}
    $$('button', whoList2).forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-who') === n); });
  }
  whoList2.addEventListener('click', function(e){
    var b = e.target.closest('[data-who]'); if (!b) return;
    setMe(b.getAttribute('data-who')); whoModal.hidden = true;
    if (whoWait && DB.meta){ whoWait = false; applySeed(); }
  });
  $('#changeMe').addEventListener('click', function(){ whoModal.hidden = false; });
  setMe(ME);
  if (!ME) whoModal.hidden = false;

  /* ---------- tab ---------- */
  var tabs = $$('.sp-tabs button');
  function showTab(name){
    tabs.forEach(function(b){ b.setAttribute('aria-selected', b.getAttribute('data-tab') === name); });
    $$('.sp-pane').forEach(function(p){ p.hidden = p.id !== 'tab-' + name; });
    if (name === 'craft' && DB.crafting) renderMap();
    if (name === 'mission' && DB.missions) missionMap.render();
    try { sessionStorage.setItem('onyx-staff-tab', name); } catch(e){}
  }
  tabs.forEach(function(b){ b.addEventListener('click', function(){ showTab(b.getAttribute('data-tab')); }); });
  try { var t0 = sessionStorage.getItem('onyx-staff-tab'); if (t0 && $('#tab-' + t0)) showTab(t0); } catch(e){}

  $('#logout').addEventListener('click', function(){
    try { sessionStorage.removeItem('onyx-staff'); sessionStorage.removeItem('onyx-staff-who'); localStorage.removeItem('onyx-staff'); } catch(e){}
    location.replace('/trangchu/');
  });

  var now = new Date();
  $('#today').textContent = 'Hôm nay ' + ['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy'][now.getDay()] + ', ' + now.toLocaleDateString('vi-VN');

  /* ---------- modal ---------- */
  function openModal(m){ m.hidden = false; var f = $('input,textarea', m); if (f) setTimeout(function(){ f.focus(); }, 30); }
  function closeModal(m){ m.hidden = true; }
  var canClose = function(m){ return m !== whoModal || !!ME; };
  $$('.sp-modal').forEach(function(m){
    m.addEventListener('click', function(e){ if ((e.target === m || e.target.hasAttribute('data-close')) && canClose(m)) closeModal(m); });
  });
  addEventListener('keydown', function(e){ if (e.key === 'Escape') $$('.sp-modal').forEach(function(m){ if (canClose(m)) closeModal(m); }); });
  var short = function(t){ t = String(t || ''); return t.length > 48 ? t.slice(0, 46) + '…' : t; };
  var fmtDate = function(ts){ var d = new Date(ts); return d.toLocaleDateString('vi-VN') + ' ' + d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); };

  /* ================= THÔNG BÁO ================= */
  var noteForm = $('#noteForm');
  noteForm.addEventListener('submit', function(e){
    e.preventDefault();
    var text = noteForm.text.value.trim();
    if (!text) return;
    mutate('notes', function(a){ a.unshift({ id: uid(), text: text, by: ME, at: Date.now(), pin: false }); }, 'đăng thông báo "' + short(text) + '"');
    noteForm.text.value = '';
  });
  function renderNotes(){
    var box = $('#notes'), a = DB.notes.slice().sort(function(x, y){ return (y.pin - x.pin) || (y.at - x.at); });
    if (!a.length){ box.innerHTML = '<p class="sp-empty">Chưa có thông báo nào</p>'; return; }
    box.innerHTML = a.map(function(n){
      return '<div class="sp-note' + (n.pin ? ' pin' : '') + '" data-id="' + esc(n.id) + '"><p>' + esc(n.text) + '</p>'
        + '<footer>' + (n.by ? '<b>' + esc(n.by) + '</b> · ' : '') + fmtDate(n.at) + (n.pin ? ' · Đã ghim' : '') + '</footer>'
        + '<div class="acts"><button class="sp-ic" data-act="pin" title="' + (n.pin ? 'Bỏ ghim' : 'Ghim') + '" aria-label="Ghim">' + (n.pin ? '◆' : '◇') + '</button>'
        + '<button class="sp-ic del" data-act="del" title="Xoá" aria-label="Xoá">×</button></div></div>';
    }).join('');
  }
  $('#notes').addEventListener('click', function(e){
    var b = e.target.closest('[data-act]'); if (!b) return;
    var id = b.closest('.sp-note').getAttribute('data-id'), act = b.getAttribute('data-act');
    if (act === 'del' && !confirm('Xoá thông báo này?')) return;
    var n = DB.notes.filter(function(x){ return x.id === id; })[0]; if (!n) return;
    mutate('notes', function(a){
      for (var i = 0; i < a.length; i++) if (a[i].id === id){ if (act === 'del') a.splice(i, 1); else a[i].pin = !a[i].pin; break; }
    }, (act === 'del' ? 'xoá' : (n.pin ? 'bỏ ghim' : 'ghim')) + ' thông báo "' + short(n.text) + '"');
  });

  /* ================= VIỆC CẦN LÀM ================= */
  var ORDER = ['todo', 'doing', 'done'];
  var taskForm = $('#taskForm');
  taskForm.addEventListener('submit', function(e){
    e.preventDefault();
    var title = taskForm.title.value.trim(), who = taskForm.who.value.trim();
    if (!title) return;
    mutate('tasks', function(a){ a.push({ id: uid(), title: title, who: who, s: 'todo', at: Date.now(), by: ME }); }, 'thêm việc "' + short(title) + '"' + (who ? ' cho ' + who : ''));
    taskForm.reset();
  });
  function renderTasks(){
    ORDER.forEach(function(s, si){
      var col = $('.sp-col[data-s="' + s + '"]'), list = DB.tasks.filter(function(t){ return t.s === s; });
      $('h3 i', col).textContent = list.length;
      $('.sp-tasks', col).innerHTML = list.length ? list.map(function(t){
        return '<div class="sp-task" data-id="' + esc(t.id) + '"><b>' + esc(t.title) + '</b>'
          + (t.who ? '<small>Phụ trách: ' + esc(t.who) + '</small>' : '')
          + (t.by ? '<div class="by">' + (t.upBy ? esc(t.upBy) + ' cập nhật' : esc(t.by) + ' tạo') + '</div>' : '')
          + '<div class="acts">'
          + (si > 0 ? '<button class="sp-ic" data-act="prev" title="Lùi lại" aria-label="Lùi lại">←</button>' : '')
          + (si < 2 ? '<button class="sp-ic" data-act="next" title="Chuyển tiếp" aria-label="Chuyển tiếp">→</button>' : '')
          + '<button class="sp-ic del" data-act="del" title="Xoá" aria-label="Xoá">×</button></div></div>';
      }).join('') : '<p class="sp-empty" style="padding:4px 2px">Trống</p>';
    });
  }
  $('#board').addEventListener('click', function(e){
    var b = e.target.closest('[data-act]'); if (!b) return;
    var id = b.closest('.sp-task').getAttribute('data-id'), act = b.getAttribute('data-act');
    if (act === 'del' && !confirm('Xoá công việc này?')) return;
    var t = DB.tasks.filter(function(x){ return x.id === id; })[0]; if (!t) return;
    var to = ORDER[Math.max(0, Math.min(2, ORDER.indexOf(t.s) + (act === 'next' ? 1 : -1)))];
    var LBL = { todo: 'Cần làm', doing: 'Đang làm', done: 'Đã xong' };
    mutate('tasks', function(a){
      for (var i = 0; i < a.length; i++) if (a[i].id === id){
        if (act === 'del') a.splice(i, 1);
        else { a[i].s = to; a[i].upBy = ME; }
        break;
      }
    }, act === 'del' ? 'xoá việc "' + short(t.title) + '"' : 'chuyển "' + short(t.title) + '" sang ' + LBL[to]);
  });

  $('#lawForm').addEventListener('submit', function(e){
    e.preventDefault();
    var q = this.q.value.trim();
    window.open('/luat/' + (q ? '?q=' + encodeURIComponent(q) : ''), '_blank', 'noopener');
  });

  /* ================= CHẾ TẠO ================= */
  /* Danh mục (Nghề sạch / Nghề bẩn / …) → bàn chế tạo → công thức */
  var curBench = null;
  function cats(){
    var c = DB.crafting;
    if (!c.v){
      /* dữ liệu cũ: danh mục Nghề sạch/bẩn chuyển thành nguồn nguyên liệu, thêm 5 nhóm chế tạo */
      var old = c.cats || [];
      c.srcs = old.length ? old : clone(DEFAULTS.crafting.srcs);
      c.cats = clone(DEFAULTS.crafting.cats);
      var keepB = c.benches || [];
      c.benches = clone(DEFAULTS.crafting.benches).concat(keepB.filter(function(b){ return b.items && b.items.length; }).map(function(b){ b.cat = 'linhtinh'; return b; }));
      c.v = 2;
    }
    if (!c.cats || !c.cats.length) c.cats = clone(DEFAULTS.crafting.cats);
    return c.cats;
  }
  function srcs(){
    var c = DB.crafting; cats();
    if (!c.srcs || !c.srcs.length) c.srcs = clone(DEFAULTS.crafting.srcs);
    return c.srcs;
  }
  function findSrc(id){ return srcs().filter(function(x){ return x.id === id; })[0]; }
  function benches(){
    var list = DB.crafting.benches || (DB.crafting.benches = []), c0 = cats()[0].id, ids = cats().map(function(c){ return c.id; });
    list.forEach(function(b){ if (ids.indexOf(b.cat) < 0) b.cat = c0; });
    return list;
  }
  function findBench(id){ return benches().filter(function(b){ return b.id === id; })[0]; }
  function findCat(id){ return cats().filter(function(c){ return c.id === id; })[0]; }
  function mats(){
    var list = DB.crafting.mats || (DB.crafting.mats = []), c0 = srcs()[0].id, ids = srcs().map(function(c){ return c.id; });
    list.forEach(function(m){ if (ids.indexOf(m.cat) < 0) m.cat = c0; });
    return list;
  }
  function matByCode(code){
    if (!code) return null;
    var f = fold(code).trim();
    return mats().filter(function(m){ return m.code === code; })[0] || mats().filter(function(m){ return fold(m.label).trim() === f || (m.code && fold(m.code) === f); })[0];
  }
  /* bàn nào chế ra món này (nguyên liệu trung gian) */
  function producedBy(code){
    var out = []; benches().forEach(function(b){ if (b.items.some(function(it){ return it.name === code; })) out.push(b); });
    return out;
  }
  /* món này được dùng trong những công thức nào */
  function usedIn(code){
    var out = []; benches().forEach(function(b){ b.items.forEach(function(it){ if (it.ingredients.some(function(g){ return g.name === code; })) out.push({ bench: b, item: it }); }); });
    return out;
  }
  /* mô tả nguồn của 1 nguyên liệu: { label, text, miss } */
  function srcOf(code){
    var m = matByCode(code), pb = producedBy(code);
    if (m){ var c = findSrc(m.cat); return { label: m.label, text: (c ? c.ten + ' · ' : '') + m.src, miss: false }; }
    if (pb.length) return { label: '', text: 'Chế tạo ở ' + pb.map(function(b){ return b.ten; }).join(', '), miss: false };
    return { label: '', text: 'chưa ghi nguồn', miss: true };
  }

  function renderBenches(){
    var list = benches();
    if (!findBench(curBench)) curBench = list[0] ? list[0].id : null;
    $('#benches').innerHTML = cats().map(function(c){
      var mine = list.filter(function(b){ return b.cat === c.id; });
      return '<div class="sp-cat" data-cat="' + esc(c.id) + '">'
        + '<div class="sp-cat-h"><span>' + esc(c.ten) + '</span>'
        + '<button class="sp-ic" data-act="addb" title="Thêm bàn vào ' + esc(c.ten) + '" aria-label="Thêm bàn">+</button>'
        + '<button class="sp-ic" data-act="renc" title="Đổi tên nhóm" aria-label="Đổi tên nhóm">✎</button>'
        + '<button class="sp-ic del" data-act="delc" title="Xoá nhóm" aria-label="Xoá nhóm">×</button></div>'
        + (mine.length ? mine.map(function(b){
          return '<div class="sp-bench' + (b.id === curBench ? ' on' : '') + '" data-id="' + esc(b.id) + '" tabindex="0">'
            + '<span>' + esc(b.ten) + '</span><i>' + b.items.length + '</i>'
            + '<button class="sp-ic" data-act="ren" title="Đổi tên / chuyển nhóm" aria-label="Đổi tên">✎</button>'
            + '<button class="sp-ic del" data-act="del" title="Xoá bàn" aria-label="Xoá bàn">×</button></div>';
        }).join('') : '<p class="sp-empty sp-cat-empty">Chưa có bàn chế tạo</p>')
        + '</div>';
    }).join('');
    renderRecipes();
  }

  function addBench(catId){
    var c = findCat(catId); if (!c) return;
    var n = prompt('Tên bàn chế tạo mới trong ' + c.ten, ''); if (!n || !n.trim()) return;
    var id = uid();
    mutate('crafting', function(d){ cats(); (d.benches = d.benches || []).push({ id: id, ten: n.trim(), cat: catId, items: [] }); }, 'thêm bàn "' + n.trim() + '" vào ' + c.ten)
      .then(function(){ curBench = id; renderBenches(); });
  }

  $('#benches').addEventListener('click', function(e){
    var b = e.target.closest('[data-act]'), row = e.target.closest('.sp-bench'), catEl = e.target.closest('.sp-cat');
    var act = b && b.getAttribute('data-act');
    if (catEl && act && act.slice(-1) === 'c' || act === 'addb'){
      var cid = catEl.getAttribute('data-cat'), c = findCat(cid);
      if (act === 'addb') return addBench(cid);
      if (act === 'renc'){
        var nn = prompt('Tên nhóm', c.ten); if (!nn || !nn.trim()) return;
        return mutate('crafting', function(d){ cats().forEach(function(x){ if (x.id === cid) x.ten = nn.trim(); }); }, 'đổi tên nhóm "' + c.ten + '" thành "' + nn.trim() + '"');
      }
      if (act === 'delc'){
        if (cats().length < 2){ say('Phải còn ít nhất 1 nhóm'); return; }
        var inside = benches().filter(function(x){ return x.cat === cid; });
        var cnt = inside.reduce(function(n, x){ return n + x.items.length; }, 0);
        if (!confirm('Xoá nhóm "' + c.ten + '" cùng ' + inside.length + ' bàn và ' + cnt + ' công thức bên trong?')) return;
        return mutate('crafting', function(d){
          d.cats = cats().filter(function(x){ return x.id !== cid; });
          d.benches = (d.benches || []).filter(function(x){ return x.cat !== cid; });
        }, 'xoá nhóm chế tạo "' + c.ten + '"');
      }
    }
    if (!row) return;
    var id = row.getAttribute('data-id');
    if (!b){ curBench = id; renderBenches(); return; }
    var bench = findBench(id);
    if (act === 'ren'){
      var n = prompt('Tên bàn chế tạo', bench.ten); if (!n || !n.trim()) return;
      var to = bench.cat;
      if (cats().length > 1){
        var opts = cats().map(function(x, i){ return (i + 1) + '. ' + x.ten; }).join('\n');
        var pick = prompt('Thuộc nhóm nào? Nhập số:\n' + opts, String(cats().map(function(x){ return x.id; }).indexOf(bench.cat) + 1));
        if (pick === null) return;
        var ci = cats()[(+pick || 0) - 1]; if (ci) to = ci.id;
      }
      var tc = findCat(to);
      mutate('crafting', function(d){ benches().forEach(function(x){ if (x.id === id){ x.ten = n.trim(); x.cat = to; } }); },
        'sửa bàn "' + bench.ten + '"' + (n.trim() !== bench.ten ? ' thành "' + n.trim() + '"' : '') + (to !== bench.cat && tc ? ', chuyển sang ' + tc.ten : ''));
    } else if (act === 'del'){
      if (!confirm('Xoá "' + bench.ten + '" cùng ' + bench.items.length + ' công thức bên trong?')) return;
      mutate('crafting', function(d){ d.benches = d.benches.filter(function(x){ return x.id !== id; }); }, 'xoá bàn chế tạo "' + bench.ten + '"');
    }
  });
  $('#benches').addEventListener('keydown', function(e){ if (e.key === 'Enter' && e.target.classList.contains('sp-bench')) e.target.click(); });
  $('#addBench').addEventListener('click', function(){
    var n = prompt('Tên nhóm chế tạo mới (ví dụ: Thuốc, Xe…)', ''); if (!n || !n.trim()) return;
    var id = uid();
    mutate('crafting', function(d){ cats(); d.cats.push({ id: id, ten: n.trim() }); d.benches.push({ id: uid(), ten: 'Bàn chế ' + n.trim().toLowerCase(), cat: id, items: [] }); }, 'thêm nhóm chế tạo "' + n.trim() + '"');
  });

  var rcSearch = $('#rcSearch');
  rcSearch.addEventListener('input', renderRecipes);
  var fold = function(s){ return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); };

  function renderRecipes(){
    var bench = findBench(curBench), box = $('#recipes');
    $('#addRecipe').disabled = !bench;
    if (!bench){ $('#benchName').textContent = 'Công thức'; $('#benchSub').textContent = ''; box.innerHTML = '<p class="sp-empty">Bấm + ở một nhóm để thêm bàn chế tạo</p>'; return; }
    $('#benchName').textContent = bench.ten;
    var bc = findCat(bench.cat);
    $('#benchSub').textContent = (bc ? bc.ten + ' · ' : '') + bench.items.length + ' công thức';
    var q = fold(rcSearch.value.trim());
    var list = bench.items.filter(function(it){
      if (!q) return true;
      return fold(it.label + ' ' + it.name + ' ' + it.ingredients.map(function(g){ var m = matByCode(g.name); return g.name + ' ' + (m ? m.label + ' ' + m.src : ''); }).join(' ')).indexOf(q) > -1;
    });
    if (!list.length){ box.innerHTML = '<p class="sp-empty">' + (q ? 'Không tìm thấy công thức' : 'Bàn này chưa có công thức') + '</p>'; return; }
    box.innerHTML = list.map(function(it){
      return '<div class="sp-rc" data-id="' + esc(it.id) + '"><h4>' + esc(it.label) + '</h4><code>' + esc(it.name) + '</code>'
        + '<div class="meta"><span>Nhận <b>×' + esc(it.count) + '</b></span><span>Thời gian <b>' + esc(it.time) + ' giây</b></span></div>'
        + (it.ingredients.length ? '<ul>' + it.ingredients.map(function(g){
          var sr = srcOf(g.name);
          return '<li><span>' + (sr.label ? esc(sr.label) + '<code>' + esc(g.name) + '</code>' : esc(g.name))
            + '<small' + (sr.miss ? ' class="miss"' : '') + '>' + esc(sr.text) + '</small></span><b>×' + esc(g.qty) + '</b></li>';
        }).join('') + '</ul>' : '<p class="sp-empty">Không cần nguyên liệu</p>')
        + (it.note ? '<p class="note">' + esc(it.note) + '</p>' : '')
        + (it.by ? '<div class="by">' + esc(it.by) + ' sửa lần cuối · ' + fmtDate(it.at) + '</div>' : '')
        + '<div class="acts"><button class="sp-ic" data-act="dup" title="Nhân bản" aria-label="Nhân bản">⧉</button>'
        + '<button class="sp-ic" data-act="edit" title="Sửa" aria-label="Sửa">✎</button>'
        + '<button class="sp-ic del" data-act="del" title="Xoá" aria-label="Xoá">×</button></div></div>';
    }).join('');
  }

  var rcModal = $('#rcModal'), rcForm = $('#rcForm'), ingBox = $('#rcIngs'), editId = null;
  function ingRow(name, qty){
    var d = doc.createElement('div'); d.className = 'sp-ing';
    d.innerHTML = '<input class="sp-in" list="matList" placeholder="Nguyên liệu (tên hoặc mã, gõ gì cũng được)" value="' + esc(name || '') + '">'
      + '<input class="sp-in" type="number" min="0" step="any" placeholder="Số lượng" value="' + esc(qty == null ? 1 : qty) + '">'
      + '<button class="sp-ic del" type="button" aria-label="Bỏ nguyên liệu">×</button><div class="sp-ing-hint"></div>';
    var code = $('input', d), hint = $('.sp-ing-hint', d);
    var upd = function(){
      var v = code.value.trim();
      if (!v){ hint.textContent = ''; hint.className = 'sp-ing-hint'; return; }
      var sr = srcOf(v);
      hint.textContent = (sr.label ? sr.label + ' — ' : '') + sr.text;
      hint.className = 'sp-ing-hint' + (sr.miss ? ' miss' : '');
    };
    code.addEventListener('input', upd); upd();
    $('button', d).addEventListener('click', function(){ d.remove(); });
    ingBox.appendChild(d);
  }
  $('#rcAddIng').addEventListener('click', function(){ ingRow(); $('.sp-ing:last-child input', ingBox).focus(); });
  function openRecipe(it){
    editId = it ? it.id : null;
    $('#rcTitle').textContent = it ? 'Sửa công thức' : 'Công thức mới';
    rcForm.label.value = it ? it.label : ''; rcForm.item.value = it ? it.name : '';
    rcForm.count.value = it ? it.count : 1; rcForm.time.value = it ? it.time : 5; rcForm.note.value = it ? (it.note || '') : '';
    ingBox.innerHTML = '';
    (it && it.ingredients.length ? it.ingredients : [{ name: '', qty: 1 }]).forEach(function(g){ ingRow(g.name, g.qty); });
    openModal(rcModal);
  }
  $('#addRecipe').addEventListener('click', function(){ if (findBench(curBench)) openRecipe(null); });
  rcForm.addEventListener('submit', function(e){
    e.preventDefault();
    var ings = $$('.sp-ing', ingBox).map(function(r){ var i = $$('input', r); return { name: i[0].value.trim(), qty: +i[1].value }; })
      .filter(function(g){ return g.name; });
    var bad = ings.filter(function(g){ return !(g.qty > 0); })[0];
    if (bad){ say('Số lượng của "' + bad.name + '" phải lớn hơn 0'); return; }
    var data = { label: rcForm.label.value.trim(), name: rcForm.item.value.trim() || rcForm.label.value.trim(), count: Math.max(1, Math.round(+rcForm.count.value || 1)),
      time: Math.max(0, +rcForm.time.value || 0), note: rcForm.note.value.trim(), ingredients: ings, by: ME, at: Date.now() };
    var bid = curBench, id = editId, bn = findBench(bid);
    mutate('crafting', function(c){
      c.benches.forEach(function(b){
        if (b.id !== bid) return;
        if (id){ b.items.forEach(function(it, i){ if (it.id === id){ data.id = id; b.items[i] = data; } }); }
        else { data.id = uid(); b.items.push(data); }
      });
    }, (id ? 'sửa' : 'thêm') + ' công thức "' + data.label + '" ở ' + (bn ? bn.ten : 'bàn chế tạo'));
    closeModal(rcModal);
    say(id ? 'Đã lưu công thức' : 'Đã thêm công thức');
  });
  $('#recipes').addEventListener('click', function(e){
    var b = e.target.closest('[data-act]'); if (!b) return;
    var id = b.closest('.sp-rc').getAttribute('data-id'), bench = findBench(curBench), act = b.getAttribute('data-act');
    var it = bench.items.filter(function(x){ return x.id === id; })[0]; if (!it) return;
    if (act === 'edit') return openRecipe(it);
    if (act === 'del' && !confirm('Xoá công thức "' + it.label + '"?')) return;
    var bid = curBench;
    mutate('crafting', function(c){
      c.benches.forEach(function(bb){
        if (bb.id !== bid) return;
        for (var i = 0; i < bb.items.length; i++) if (bb.items[i].id === id){
          if (act === 'del') bb.items.splice(i, 1);
          else { var cp = clone(bb.items[i]); cp.id = uid(); cp.label += ' (bản sao)'; cp.by = ME; cp.at = Date.now(); bb.items.splice(i + 1, 0, cp); }
          break;
        }
      });
    }, (act === 'del' ? 'xoá' : 'nhân bản') + ' công thức "' + it.label + '" ở ' + bench.ten);
  });

  /* ---------- xuất / nhập ---------- */
  function download(name, text, type){
    var a = doc.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: type }));
    a.href = url; a.download = name; doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
  }
  var stamp = function(){ var d = new Date(), p = function(n){ return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); };
  var luaStr = function(s){ return "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, ' ') + "'"; };

  $('#expLua').addEventListener('click', function(){
    var out = ['-- Onyx Community — công thức chế tạo (định dạng ox_inventory data/crafting.lua)', '-- Xuất lúc ' + new Date().toLocaleString('vi-VN'), 'return {'];
    cats().forEach(function(c){ benches().filter(function(b){ return b.cat === c.id; }).forEach(function(b){
      out.push('    -- [' + c.ten + '] ' + b.ten.replace(/\n/g, ' '));
      out.push('    {');
      out.push('        name = ' + luaStr(b.ten) + ',');
      out.push('        items = {');
      b.items.forEach(function(it){
        var ing = it.ingredients.map(function(g){ var mm = matByCode(g.name), k = mm && mm.code ? mm.code : g.name; return (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : '[' + luaStr(k) + ']') + ' = ' + g.qty; }).join(', ');
        out.push('            { name = ' + luaStr(it.name) + ', ingredients = { ' + ing + ' }, duration = ' + Math.round(it.time * 1000) + ', count = ' + it.count + ' }, -- ' + it.label.replace(/\n/g, ' '));
      });
      out.push('        },');
      out.push('        -- points = { vec3(x, y, z) },');
      out.push('        -- zones = { { coords = vec3(x, y, z), size = vec3(2, 2, 2), distance = 1.5, rotation = 0.0 } },');
      out.push('    },');
    }); });
    out.push('}');
    download('onyx-crafting-' + stamp() + '.lua', out.join('\n') + '\n', 'text/plain');
  });
  $('#expJson').addEventListener('click', function(){
    download('onyx-staff-' + stamp() + '.json', JSON.stringify({ onyxStaff: 1, data: DB }, null, 2), 'application/json');
  });
  $('#impJson').addEventListener('click', function(){ $('#impFile').click(); });
  $('#impFile').addEventListener('change', function(){
    var f = this.files[0]; this.value = ''; if (!f) return;
    var rd = new FileReader();
    rd.onload = function(){
      var j; try { j = JSON.parse(rd.result); } catch(e){ say('File không hợp lệ'); return; }
      if (!j || j.onyxStaff !== 1 || !j.data){ say('Không phải file sao lưu Staff Panel'); return; }
      if (!confirm('Khôi phục sẽ thay toàn bộ dữ liệu hiện tại bằng file sao lưu. Tiếp tục?')) return;
      var chain = Promise.resolve();
      KEYS.forEach(function(k){ if (k !== 'log' && j.data[k] != null) chain = chain.then(function(){ return save(k, function(){ DB[k] = j.data[k]; }); }); });
      chain.then(function(){ return mutate('log', function(){}, 'khôi phục dữ liệu từ file sao lưu'); }).then(function(){ say('Đã khôi phục dữ liệu'); });
    };
    rd.readAsText(f);
  });

  /* ---------- Công thức / Nguyên liệu ---------- */
  var segBtns = $$('.sp-seg button');
  function showView(v){
    segBtns.forEach(function(b){ b.setAttribute('aria-selected', b.getAttribute('data-view') === v); });
    $('#viewRc').hidden = v !== 'rc'; $('#viewMat').hidden = v !== 'mat'; $('#viewMap').hidden = v !== 'map';
    try { sessionStorage.setItem('onyx-staff-view', v); } catch(e){}
    if (v === 'map' && DB.crafting) renderMap();
  }
  segBtns.forEach(function(b){ b.addEventListener('click', function(){ showView(b.getAttribute('data-view')); }); });

  /* ================= NGUYÊN LIỆU ================= */
  var matCat = 'all', matSearch = $('#matSearch');
  matSearch.addEventListener('input', renderMats);
  $('#matCats').addEventListener('click', function(e){
    var b = e.target.closest('[data-cat]'); if (!b) return;
    var v = b.getAttribute('data-cat');
    if (v === '__add'){
      var n = prompt('Tên nguồn mới (ví dụ: Cửa hàng, Sự kiện, Gacha)', ''); if (!n || !n.trim()) return;
      return mutate('crafting', function(d){ srcs(); d.srcs.push({ id: uid(), ten: n.trim() }); }, 'thêm nguồn nguyên liệu "' + n.trim() + '"');
    }
    matCat = v; renderMats();
  });
  function renderMats(){
    var list = mats();
    if (matCat !== 'all' && !findSrc(matCat)) matCat = 'all';
    $('#matCats').innerHTML = [{ id: 'all', ten: 'Tất cả', n: list.length }].concat(srcs().map(function(c){ return { id: c.id, ten: c.ten, n: list.filter(function(m){ return m.cat === c.id; }).length }; }))
      .map(function(c){ return '<button type="button" data-cat="' + esc(c.id) + '" aria-pressed="' + (matCat === c.id) + '">' + esc(c.ten) + ' · ' + c.n + '</button>'; }).join('')
      + '<button type="button" data-cat="__add" title="Thêm nguồn mới (ví dụ: Cửa hàng, Sự kiện)">+ Nguồn</button>';

    /* mã được dùng trong công thức nhưng chưa ai khai báo nguồn */
    var miss = [];
    benches().forEach(function(b){ b.items.forEach(function(it){ it.ingredients.forEach(function(g){
      if (miss.indexOf(g.name) < 0 && srcOf(g.name).miss) miss.push(g.name);
    }); }); });
    var mb = $('#matMissing');
    mb.hidden = !miss.length;
    if (miss.length) mb.innerHTML = '<p><b>' + miss.length + ' món</b> trong công thức chưa ghi nơi lấy. Không bắt buộc — muốn ghi thì bấm vào.</p><div>'
      + miss.map(function(c){ return '<button type="button" data-code="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div>';

    var q = fold(matSearch.value.trim());
    var shown = list.filter(function(m){
      return (matCat === 'all' || m.cat === matCat) && (!q || fold(m.label + ' ' + m.code + ' ' + m.src + ' ' + (m.job || '') + ' ' + (m.note || '')).indexOf(q) > -1);
    }).sort(function(a, b){ return a.label.localeCompare(b.label, 'vi'); });
    $('#mats').innerHTML = shown.length ? shown.map(function(m){
      var c = findSrc(m.cat), use = usedIn(m.code);
      return '<div class="sp-mat' + (m.cat === 'ban' ? ' ban' : '') + '" data-id="' + esc(m.id) + '">'
        + '<div class="cat">' + esc(c ? c.ten : '') + (m.job ? ' · ' + esc(m.job) : '') + '</div><h4>' + esc(m.label) + ' <code>' + esc(m.code) + '</code></h4>'
        + '<div class="src"><span>Lấy từ:</span> ' + esc(m.src) + '</div>'
        + (m.note ? '<div class="note">' + esc(m.note) + '</div>' : '')
        + '<div class="use">' + (use.length ? 'Dùng trong <b>' + use.length + ' công thức</b>: ' + esc(use.slice(0, 4).map(function(u){ return u.item.label; }).join(', ')) + (use.length > 4 ? '…' : '') : 'Chưa dùng trong công thức nào')
        + (m.by && m.at ? '<br>' + esc(m.by) + ' sửa lần cuối · ' + fmtDate(m.at) : '') + '</div>'
        + '<div class="acts"><button class="sp-ic" data-act="edit" title="Sửa" aria-label="Sửa">✎</button>'
        + '<button class="sp-ic del" data-act="del" title="Xoá" aria-label="Xoá">×</button></div></div>';
    }).join('') : '<p class="sp-empty">' + (list.length ? 'Không tìm thấy nguyên liệu' : 'Chưa có nguyên liệu nào — bấm + Nguyên liệu để khai báo món đầu tiên') + '</p>';

    /* gợi ý khi gõ mã nguyên liệu trong công thức */
    var opts = list.map(function(m){ return '<option value="' + esc(m.code) + '">' + esc(m.label) + '</option>'; });
    benches().forEach(function(b){ b.items.forEach(function(it){ if (!matByCode(it.name)) opts.push('<option value="' + esc(it.name) + '">' + esc(it.label) + ' (chế tạo)</option>'); }); });
    $('#matList').innerHTML = opts.join('');
    $('#cntMat').textContent = list.length;
    $('#cntRc').textContent = benches().reduce(function(n, b){ return n + b.items.length; }, 0);
  }

  var matModal = $('#matModal'), matForm = $('#matForm'), matId = null;
  function openMat(m, presetCode){
    matId = m ? m.id : null;
    $('#matTitle').textContent = m ? 'Sửa nguyên liệu' : 'Nguyên liệu mới';
    $('#mtCat').innerHTML = srcs().map(function(c){ return '<option value="' + esc(c.id) + '">' + esc(c.ten) + '</option>'; }).join('');
    matForm.label.value = m ? m.label : ''; matForm.code.value = m ? m.code : (presetCode || '');
    matForm.cat.value = m ? m.cat : (matCat !== 'all' ? matCat : srcs()[0].id);
    matForm.src.value = m ? m.src : ''; matForm.note.value = m ? (m.note || '') : ''; matForm.job.value = m ? (m.job || '') : '';
    var jobs = []; mats().forEach(function(x){ if (x.job && jobs.indexOf(x.job) < 0) jobs.push(x.job); });
    $('#jobList').innerHTML = jobs.map(function(j){ return '<option value="' + esc(j) + '">'; }).join('');
    openModal(matModal);
    if (presetCode) setTimeout(function(){ matForm.label.focus(); }, 40);
  }
  $('#addMat').addEventListener('click', function(){ openMat(null); });
  $('#matMissing').addEventListener('click', function(e){ var b = e.target.closest('[data-code]'); if (b) openMat(null, b.getAttribute('data-code')); });
  matForm.addEventListener('submit', function(e){
    e.preventDefault();
    var d = { label: matForm.label.value.trim(), code: matForm.code.value.trim() || matForm.label.value.trim(), cat: matForm.cat.value, job: matForm.job.value.trim(), src: matForm.src.value.trim(), note: matForm.note.value.trim(), by: ME, at: Date.now() };
    var dup = matByCode(d.code);
    if (dup && dup.id !== matId){ say('Mã "' + d.code + '" đã có: ' + dup.label); return; }
    var id = matId, c = findSrc(d.cat);
    mutate('crafting', function(x){
      mats();
      if (id){ x.mats.forEach(function(m, i){ if (m.id === id){ d.id = id; x.mats[i] = d; } }); }
      else { d.id = uid(); x.mats.push(d); }
    }, (id ? 'sửa' : 'thêm') + ' nguyên liệu "' + d.label + '" (' + (c ? c.ten + ', ' : '') + d.src + ')');
    closeModal(matModal);
  });
  $('#mats').addEventListener('click', function(e){
    var b = e.target.closest('[data-act]'); if (!b) return;
    var id = b.closest('.sp-mat').getAttribute('data-id'), m = mats().filter(function(x){ return x.id === id; })[0]; if (!m) return;
    if (b.getAttribute('data-act') === 'edit') return openMat(m);
    var use = usedIn(m.code);
    if (!confirm('Xoá nguyên liệu "' + m.label + '"?' + (use.length ? '\nĐang dùng trong ' + use.length + ' công thức — công thức vẫn giữ, chỉ mất thông tin nguồn.' : ''))) return;
    mutate('crafting', function(x){ x.mats = (x.mats || []).filter(function(y){ return y.id !== id; }); }, 'xoá nguyên liệu "' + m.label + '"');
  });

  /* ================= SƠ ĐỒ (MINDMAP) — dùng chung ================= */
  /* opts: { box, bar, search, key, build(), click(node, action), visible() } */
  var MM_NW = 210, MM_HG = 26, MM_VG = 46, MM_H = 50, MM_LH = 42, MM_LG = 6, MM_IN = 20;
  var ADD_TITLE = { addc: 'Thêm nhóm', addb: 'Thêm bàn chế tạo', addr: 'Thêm công thức', addg: 'Thêm nhóm nhiệm vụ', addm: 'Thêm nhiệm vụ' };
  function MindMap(o){
    var box = $(o.box), stage = $('.mm-stage', box), svg = $('.mm-links', box), nodes = $('.mm-nodes', box), search = $(o.search);
    var view = { x: 30, y: 30, k: 1 }, fitted = false, closed = {}, map = {}, size = [1, 1];
    var savedClosed = null; try { savedClosed = sessionStorage.getItem('onyx-mm-' + o.key); } catch(e){}
    try { closed = JSON.parse(savedClosed || '{}') || {}; } catch(e){}
    var needStart = !!o.startClosed && !savedClosed;
    var save = function(){ try { sessionStorage.setItem('onyx-mm-' + o.key, JSON.stringify(closed)); } catch(e){} };
    function apply(){ stage.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.k + ')'; }
    function fit(){
      var r = box.getBoundingClientRect(); if (!r.width) return;
      view.k = Math.max(.5, Math.min(1, (r.width - 40) / (size[0] + 10)));
      view.x = Math.max(20, (r.width - size[0] * view.k) / 2); view.y = 24; apply();
    }
    function zoom(f, cx, cy){
      var r = box.getBoundingClientRect(); if (cx == null){ cx = r.width / 2; cy = r.height / 2; }
      var k = Math.max(.25, Math.min(2, view.k * f));
      view.x = cx - (cx - view.x) * k / view.k; view.y = cy - (cy - view.y) * k / view.k; view.k = k; apply();
    }
    function render(){
      if (!o.visible()) return;
      if (needStart){ needStart = false; o.collapse(closed); save(); }
      /* dạng dọc: gốc ở trên, nhánh toả xuống */
      /* dạng dọc: nhánh toả xuống; nhánh nào chỉ còn món cuối thì xếp món thành cột gọn dưới ô cha */
      var tree = o.build(), placed = [], links = [], col = 0;
      var isLeaf = function(k){ return !k.kids.length || closed[k.key]; };
      (function lay(n, y){
        var open = !closed[n.key], kids = open ? n.kids : [];
        n.y = y; n.w = MM_NW; n.h = MM_H; n.open = open;
        if (kids.length && n.type !== 'root' && kids.every(isLeaf)){
          n.x = col * (MM_NW + MM_HG); col++;
          kids.forEach(function(k, i){
            k.x = n.x + MM_IN; k.w = MM_NW - MM_IN; k.h = MM_LH; k.lf = 1; k.open = !closed[k.key];
            k.y = n.y + MM_H + 14 + i * (MM_LH + MM_LG);
            placed.push(k); links.push([n, k, 1]);
          });
        } else if (kids.length){
          kids.forEach(function(k){ lay(k, y + MM_H + MM_VG); });
          n.x = (kids[0].x + kids[kids.length - 1].x) / 2;
          kids.forEach(function(k){ links.push([n, k]); });
        } else { n.x = col * (MM_NW + MM_HG); col++; }
        placed.push(n);
      })(tree, 0);
      var q = fold(search.value.trim()), mx = 0, my = 0;
      box.classList.toggle('searching', !!q);
      nodes.innerHTML = placed.map(function(n){
        mx = Math.max(mx, n.x + n.w); my = Math.max(my, n.y + n.h);
        var hit = q && fold(n.find || n.title).indexOf(q) > -1;
        return '<div class="mm-n mm-' + n.type + (n.cls || '') + (n.lf ? ' lf' : '') + (hit ? ' hit' : '') + '" data-k="' + esc(n.key) + '" style="left:' + n.x + 'px;top:' + n.y + 'px;width:' + n.w + 'px;height:' + n.h + 'px">'
          + '<div class="t"><b>' + esc(n.title) + '</b>' + (n.sub ? '<small>' + esc(n.sub) + '</small>' : '') + '</div>'
          + (n.q ? '<span class="q">' + esc(n.q) + '</span>' : '')
          + (n.edit ? '<button type="button" class="add" data-a="edit" title="Đổi tên / xoá">✎</button>' : '')
          + (n.add ? '<button type="button" class="add" data-a="' + n.add + '" title="' + ADD_TITLE[n.add] + '">+</button>' : '')
          + (n.kids.length && n.type !== 'root' ? '<button type="button" class="tg" data-a="tg" title="' + (n.open ? 'Thu gọn' : 'Mở') + '">' + (n.open ? '−' : n.kids.length) + '</button>' : '')
          + '</div>';
      }).join('');
      svg.setAttribute('width', mx + 40); svg.setAttribute('height', my + 40);
      svg.innerHTML = links.map(function(l){
        var a = l[0], b = l[1], cls = a.type === 'root' ? ' class="hot"' : '';
        if (l[2]){ var rx = a.x + MM_IN / 2, cy = b.y + b.h / 2; return '<path' + cls + ' d="M' + rx + ' ' + (a.y + a.h) + ' V' + cy + ' H' + b.x + '"/>'; }
        var x1 = a.x + a.w / 2, y1 = a.y + a.h + (a.type !== 'root' ? 11 : 0), x2 = b.x + b.w / 2, y2 = b.y, m = y1 + Math.max(10, (y2 - y1) / 2);
        return '<path' + cls + ' d="M' + x1 + ' ' + y1 + ' V' + m + ' H' + x2 + ' V' + y2 + '"/>';
      }).join('');
      map = {}; placed.forEach(function(n){ map[n.key] = n; }); size = [mx, my];
      if (!fitted){ fitted = true; fit(); } else apply();
    }
    search.addEventListener('input', render);
    $(o.bar).addEventListener('click', function(e){
      var b = e.target.closest('[data-mm]'); if (!b) return;
      var a = b.getAttribute('data-mm');
      if (a === 'fit') fit(); else if (a === 'in') zoom(1.2); else if (a === 'out') zoom(1 / 1.2);
      else if (a === 'open'){ closed = {}; save(); render(); fit(); }
      else if (a === 'close'){ closed = {}; o.collapse(closed); save(); render(); fit(); }
    });
    /* cuộn = kéo sơ đồ; giữ Ctrl (hoặc Cmd) + cuộn = phóng to / thu nhỏ */
    box.addEventListener('wheel', function(e){
      e.preventDefault(); var r = box.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) return zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top);
      view.x -= e.shiftKey ? e.deltaY : e.deltaX; view.y -= e.shiftKey ? 0 : e.deltaY;
      view.y = Math.min(40, Math.max(view.y, r.height - 60 - size[1] * view.k));
      apply();
    }, { passive: false });
    var drag = null;
    box.addEventListener('pointerdown', function(e){
      if (e.target.closest('.mm-n')) return;
      drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; box.classList.add('drag'); box.setPointerCapture(e.pointerId);
    });
    box.addEventListener('pointermove', function(e){ if (!drag) return; view.x = drag.vx + e.clientX - drag.x; view.y = drag.vy + e.clientY - drag.y; apply(); });
    var end = function(){ drag = null; box.classList.remove('drag'); };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    nodes.addEventListener('click', function(e){
      var el = e.target.closest('.mm-n'); if (!el) return;
      var n = map[el.getAttribute('data-k')]; if (!n) return;
      var a = e.target.closest('[data-a]'); a = a ? a.getAttribute('data-a') : (n.act || null);
      if (a === 'tg' || (!a && n.fold)){ if (closed[n.key]) delete closed[n.key]; else closed[n.key] = 1; save(); return render(); }
      o.click(n, a);
    });
    return { render: render, fit: fit };
  }

  /* ---------- sơ đồ chế tạo ---------- */
  function recipeOf(code){
    var hit = null;
    benches().some(function(b){ return b.items.some(function(it){ if (it.name === code){ hit = { bench: b, item: it }; return true; } }); });
    return hit;
  }
  function ingNodes(it, path, seen, depth){
    return it.ingredients.map(function(g, gi){
      var key = path + '>' + g.name + gi, sr = srcOf(g.name), sub = recipeOf(g.name), kids = [];
      var mid = !!sub && seen.indexOf(g.name) < 0 && depth < 6;
      if (mid) kids = ingNodes(sub.item, key, seen.concat(g.name), depth + 1);
      return { key: key, type: 'ing', code: g.name, title: sr.label || (sub ? sub.item.label : g.name), sub: sr.text, q: '×' + g.qty,
        cls: (sr.miss ? ' miss' : '') + (mid ? ' mid' : ''), kids: kids, find: g.name + ' ' + sr.label + ' ' + sr.text };
    });
  }
  var craftMap = MindMap({
    box: '#mm', bar: '#mmBar', search: '#mmSearch', key: 'craft3', startClosed: true,
    visible: function(){ return DB.crafting && !$('#viewMap').hidden && !$('#tab-craft').hidden; },
    collapse: function(c){ cats().forEach(function(x){ c['c:' + x.id] = 1; }); srcs().forEach(function(x){ c['s:' + x.id] = 1; }); mats().forEach(function(m){ c['j:' + m.cat + ':' + (m.job || 'Chưa ghi nghề')] = 1; }); },
    build: function(){
      var total = 0;
      var catN = cats().map(function(c){
        var bs = benches().filter(function(b){ return b.cat === c.id; }), n = 0;
        var bn = bs.map(function(b){
          total += b.items.length; n += b.items.length;
          var rn = b.items.map(function(it){
            var key = 'r:' + it.id;
            return { key: key, type: 'rc', bench: b.id, id: it.id, title: it.label + (it.count > 1 ? ' ×' + it.count : ''), sub: it.name + ' · ' + it.time + ' giây',
              kids: it.ingredients.length ? ingNodes(it, key, [it.name], 0) : [{ key: key + '>none', type: 'empty', title: 'Không cần nguyên liệu', kids: [] }],
              find: it.label + ' ' + it.name };
          });
          if (!rn.length) rn = [{ key: 'b:' + b.id + '>none', type: 'empty', title: 'Chưa có công thức — bấm để thêm', bench: b.id, act: 'addr', kids: [] }];
          return { key: 'b:' + b.id, type: 'bench', id: b.id, title: b.ten, sub: b.items.length + ' công thức', add: 'addr', edit: 1, kids: rn, find: b.ten };
        });
        if (!bn.length) bn = [{ key: 'c:' + c.id + '>none', type: 'empty', title: 'Chưa có bàn — bấm để thêm', cat: c.id, act: 'addb', kids: [] }];
        return { key: 'c:' + c.id, type: 'cat', id: c.id, title: c.ten, sub: n + ' công thức', add: 'addb', edit: 1, fold: 1, kids: bn, find: c.ten };
      });
      return { key: 'root', type: 'root', title: 'Chế tạo', sub: total + ' công thức · ' + mats().length + ' nguyên liệu', kids: [
        { key: 'g:congthuc', type: 'group', title: 'Công thức', sub: cats().length + ' nhóm · ' + total + ' công thức', add: 'addc', fold: 1, kids: catN, find: 'cong thuc' },
        srcBranch()
      ] };
    },
    click: function(n, a){
      if (a === 'addc') return $('#addBench').click();
      if (a === 'addb') return addBench(n.type === 'cat' ? n.id : n.cat);
      if (a === 'addr'){ curBench = n.type === 'bench' ? n.id : n.bench; renderBenches(); return openRecipe(null); }
      if (a === 'edit'){
        if (n.type === 'cat'){
          var c = findCat(n.id), nn = prompt('Đổi tên nhóm "' + c.ten + '" (xoá trống để xoá nhóm)', c.ten); if (nn === null) return;
          if (!nn.trim()) return $('.sp-cat[data-cat="' + n.id + '"] [data-act=delc]').click();
          return mutate('crafting', function(){ cats().forEach(function(x){ if (x.id === n.id) x.ten = nn.trim(); }); }, 'đổi tên nhóm "' + c.ten + '" thành "' + nn.trim() + '"');
        }
        var b = findBench(n.id), bn2 = prompt('Đổi tên bàn "' + b.ten + '" (xoá trống để xoá bàn)', b.ten); if (bn2 === null) return;
        if (!bn2.trim()){
          if (!confirm('Xoá "' + b.ten + '" cùng ' + b.items.length + ' công thức bên trong?')) return;
          return mutate('crafting', function(d){ d.benches = d.benches.filter(function(x){ return x.id !== n.id; }); }, 'xoá bàn chế tạo "' + b.ten + '"');
        }
        return mutate('crafting', function(){ benches().forEach(function(x){ if (x.id === n.id) x.ten = bn2.trim(); }); }, 'đổi tên bàn "' + b.ten + '" thành "' + bn2.trim() + '"');
      }
      if (n.type === 'rc'){
        curBench = n.bench; var bb = findBench(n.bench), it = bb && bb.items.filter(function(x){ return x.id === n.id; })[0];
        if (it){ renderBenches(); openRecipe(it); } return;
      }
      if (n.matId){ var mm = mats().filter(function(x){ return x.id === n.matId; })[0]; if (mm) return openMat(mm); }
      if (n.type === 'ing'){ var m = matByCode(n.code); if (m) return openMat(m); var sub = recipeOf(n.code); if (sub){ curBench = sub.bench.id; renderBenches(); return openRecipe(sub.item); } return openMat(null, n.code); }
      if (n.type === 'bench'){ curBench = n.id; renderBenches(); return showView('rc'); }
    }
  });
  function renderMap(){ craftMap.render(); }

  /* ---------- nhánh Nguồn nguyên liệu: Nghề sạch / bẩn → nghề → món ---------- */
  function srcBranch(){
    var list = mats();
    return { key: 'g:nguon', type: 'group', title: 'Nguồn nguyên liệu', sub: list.length + ' món', fold: 1, find: 'nguon nguyen lieu', kids: srcs().map(function(x){
      var mine = list.filter(function(m){ return m.cat === x.id; }), jobs = [];
      mine.forEach(function(m){ var j = m.job || 'Chưa ghi nghề'; if (jobs.indexOf(j) < 0) jobs.push(j); });
      return { key: 's:' + x.id, type: 'cat', title: x.ten, sub: jobs.length + ' nghề · ' + mine.length + ' món', fold: 1, find: x.ten,
        kids: jobs.length ? jobs.map(function(j){
          var ms = mine.filter(function(m){ return (m.job || 'Chưa ghi nghề') === j; });
          return { key: 'j:' + x.id + ':' + j, type: 'bench', title: j, sub: ms.length + ' món', fold: 1, find: j, kids: ms.map(function(m){
            var tmp = /Mã tạm/.test(m.note || '');
            return { key: 'm:' + m.id, type: 'ing', matId: m.id, code: m.code, cls: tmp ? ' miss' : '', title: m.label, sub: m.src, kids: [], find: m.label + ' ' + m.code + ' ' + m.src + ' ' + (m.note || '') };
          }) };
        }) : [{ key: 's:' + x.id + '>none', type: 'empty', title: 'Chưa có nguyên liệu', kids: [] }] };
    }) };
  }

  /* ================= NHIỆM VỤ ================= */
  var LAP = ['Một lần', 'Hằng ngày', 'Hằng tuần', 'Không giới hạn'];
  var TT = { idea: 'Ý tưởng', doing: 'Đang làm', done: 'Đã có trong game' };
  function ms(){
    var m = DB.missions || (DB.missions = clone(DEFAULTS.missions));
    if (!m.groups || !m.groups.length) m.groups = clone(DEFAULTS.missions.groups);
    m.items = m.items || [];
    return m;
  }
  function findGroup(id){ return ms().groups.filter(function(g){ return g.id === id; })[0]; }
  function groupPath(id){ var g = findGroup(id), out = []; while (g){ out.unshift(g.ten); g = findGroup(g.parent); } return out.join(' › '); }
  function itemName(code){ var m = matByCode(code); if (m) return m.label; var r = recipeOf(code); return r ? r.item.label : code; }

  var missionMap = MindMap({
    box: '#mmM', bar: '#mmBarM', search: '#mmSearchM', key: 'mission',
    visible: function(){ return DB.missions && !$('#tab-mission').hidden; },
    collapse: function(c){ ms().items.forEach(function(it){ c['m:' + it.id] = 1; }); },
    build: function(){
      var M = ms();
      function grp(g){
        var kids = M.groups.filter(function(x){ return x.parent === g.id; }).map(grp);
        var items = M.items.filter(function(it){ return it.group === g.id; }).map(function(it){
          var steps = (it.req || '').split('\n').map(function(t){ return t.trim(); }).filter(Boolean);
          var sk = steps.map(function(t, i){ return { key: 'm:' + it.id + '>s' + i, type: 'step', title: (steps.length > 1 ? (i + 1) + '. ' : '') + t, mid: it.id, kids: [], find: t }; });
          var rw = (it.rewards || []).map(function(r, i){ return { key: 'm:' + it.id + '>r' + i, type: 'reward', title: itemName(r.name), sub: 'Phần thưởng · ' + r.name, q: '×' + r.qty, mid: it.id, kids: [], find: r.name + ' ' + itemName(r.name) }; });
          if (it.money) rw.push({ key: 'm:' + it.id + '>money', type: 'reward', title: it.money, sub: 'Phần thưởng', mid: it.id, kids: [], find: it.money });
          var ch = sk.concat(rw);
          if (!ch.length) ch = [{ key: 'm:' + it.id + '>none', type: 'empty', title: 'Chưa ghi yêu cầu / phần thưởng', mid: it.id, kids: [] }];
          return { key: 'm:' + it.id, type: 'ms', id: it.id, cls: ' st-' + (it.st || 'idea'), title: it.ten, sub: (it.lap || LAP[0]) + ' · ' + TT[it.st || 'idea'], kids: ch, find: it.ten + ' ' + (it.note || '') };
        });
        var all = kids.concat(items), n = M.items.filter(function(it){ return it.group === g.id; }).length;
        if (!all.length) all = [{ key: 'g:' + g.id + '>none', type: 'empty', title: 'Chưa có nhiệm vụ — bấm để thêm', group: g.id, act: 'addm', kids: [] }];
        return { key: 'g:' + g.id, type: g.parent ? 'bench' : 'cat', id: g.id, title: g.ten, sub: kids.length ? kids.length + ' nhóm' + (n ? ' · ' + n + ' nhiệm vụ' : '') : n + ' nhiệm vụ', add: 'addm', edit: 1, fold: 1, kids: all, find: g.ten };
      }
      return { key: 'root', type: 'root', title: 'Nhiệm vụ', sub: M.items.length + ' nhiệm vụ', add: 'addg', kids: M.groups.filter(function(g){ return !g.parent; }).map(grp) };
    },
    click: function(n, a){
      if (a === 'addg'){
        var nm = prompt('Tên nhóm nhiệm vụ mới', ''); if (!nm || !nm.trim()) return;
        return mutate('missions', function(){ ms().groups.push({ id: uid(), ten: nm.trim(), parent: '' }); }, 'thêm nhóm nhiệm vụ "' + nm.trim() + '"');
      }
      if (a === 'addm') return openMission(null, n.type === 'empty' ? n.group : n.id);
      if (a === 'edit'){
        var g = findGroup(n.id), nn = prompt('Đổi tên "' + g.ten + '" (xoá trống để xoá nhóm)', g.ten); if (nn === null) return;
        if (nn.trim()) return mutate('missions', function(){ ms().groups.forEach(function(x){ if (x.id === n.id) x.ten = nn.trim(); }); }, 'đổi tên nhóm nhiệm vụ "' + g.ten + '" thành "' + nn.trim() + '"');
        var ids = [n.id], grow = true;
        while (grow){ grow = false; ms().groups.forEach(function(x){ if (ids.indexOf(x.parent) > -1 && ids.indexOf(x.id) < 0){ ids.push(x.id); grow = true; } }); }
        var cnt = ms().items.filter(function(it){ return ids.indexOf(it.group) > -1; }).length;
        if (!confirm('Xoá nhóm "' + g.ten + '"' + (ids.length > 1 ? ', ' + (ids.length - 1) + ' nhóm con' : '') + ' và ' + cnt + ' nhiệm vụ bên trong?')) return;
        return mutate('missions', function(){ var M = ms(); M.groups = M.groups.filter(function(x){ return ids.indexOf(x.id) < 0; }); M.items = M.items.filter(function(it){ return ids.indexOf(it.group) < 0; }); }, 'xoá nhóm nhiệm vụ "' + g.ten + '"');
      }
      var id = n.type === 'ms' ? n.id : n.mid;
      if (id){ var it = ms().items.filter(function(x){ return x.id === id; })[0]; if (it) openMission(it); }
    }
  });

  var msModal = $('#msModal'), msForm = $('#msForm'), msRw = $('#msRw'), msId = null;
  function rwRow(name, qty){
    var d = doc.createElement('div'); d.className = 'sp-ing';
    d.innerHTML = '<input class="sp-in" list="matList" placeholder="Phần thưởng (tên hoặc mã)" value="' + esc(name || '') + '">'
      + '<input class="sp-in" type="number" min="1" step="1" placeholder="Số lượng" value="' + esc(qty == null ? 1 : qty) + '">'
      + '<button class="sp-ic del" type="button" aria-label="Bỏ phần thưởng">×</button>';
    $('button', d).addEventListener('click', function(){ d.remove(); });
    msRw.appendChild(d);
  }
  $('#msAddRw').addEventListener('click', function(){ rwRow(); $('.sp-ing:last-child input', msRw).focus(); });
  function openMission(it, groupId){
    msId = it ? it.id : null;
    $('#msTitle').textContent = it ? 'Sửa nhiệm vụ' : 'Nhiệm vụ mới';
    var M = ms(), opts = [];
    (function walk(parent, depth){ M.groups.filter(function(g){ return (g.parent || '') === parent; }).forEach(function(g){ opts.push('<option value="' + esc(g.id) + '">' + (depth ? '— '.repeat(depth) : '') + esc(g.ten) + '</option>'); walk(g.id, depth + 1); }); })('', 0);
    $('#msGroup').innerHTML = opts.join('');
    $('#msLap').innerHTML = LAP.map(function(x){ return '<option>' + x + '</option>'; }).join('');
    msForm.ten.value = it ? it.ten : ''; msForm.group.value = it ? it.group : (groupId || M.groups[0].id);
    msForm.req.value = it ? (it.req || '') : ''; msForm.lap.value = it ? (it.lap || LAP[0]) : LAP[1];
    msForm.st.value = it ? (it.st || 'idea') : 'idea'; msForm.money.value = it ? (it.money || '') : ''; msForm.note.value = it ? (it.note || '') : '';
    msRw.innerHTML = ''; (it && it.rewards && it.rewards.length ? it.rewards : []).forEach(function(r){ rwRow(r.name, r.qty); });
    $('#msDel').hidden = !it;
    openModal(msModal);
  }
  msForm.addEventListener('submit', function(e){
    e.preventDefault();
    var rw = $$('.sp-ing', msRw).map(function(r){ var i = $$('input', r); return { name: i[0].value.trim(), qty: Math.max(1, Math.round(+i[1].value || 1)) }; }).filter(function(r){ return r.name; });
    var d = { ten: msForm.ten.value.trim(), group: msForm.group.value, req: msForm.req.value.trim(), lap: msForm.lap.value, st: msForm.st.value,
      money: msForm.money.value.trim(), note: msForm.note.value.trim(), rewards: rw, by: ME, at: Date.now() };
    if (!d.ten) return;
    var id = msId;
    mutate('missions', function(){
      var M = ms();
      if (id){ M.items.forEach(function(x, i){ if (x.id === id){ d.id = id; M.items[i] = d; } }); }
      else { d.id = uid(); M.items.push(d); }
    }, (id ? 'sửa' : 'thêm') + ' nhiệm vụ "' + d.ten + '" (' + groupPath(d.group) + ')');
    closeModal(msModal);
  });
  $('#msDel').addEventListener('click', function(){
    var id = msId, it = ms().items.filter(function(x){ return x.id === id; })[0]; if (!it) return;
    if (!confirm('Xoá nhiệm vụ "' + it.ten + '"?')) return;
    mutate('missions', function(){ var M = ms(); M.items = M.items.filter(function(x){ return x.id !== id; }); }, 'xoá nhiệm vụ "' + it.ten + '"');
    closeModal(msModal);
  });

  /* ================= ĐỘI NGŨ ================= */
  var memModal = $('#memModal'), memForm = $('#memForm'), memId = null;
  function openMem(m){
    memId = m ? m.id : null;
    $('#memTitle').textContent = m ? 'Sửa thành viên' : 'Thêm thành viên';
    memForm.mname.value = m ? m.name : ''; memForm.role.value = m ? m.role : ''; memForm.dc.value = m ? m.dc : ''; memForm.note.value = m ? m.note : '';
    openModal(memModal);
  }
  $('#addMem').addEventListener('click', function(){ openMem(null); });
  memForm.addEventListener('submit', function(e){
    e.preventDefault();
    var d = { name: memForm.mname.value.trim(), role: memForm.role.value.trim(), dc: memForm.dc.value.trim(), note: memForm.note.value.trim() }, id = memId;
    if (!d.role) return;
    mutate('team', function(a){
      if (id){ a.forEach(function(m, i){ if (m.id === id){ d.id = id; a[i] = d; } }); }
      else { d.id = uid(); a.push(d); }
    }, (id ? 'sửa' : 'thêm') + ' thành viên ' + (d.name || d.role));
    closeModal(memModal);
  });
  function renderTeam(){
    $('#team').innerHTML = DB.team.length ? DB.team.map(function(m){
      return '<div class="sp-mem' + (m.name ? '' : ' vacant') + '" data-id="' + esc(m.id) + '"><div class="role">' + esc(m.role) + '</div>'
        + '<h4>' + (m.name ? esc(m.name) : 'Đang tuyển') + '</h4>'
        + (m.note ? '<p>' + esc(m.note) + '</p>' : '')
        + (m.dc ? '<div class="dc">Discord: ' + esc(m.dc) + '</div>' : '')
        + '<div class="acts"><button class="sp-ic" data-act="edit" title="Sửa" aria-label="Sửa">✎</button>'
        + '<button class="sp-ic del" data-act="del" title="Xoá" aria-label="Xoá">×</button></div></div>';
    }).join('') : '<p class="sp-empty">Chưa có thành viên</p>';
    var pool = NAMES.slice(); DB.team.forEach(function(m){ if (m.name && pool.indexOf(m.name) < 0) pool.push(m.name); });
    $('#whoList').innerHTML = pool.map(function(n){ return '<option value="' + esc(n) + '">'; }).join('');
  }
  $('#team').addEventListener('click', function(e){
    var b = e.target.closest('[data-act]'); if (!b) return;
    var id = b.closest('.sp-mem').getAttribute('data-id'), m = DB.team.filter(function(x){ return x.id === id; })[0]; if (!m) return;
    if (b.getAttribute('data-act') === 'edit') return openMem(m);
    if (!confirm('Xoá "' + (m.name || m.role) + '" khỏi đội ngũ?')) return;
    mutate('team', function(a){ for (var i = 0; i < a.length; i++) if (a[i].id === id){ a.splice(i, 1); break; } }, 'xoá thành viên ' + (m.name || m.role));
  });

  function renderLog(){
    var a = (DB.log || []).slice(0, 15);
    $('#log').innerHTML = a.length ? a.map(function(l){
      return '<li><b>' + esc(l.who || '—') + '</b><span>' + esc(l.text) + '</span><time>' + fmtDate(l.at) + '</time></li>';
    }).join('') : '<li class="sp-empty" style="border:0">Chưa có hoạt động</li>';
  }

  /* ================= VẼ LẠI ================= */
  function renderAll(){
    renderNotes(); renderTasks(); renderBenches(); renderMats(); renderMap(); missionMap.render(); renderTeam(); renderLog();
    $('#stMission').textContent = ms().items.length;
    $('#stDoing').textContent = DB.tasks.filter(function(t){ return t.s === 'doing'; }).length;
    $('#stTodo').textContent = DB.tasks.filter(function(t){ return t.s === 'todo'; }).length;
    $('#stRecipe').textContent = benches().reduce(function(n, b){ return n + b.items.length; }, 0);
  }
  /* ---------- nạp dữ liệu có sẵn (data-staff-seed.js) đúng 1 lần cho cả team, chỉ gộp thêm ---------- */
  function applySeed(){
    var S = window.ONYX_SEED; if (!S || !S.version) return Promise.resolve();
    if ((DB.meta.seeds || []).indexOf(S.version) > -1) return Promise.resolve();
    var claimed = false;
    busy = true;
    return save('meta', function(m){ m.seeds = m.seeds || []; if (m.seeds.indexOf(S.version) < 0){ m.seeds.push(S.version); claimed = true; } }).then(function(ok){
      if (!ok || !claimed) return;
      var now = Date.now();
      return save('crafting', function(c){
        mats(); var have = {}; c.mats.forEach(function(m){ have[m.code] = 1; });
        (S.mats || []).forEach(function(m){ if (!have[m.code]){ var x = clone(m); x.by = ME; x.at = now; c.mats.push(x); } });
      }).then(function(){ return save('tasks', function(a){ var ids = a.map(function(x){ return x.id; }); (S.tasks || []).forEach(function(t){ if (ids.indexOf(t.id) < 0){ var x = clone(t); x.at = now; x.by = ME; a.push(x); } }); }); })
        .then(function(){ return save('notes', function(a){ var ids = a.map(function(x){ return x.id; }); (S.notes || []).forEach(function(nt){ if (ids.indexOf(nt.id) < 0){ var x = clone(nt); x.at = now; x.by = ME; a.unshift(x); } }); }); })
        .then(function(){ return save('log', function(a){ a.unshift({ who: ME, text: 'nạp dữ liệu 5 nghề sạch + nghề bẩn (' + (S.mats || []).length + ' nguyên liệu, ' + (S.tasks || []).length + ' việc)', at: now }); a.length = Math.min(a.length, LOG_MAX); }); })
        .then(function(){ say('Đã nạp dữ liệu nghề lên dashboard'); });
    }).then(function(){ busy = false; renderAll(); });
  }
  loadAll().then(function(){ renderAll(); if (ME) applySeed(); else whoWait = true; });
})();
