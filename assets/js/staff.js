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
    events: { acts: [
      { id: 'ev-airdrop', type: 'airdrop', ten: 'Airdrop', lich: '', perDay: 0, players: 0, winners: 3, rewards: [{ name: 'Hòm Airdrop', qty: 1, value: 0 }], note: 'Một thế giới, tự chia đội 3 người, đội còn lại cuối cùng mới được loot. Revive trong trận, F9 để rời.' },
      { id: 'ev-cuopco', type: 'cuopco', ten: 'Cướp cờ', lich: '', perDay: 0, players: 0, winners: 0, rewards: [{ name: 'Hòm Cướp Cờ', qty: 1, value: 0 }], note: '2 đội giành cờ. Phần thưởng là Hòm Cướp Cờ (mở qua gacha).' },
      { id: 'ev-audition', type: 'audition', ten: 'Audition — nhảy nhịp điệu', lich: '', perDay: 0, players: 0, winners: 1, rewards: [{ name: 'Phần thưởng (nhập)', qty: 1, value: 0 }], note: 'Mở qua F9, sảnh tạo phòng.' }
    ], gachas: [], packs: [] },
    trade: window.ONYX_TRADE_DEFAULT || { cfg: { base: 15000, mul: 1.5, recover: 70 }, items: [], sinks: [] },
    team: (CFG.staff || []).map(function(n, i){ return { id: 't' + (i + 1), name: n, role: 'Staff', dc: '', note: '' }; }),
    log: []
  };
  var LOG_MAX = 300;

  /* ---------- người đang đăng nhập ---------- */
  /* tên đăng nhập lấy từ tab Đội ngũ (kho chung); chưa có thì dùng config.js */
  var NAMES = (CFG.staff || []).slice();
  function teamNames(){
    var t = (DB.team || []).map(function(m){ return (m.name || '').trim(); }).filter(Boolean), out = [];
    t.forEach(function(n){ if (out.indexOf(n) < 0) out.push(n); });
    return out.length ? out : (CFG.staff || []).slice();
  }
  var ME = ''; try { ME = sessionStorage.getItem('onyx-staff-who') || ''; } catch(e){}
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
      if (typeof logText === 'function') logText = logText();
      if (ok && logText) return save('log', function(a){ a.unshift({ who: ME, text: logText, at: Date.now() }); a.length = Math.min(a.length, LOG_MAX); });
    }).then(function(){ busy = false; renderAll(); });
  }

  /* tự cập nhật khi người khác sửa: trực tiếp qua Supabase Realtime, dự phòng tải lại mỗi 60 giây */
  var live = false, sb = null, chan = null, SESS = uid();
  if (remote){
    try {
      if (window.supabase && window.supabase.createClient){
        sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey);
        var pending = null;
        chan = sb.channel('onyx-staff-live', { config: { presence: { key: SESS }, broadcast: { self: false } } });
        chan.on('broadcast', { event: 'cur' }, function(m){ drawCursor(m.payload); })
          .on('presence', { event: 'sync' }, function(){ drawOnline(); })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'onyx_staff' }, function(p){
            var r = p.new; if (!r || KEYS.indexOf(r.key) < 0 || r.data == null) return;
            DB[r.key] = r.data;
            clearTimeout(pending); pending = setTimeout(function(){ if (!busy) renderAll(); }, 120);
          })
          .subscribe(function(st){
            live = st === 'SUBSCRIBED';
            if (live){ syncMsg('trực tiếp cả team'); trackMe(); }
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
  function drawWho(){
    whoList2.innerHTML = NAMES.map(function(n){ return '<button type="button" data-who="' + esc(n) + '"' + (n === ME ? ' class="on"' : '') + '>' + esc(n) + '</button>'; }).join('');
  }
  /* gọi sau mỗi lần dữ liệu đổi: cập nhật danh sách tên theo tab Đội ngũ */
  function syncNames(){
    var n = teamNames();
    if (n.join('|') !== NAMES.join('|')){ NAMES = n; drawWho(); }
    if (ME && NAMES.indexOf(ME) < 0 && DB.team){ whoModal.hidden = false; }
  }
  drawWho();
  function setMe(n){
    ME = n; meEl.textContent = n || '—';
    try { sessionStorage.setItem('onyx-staff-who', n); } catch(e){}
    $$('button', whoList2).forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-who') === n); });
    if (typeof trackMe === 'function') trackMe();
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
    if (name === 'trade' && DB.trade) renderTrade();
    if ((name === 'event' || name === 'donate') && DB.events) renderEvents();
    try { sessionStorage.setItem('onyx-staff-tab', name); } catch(e){}
    curTab = name; clearCursors(); trackMe();
  }
  var curTab = 'home';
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
  if (noteForm) noteForm.addEventListener('submit', function(e){
    e.preventDefault();
    var text = noteForm.text.value.trim();
    if (!text) return;
    mutate('notes', function(a){ a.unshift({ id: uid(), text: text, by: ME, at: Date.now(), pin: false }); }, 'đăng thông báo "' + short(text) + '"');
    noteForm.text.value = '';
  });
  function renderNotes(){
    var box = $('#notes'); if (!box) return; var a = DB.notes.slice().sort(function(x, y){ return (y.pin - x.pin) || (y.at - x.at); });
    if (!a.length){ box.innerHTML = '<p class="sp-empty">Chưa có thông báo nào</p>'; return; }
    box.innerHTML = a.map(function(n){
      return '<div class="sp-note' + (n.pin ? ' pin' : '') + '" data-id="' + esc(n.id) + '"><p>' + esc(n.text) + '</p>'
        + '<footer>' + (n.by ? '<b>' + esc(n.by) + '</b> · ' : '') + fmtDate(n.at) + (n.pin ? ' · Đã ghim' : '') + '</footer>'
        + '<div class="acts"><button class="sp-ic" data-act="pin" title="' + (n.pin ? 'Bỏ ghim' : 'Ghim') + '" aria-label="Ghim">' + (n.pin ? '◆' : '◇') + '</button>'
        + '<button class="sp-ic del" data-act="del" title="Xoá" aria-label="Xoá">×</button></div></div>';
    }).join('');
  }
  if ($('#notes')) $('#notes').addEventListener('click', function(e){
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
    var title = taskForm.title.value.trim(), who = taskForm.who.value.trim(), area = taskForm.area.value, pri = taskForm.pri.value;
    if (!title) return;
    mutate('tasks', function(a){ a.push({ id: uid(), title: title, who: who, area: area, pri: pri, s: 'todo', at: Date.now(), by: ME }); }, 'thêm việc "' + short(title) + '"' + (who ? ' cho ' + who : ''));
    taskForm.reset();
  });
  var tkWho = '';
  var PRI = { hi: ['Gấp', '#ff3d5a'], mid: ['Bình thường', '#8fa3b8'], lo: ['Thong thả', '#4fd1c5'] };
  var ago = function(ts){ var m = Math.round((Date.now() - (ts || 0)) / 60000); return m < 60 ? Math.max(1, m) + ' phút' : m < 1440 ? Math.round(m / 60) + ' giờ' : Math.round(m / 1440) + ' ngày'; };
  function renderTasks(){
    var all = DB.tasks, people = {};
    all.forEach(function(t){ if (t.s !== 'done' && t.who) people[t.who] = (people[t.who] || 0) + 1; });
    var open = all.filter(function(t){ return t.s !== 'done'; }).length;
    $('#tkFilter').innerHTML = '<button type="button" data-who=""' + (tkWho === '' ? ' class="on"' : '') + '>Tất cả <i>' + open + '</i></button>'
      + (ME ? '<button type="button" data-who="' + esc(ME) + '"' + (tkWho === ME ? ' class="on"' : '') + '>Của tôi <i>' + (people[ME] || 0) + '</i></button>' : '')
      + Object.keys(people).filter(function(p){ return p !== ME; }).sort().map(function(p){ return '<button type="button" data-who="' + esc(p) + '"' + (tkWho === p ? ' class="on"' : '') + ' style="--cc:' + ccOf(p) + '"><span class="av">' + esc(p.charAt(0).toUpperCase()) + '</span>' + esc(p) + ' <i>' + people[p] + '</i></button>'; }).join('');
    ORDER.forEach(function(s, si){
      var col = $('.sp-col[data-s="' + s + '"]');
      var list = all.filter(function(t){ return t.s === s && (!tkWho || t.who === tkWho); })
        .sort(function(x, y){ var o = { hi: 0, mid: 1, lo: 2 }; return s === 'done' ? (y.at || 0) - (x.at || 0) : ((o[x.pri || 'mid'] - o[y.pri || 'mid']) || (x.at || 0) - (y.at || 0)); });
      $('h3 i', col).textContent = list.length;
      $('.sp-tasks', col).innerHTML = list.length ? list.map(function(t){
        var p = PRI[t.pri || 'mid'], area = t.area || 'Khác';
        return '<div class="sp-task tk" data-id="' + esc(t.id) + '" style="--pc:' + p[1] + '">'
          + '<div class="tk-top"><span class="tag" style="--cc:' + ccOf(area) + '">' + esc(area) + '</span>' + (t.pri === 'hi' && s !== 'done' ? '<span class="tk-pri">Gấp</span>' : '') + '</div>'
          + '<b>' + esc(t.title) + '</b>'
          + '<div class="tk-foot">' + (t.who ? '<span class="av" style="--cc:' + ccOf(t.who) + '">' + esc(t.who.charAt(0).toUpperCase()) + '</span><span class="tk-who">' + esc(t.who) + '</span>' : '<span class="tk-who mute">Chưa ai nhận</span>')
          + '<time title="' + (t.by ? esc(t.by) + ' tạo · ' : '') + fmtDate(t.at) + '">' + ago(t.at) + '</time>'
          + '<span class="acts">'
          + (si > 0 ? '<button class="sp-ic" data-act="prev" title="Lùi lại" aria-label="Lùi lại">←</button>' : '')
          + (si < 2 ? '<button class="sp-ic" data-act="next" title="' + (si ? 'Xong' : 'Bắt đầu làm') + '" aria-label="Chuyển tiếp">→</button>' : '')
          + '<button class="sp-ic del" data-act="del" title="Xoá" aria-label="Xoá">×</button></span></div></div>';
      }).join('') : '<p class="tk-empty">' + (s === 'doing' ? 'Chưa ai đang làm gì' : s === 'done' ? 'Chưa xong việc nào' : 'Hết việc rồi') + '</p>';
    });
  }
  $('#tkFilter').addEventListener('click', function(e){ var b = e.target.closest('[data-who]'); if (!b) return; tkWho = b.getAttribute('data-who'); renderTasks(); });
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
        else { a[i].s = to; a[i].upBy = ME; a[i].at = Date.now(); }
        break;
      }
    }, act === 'del' ? 'xoá việc "' + short(t.title) + '"' : 'chuyển "' + short(t.title) + '" sang ' + LBL[to]);
  });

  if ($('#lawForm')) $('#lawForm').addEventListener('submit', function(e){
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
  /* màu nhận diện từng nhóm lớn (chế tạo, sự kiện, donate, độ hiếm) */
  var CC = { vukhi: '#ff6b4a', balo: '#e8b04a', linhtinh: '#8fa3b8', gacha: '#ff7ad9', do: '#f5d76e', pvp: '#5aa9ff',
    airdrop: '#e8b04a', cuopco: '#ff6b4a', audition: '#ff7ad9', chiemdong: '#ff3d5a', battlepass: '#f5d76e', diemdanh: '#4fd1c5', lootbox: '#b47cff',
    'Xe ô tô': '#5aa9ff', 'Xe máy': '#4fd1c5', 'Xe': '#5aa9ff', 'Món độc quyền': '#ff7ad9', 'Trang phục': '#ff7ad9', 'Trang phục gang': '#e8b04a', 'Nhà gang': '#f08a5d', 'Quy định': '#8fa3b8', 'Coin': '#f5d76e', 'Battle pass / VIP': '#f5d76e', 'Khác': '#8fa3b8', 'Chế tạo': '#ff6b4a', 'Thương mại': '#3fd49b', 'Sự kiện': '#f5d76e', 'Nhiệm vụ': '#5aa9ff', 'Donate': '#ff7ad9', 'Server / code': '#b47cff',
    donate: '#ff7ad9', nl: '#4fd1c5', xe: '#5aa9ff', skin: '#ff7ad9' };
  var PAL = ['#ff6b4a', '#e8b04a', '#4fd1c5', '#5aa9ff', '#ff7ad9', '#f5d76e', '#9be15d', '#f08a5d'];
  function ccOf(k){ if (CC[k]) return CC[k]; var h = 0; String(k || '').split('').forEach(function(c){ h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return PAL[h % PAL.length]; }
  /* độ hiếm theo tỉ lệ ra: thường / hiếm / cực hiếm / huyền thoại */
  function rarity(rate){ rate = +rate || 0; return rate >= 30 ? ['Thường', '#9aa3ad'] : rate >= 10 ? ['Hiếm', '#5aa9ff'] : rate >= 3 ? ['Cực hiếm', '#b47cff'] : ['Huyền thoại', '#f5b942']; }
  /* màu nghề sạch / nghề bẩn */
  function kindCls(name){
    var m = matByCode(baseName(name)); if (m && (m.cat === 'sach' || m.cat === 'ban')) return ' k-' + m.cat;
    var f = fold(name).trim(), k = '';
    ((DB.trade && DB.trade.items) || []).forEach(function(e){ if (!k && (e.kind === 'sach' || e.kind === 'ban') && e.outs.some(function(o){ return fold(o.name).trim() === f; })) k = ' k-' + e.kind; });
    return k;
  }
  /* tên chung (không phải 1 món cụ thể) — tự hiểu nguồn, không báo "chưa ghi nguồn" */
  var GENERIC = [
    [/^vũ khí \+?\d/i, 'Vũ khí đang có — cấp hiện tại trước khi cường hoá'],
    [/^đá đúng tier/i, 'Đá trắng / lam / tím / đỏ — chế ở bàn Tier C / B / A / S'],
    [/^vũ khí bất kỳ|^vũ khí b \/ a \/ s/i, 'Vũ khí người chơi đang có'],
    [/^(rương .+) tier c$/i, 'Chế ở Bàn chế gacha (ra tier C)'],
    [/cùng tier/i, 'Mảnh / bộ phận người chơi đang có']
  ];
  /* nhãn phụ của công thức: đảm bảo, bùa, công thức 2 */
  function rcTags(it){
    var t = [];
    if (+it.pity > 0) t.push('<span class="rc-tag pity">Đảm bảo 0/' + (+it.pity) + '</span>');
    if (it.luck) t.push('<span class="rc-tag">Dùng bùa +1%</span>');
    if (it.alt) t.push('<span class="rc-tag">Có công thức 2</span>');
    return t.length ? '<div class="rc-tags">' + t.join('') + '</div>' : '';
  }
  /* vai trò của 1 mã: thô (từ nghề), bán thành phẩm (chế ra rồi dùng tiếp), thành phẩm cuối (chế ra, không dùng tiếp) */
  var ROLE_TXT = { raw: 'Nguyên liệu thô', mid: 'Bán thành phẩm', final: 'Thành phẩm cuối' };
  function roleMap(){
    var made = {}, used = {};
    benches().forEach(function(b){ b.items.forEach(function(x){
      made[x.name] = 1;
      x.ingredients.forEach(function(g){ if (g.name !== x.name) used[g.name] = 1; });
      /* vũ khí chỉ cần có trong túi (không bị tiêu hao) vẫn tính là thành phẩm cuối; bản thiết kế, thẻ… là bán thành phẩm */
      (x.keep || []).forEach(function(k){ if (!/^WEAPON_/i.test(k)) used[k] = 1; });
    }); });
    return function(code){ return made[code] ? (used[code] ? 'mid' : 'final') : 'raw'; };
  }
  var roleOf = function(){ return 'raw'; };
  /* liên quan: món này chế ở đâu, dùng ở đâu — bấm để nhảy tới */
  function firstMaker(code, skipId){
    var hit = null; benches().forEach(function(b){ b.items.forEach(function(x){ if (!hit && x.name === code && x.id !== skipId) hit = [b, x]; }); }); return hit;
  }
  function goBtn(b, x, extra){
    return '<button type="button" class="rc-go r-' + roleOf(x.name) + '" data-go="' + esc(b.id) + '|' + esc(x.id) + '">' + esc(x.label) + (extra ? ' ' + esc(extra) : '') + '<small>' + esc(b.ten) + '</small></button>';
  }
  function relHtml(it){
    var use = [], need = [], alt = [];
    benches().forEach(function(b){ b.items.forEach(function(x){
      if (x.id === it.id) return;
      var g = x.ingredients.filter(function(y){ return y.name === it.name; })[0];
      if (g) use.push(goBtn(b, x, '×' + g.qty));
      if ((x.keep || []).indexOf(it.name) > -1) need.push(goBtn(b, x));
      if (x.name === it.name) alt.push(goBtn(b, x));
    }); });
    var cap = function(a){ return a.length > 10 ? a.slice(0, 10).join('') + '<span class="rc-more">+' + (a.length - 10) + ' chỗ khác</span>' : a.join(''); };
    var rows = [];
    if (use.length) rows.push('<div class="rc-rel-r"><span>Dùng làm nguyên liệu cho</span><div>' + cap(use) + '</div></div>');
    if (need.length) rows.push('<div class="rc-rel-r"><span>Phải có trong túi khi chế</span><div>' + cap(need) + '</div></div>');
    if (alt.length) rows.push('<div class="rc-rel-r"><span>Cách chế khác</span><div>' + cap(alt) + '</div></div>');
    if (!rows.length) rows.push('<div class="rc-rel-r"><span>Liên quan</span><div><i class="rc-none">Thành phẩm cuối — chưa công thức nào dùng tới</i></div></div>');
    return '<div class="rc-rel">' + rows.join('') + '</div>';
  }
  function srcLink(code, skipId){
    var mk = firstMaker(code, skipId);
    return mk ? ' data-go="' + esc(mk[0].id) + '|' + esc(mk[1].id) + '"' : '';
  }
  /* vật phẩm cần có trong túi, chế xong không mất */
  function keepHtml(it){
    if (!it.keep || !it.keep.length) return '';
    return '<ul class="rc-keep"><li class="h">Cần có · không mất</li>' + it.keep.map(function(k){
      var sr = srcOf(k);
      return '<li class="r-' + roleOf(k) + '" data-tip="' + esc(k) + '"><span>' + (sr.label ? esc(sr.label) + '<code>' + esc(k) + '</code>' : esc(k)) + '<small' + (sr.miss ? ' class="miss"' : '') + srcLink(k, it.id) + '>' + esc(sr.text) + '</small></span><b>giữ lại</b></li>';
    }).join('') + '</ul>';
  }
  function srcOf(code){
    for (var gi = 0; gi < GENERIC.length; gi++) if (GENERIC[gi][0].test(String(code || '').trim())) return { label: '', text: GENERIC[gi][1], miss: false };
    code = baseName(code); var m = matByCode(code), pb = producedBy(code);
    if (m){ var c = findSrc(m.cat); return { label: m.label, text: (c ? c.ten + ' · ' : '') + m.src, miss: false }; }
    if (pb.length){ var pl = ''; pb[0].items.forEach(function(it){ if (!pl && it.name === code) pl = it.label.replace(/\s*\(.*?\)\s*$/, ''); }); return { label: pl, text: 'Chế tạo ở ' + pb.map(function(b){ return b.ten; }).join(', '), miss: false }; }
    return { label: '', text: 'chưa ghi nguồn', miss: true };
  }

  function renderBenches(){
    var list = benches();
    if (!findBench(curBench)) curBench = list[0] ? list[0].id : null;
    $('#benches').innerHTML = cats().map(function(c){
      var mine = list.filter(function(b){ return b.cat === c.id; });
      return '<div class="sp-cat cc" data-cat="' + esc(c.id) + '" style="--cc:' + ccOf(c.id) + '">'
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

  var rcSearch = $('#rcSearch'), rcRole = 'all';
  rcSearch.addEventListener('input', renderRecipes);
  $('#rcRoles').addEventListener('click', function(e){
    var b = e.target.closest('[data-role]'); if (!b) return; rcRole = b.getAttribute('data-role'); renderRecipes();
  });
  /* rê chuột vào nguyên liệu / món liên quan: hiện nhanh công thức của món đó */
  var tip = doc.createElement('div'); tip.className = 'rc-tip'; tip.hidden = true; doc.body.appendChild(tip);
  function tipFor(el){
    var go = el.getAttribute('data-go'), code = el.getAttribute('data-tip'), b = null, x = null;
    if (go){ var gp = go.split('|'); b = findBench(gp[0]); x = b && b.items.filter(function(y){ return y.id === gp[1]; })[0]; }
    else if (code){ var host = el.closest('.sp-rc'), mk = firstMaker(code, host && host.getAttribute('data-id')); if (mk){ b = mk[0]; x = mk[1]; } }
    if (!x){
      var m = code && matByCode(code); if (!m) return '';
      return '<div class="t-h"><span class="rc-role raw">Nguyên liệu thô</span><b>' + esc(m.label) + '</b></div>'
        + '<div class="t-m">' + esc((findSrc(m.cat) || { ten: 'Nguyên liệu' }).ten) + (m.job ? ' · ' + esc(m.job) : '') + '</div>'
        + (m.src ? '<div class="t-s">Lấy từ: ' + esc(m.src) + '</div>' : '') + (m.note ? '<div class="t-n">' + esc(m.note) + '</div>' : '');
    }
    var rl = roleOf(x.name), more = 0;
    var ing = x.ingredients.map(function(g){ var sr = srcOf(g.name); return '<li class="r-' + roleOf(g.name) + '"><span>' + esc(sr.label || g.name) + '</span><b>×' + esc(g.qty) + '</b></li>'; });
    if (ing.length > 12){ more = ing.length - 12; ing = ing.slice(0, 12); }
    return '<div class="t-h"><span class="rc-role ' + rl + '">' + ROLE_TXT[rl] + '</span><b>' + esc(x.label) + '</b></div>'
      + '<div class="t-m">' + esc(b.ten) + ' · Tỉ lệ ' + (x.rate == null ? 100 : x.rate) + '% · ' + esc(x.time) + 's' + (+x.fee ? ' · Phí ' + (+x.fee).toLocaleString('vi-VN') + '$' + (x.feeKind === 'ban' ? ' bẩn' : '') : '') + (+x.pity ? ' · Đảm bảo ' + x.pity : '') + '</div>'
      + '<ul>' + ing.join('') + (more ? '<li class="more">+' + more + ' nguyên liệu nữa</li>' : '') + '</ul>'
      + ((x.keep || []).length ? '<div class="t-k">Cần có: ' + x.keep.map(function(k){ var sr = srcOf(k); return esc(sr.label || k); }).join(', ') + '</div>' : '')
      + '<div class="t-f">Bấm để mở công thức</div>';
  }
  function placeTip(e){
    var w = tip.offsetWidth, h = tip.offsetHeight, x = e.clientX + 16, y = e.clientY + 16;
    if (x + w > innerWidth - 8) x = e.clientX - w - 16;
    if (y + h > innerHeight - 8) y = Math.max(8, innerHeight - h - 8);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  var tipEl = null;
  $('#recipes').addEventListener('mouseover', function(e){
    var el = e.target.closest('[data-go],[data-tip]');
    if (el === tipEl) return; tipEl = el;
    if (!el){ tip.hidden = true; return; }
    var h = tipFor(el); if (!h){ tip.hidden = true; return; }
    tip.innerHTML = h; tip.hidden = false; placeTip(e);
  });
  $('#recipes').addEventListener('mousemove', function(e){ if (!tip.hidden) placeTip(e); });
  $('#recipes').addEventListener('mouseleave', function(){ tip.hidden = true; tipEl = null; });
  var fold = function(s){ return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); };

  function renderRecipes(){
    var bench = findBench(curBench), box = $('#recipes');
    $('#addRecipe').disabled = !bench;
    if (!bench){ $('#benchName').textContent = 'Công thức'; $('#benchSub').textContent = ''; box.innerHTML = '<p class="sp-empty">Bấm + ở một nhóm để thêm bàn chế tạo</p>'; return; }
    $('#benchName').textContent = bench.ten;
    var bc = findCat(bench.cat);
    $('#benchSub').textContent = (bc ? bc.ten + ' · ' : '') + bench.items.length + ' công thức';
    var q = fold(rcSearch.value.trim());
    roleOf = roleMap();
    $$('#rcRoles button').forEach(function(x){ x.setAttribute('aria-pressed', x.getAttribute('data-role') === rcRole ? 'true' : 'false'); });
    var list = bench.items.filter(function(it){
      if (rcRole !== 'all' && roleOf(it.name) !== rcRole) return false;
      if (!q) return true;
      return fold(it.label + ' ' + it.name + ' ' + it.ingredients.map(function(g){ var m = matByCode(g.name); return g.name + ' ' + (m ? m.label + ' ' + m.src : ''); }).join(' ')).indexOf(q) > -1;
    });
    if (!list.length){ box.innerHTML = '<p class="sp-empty">' + (q || rcRole !== 'all' ? 'Không có công thức khớp bộ lọc' : 'Bàn này chưa có công thức') + '</p>'; return; }
    box.innerHTML = list.map(function(it){
      var rl = roleOf(it.name);
      return '<div class="sp-rc role-' + rl + '" data-id="' + esc(it.id) + '"><span class="rc-role ' + rl + '">' + ROLE_TXT[rl] + '</span><h4>' + esc(it.label) + '</h4><code>' + esc(it.name) + '</code>'
        + '<div class="meta"><span>Nhận <b>×' + esc(it.count) + '</b></span><span>Thời gian <b>' + esc(it.time) + ' giây</b></span>'
        + '<span>Tỉ lệ <b>' + (it.rate == null ? 100 : it.rate) + '%</b></span>' + (+it.fee ? '<span>Phí <b>' + (+it.fee).toLocaleString('vi-VN') + '$</b>' + (it.feeKind === 'ban' ? ' <i class="k-ban">tiền bẩn</i>' : '') + '</span>' : '') + '</div>'
        + rcTags(it)
        + (it.ingredients.length ? '<ul>' + it.ingredients.map(function(g){
          var sr = srcOf(g.name);
          return '<li class="r-' + roleOf(g.name) + '" data-tip="' + esc(g.name) + '"><span>' + (sr.label ? esc(sr.label) + '<code>' + esc(g.name) + '</code>' : esc(g.name))
            + '<small' + (sr.miss ? ' class="miss"' : '') + srcLink(g.name, it.id) + '>' + esc(sr.text) + '</small></span><b>×' + esc(g.qty) + '</b></li>';
        }).join('') + '</ul>' : '<p class="sp-empty">Không cần nguyên liệu</p>')
        + keepHtml(it)
        + relHtml(it)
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
      hint.innerHTML = esc((sr.label ? sr.label + ' — ' : '') + sr.text) + whereHtml(v, rcForm.label.value.trim() ? 'Dùng để chế: ' + rcForm.label.value.trim() : null);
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
    rcForm.rate.value = it && it.rate != null ? it.rate : 100; rcForm.fee.value = it && +it.fee ? it.fee : '';
    rcForm.feeKind.value = it && it.feeKind === 'ban' ? 'ban' : 'sach'; rcForm.keep.value = it && it.keep ? it.keep.join(', ') : '';
    rcForm.pity.value = it && +it.pity ? it.pity : ''; rcForm.luck.checked = !!(it && it.luck); rcForm.alt.checked = !!(it && it.alt);
    ingBox.innerHTML = '';
    (it && it.ingredients.length ? it.ingredients : [{ name: '', qty: 1 }]).forEach(function(g){ ingRow(g.name, g.qty); });
    rcHintUpd(); openModal(rcModal);
  }
  $('#addRecipe').addEventListener('click', function(){ if (findBench(curBench)) openRecipe(null); });
  function rcHintUpd(){
    var n = rcForm.item.value.trim() || rcForm.label.value.trim(), cur = editId, dup = [];
    benches().forEach(function(b){ b.items.forEach(function(it){ if (it.id !== cur && n && (itemKey(it.name) === itemKey(n))) dup.push(b.ten + ' → ' + it.label); }); });
    $('#rcHint').innerHTML = (dup.length ? '<i class="where">Món này đã có công thức: ' + esc(dup.join(' · ')) + '</i>' : '') + whereHtml(n, rcForm.label.value.trim() ? 'Công thức: ' + rcForm.label.value.trim() : null);
  }
  rcForm.label.addEventListener('input', rcHintUpd); rcForm.item.addEventListener('input', rcHintUpd);
  rcForm.addEventListener('submit', function(e){
    e.preventDefault();
    var ings = $$('.sp-ing', ingBox).map(function(r){ var i = $$('input', r); return { name: i[0].value.trim(), qty: +i[1].value }; })
      .filter(function(g){ return g.name; });
    var bad = ings.filter(function(g){ return !(g.qty > 0); })[0];
    if (bad){ say('Số lượng của "' + bad.name + '" phải lớn hơn 0'); return; }
    var data = { label: rcForm.label.value.trim(), name: rcForm.item.value.trim() || rcForm.label.value.trim(), count: Math.max(1, Math.round(+rcForm.count.value || 1)),
      time: Math.max(0, +rcForm.time.value || 0), rate: Math.max(0, Math.min(100, rcForm.rate.value === '' ? 100 : +rcForm.rate.value)), fee: Math.max(0, +rcForm.fee.value || 0),
      note: rcForm.note.value.trim(), ingredients: ings, by: ME, at: Date.now(),
      feeKind: rcForm.feeKind.value === 'ban' ? 'ban' : 'sach', keep: rcForm.keep.value.split(',').map(function(x){ return x.trim(); }).filter(Boolean),
      pity: Math.max(0, Math.round(+rcForm.pity.value || 0)), luck: rcForm.luck.checked, alt: rcForm.alt.checked };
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
  function goRecipe(bid, id){
    if (!findBench(bid)) return;
    curBench = bid; rcSearch.value = ''; renderBenches();
    var el = $('#recipes .sp-rc[data-id="' + id + '"]'); if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    var nav = $('.sp-bench[data-id="' + bid + '"]'); if (nav && nav.scrollIntoView) nav.scrollIntoView({ block: 'nearest' });
  }
  $('#recipes').addEventListener('click', function(e){
    var go = e.target.closest('[data-go]');
    if (go){ tip.hidden = true; tipEl = null; var gp = go.getAttribute('data-go').split('|'); return goRecipe(gp[0], gp[1]); }
    var tl = e.target.closest('[data-tip]');
    if (tl){ var host = tl.closest('.sp-rc'), mk = firstMaker(tl.getAttribute('data-tip'), host && host.getAttribute('data-id')); if (mk){ tip.hidden = true; tipEl = null; return goRecipe(mk[0].id, mk[1].id); } }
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
        out.push('            { name = ' + luaStr(it.name) + ', ingredients = { ' + ing + ' }, duration = ' + Math.round(it.time * 1000) + ', count = ' + it.count + ' }, -- ' + it.label.replace(/\n/g, ' ') + ' · tỉ lệ ' + (it.rate == null ? 100 : it.rate) + '%' + (+it.fee ? ' · phí ' + it.fee + '$' : ''));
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
  var segBtns = $$('#tab-craft .sp-seg button[data-view]');
  function showView(v){
    segBtns.forEach(function(b){ b.setAttribute('aria-selected', b.getAttribute('data-view') === v); });
    $('#viewRc').hidden = v !== 'rc'; $('#viewMat').hidden = v !== 'mat'; $('#viewMap').hidden = v !== 'map'; $('#viewPvp').hidden = v !== 'pvp';
    if (v === 'pvp' && DB.events) renderPvp();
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
      return '<div class="sp-mat' + (m.cat === 'ban' ? ' ban' : m.cat === 'sach' ? ' sach' : '') + '" data-id="' + esc(m.id) + '">'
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
    mtHintUpd(); openModal(matModal);
    if (presetCode) setTimeout(function(){ matForm.label.focus(); }, 40);
  }
  $('#addMat').addEventListener('click', function(){ openMat(null); });
  function mtHintUpd(){
    var l = matForm.label.value.trim(), c = matForm.code.value.trim(), dup = [];
    mats().forEach(function(m){ if (m.id !== matId && ((l && fold(m.label) === fold(l)) || (c && m.code === c))) dup.push(m.label + ' (' + m.code + ')'); });
    var w = placesOf(c || l).filter(function(x){ return x.indexOf('Nguyên liệu · ') !== 0; });
    $('#mtHint').innerHTML = (dup.length ? '<i class="where">Đã có nguyên liệu trùng: ' + esc(dup.join(', ')) + '</i>' : '') + (w.length ? '<i class="where">Đang có ở: ' + esc(w.slice(0, 5).join(' · ')) + '</i>' : '');
  }
  matForm.label.addEventListener('input', mtHintUpd); matForm.code.addEventListener('input', mtHintUpd);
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
    var view = { x: 30, y: 30, k: 1 }, fitted = false, closed = {}, map = {}, size = [1, 1], openAll = false;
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
      var isLeaf = function(k){ return !k.kids.length || (k.dc ? !(closed[k.key] === 0 || openAll) : closed[k.key]); };
      (function lay(n, y){
        var open = n.dc ? (closed[n.key] === 0 || openAll) : !closed[n.key], kids = open ? n.kids : [];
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
        return '<div class="mm-n mm-' + n.type + (n.cls || '') + (n.lf ? ' lf' : '') + (hit ? ' hit' : '') + (n.cc ? ' cc' : '') + '" data-k="' + esc(n.key) + '" style="left:' + n.x + 'px;top:' + n.y + 'px;width:' + n.w + 'px;height:' + n.h + 'px' + (n.cc ? ';--cc:' + n.cc : '') + '">'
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
      else if (a === 'open'){ closed = {}; openAll = true; save(); render(); fit(); }
      else if (a === 'close'){ closed = {}; openAll = false; o.collapse(closed); save(); render(); fit(); }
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
      if (a === 'tg' || (!a && n.fold)){ closed[n.key] = n.open ? 1 : 0; if (!n.dc && !n.open) delete closed[n.key]; save(); return render(); }
      o.click(n, a);
    });
    return { render: render, fit: fit };
  }

  /* ---------- sơ đồ chế tạo ---------- */
  /* "WEAPON_MACHETE +5" vẫn là WEAPON_MACHETE (chỉ khác cấp cường hoá) */
  var baseName = function(n){ return String(n || '').replace(/\s*\+\d+\s*$/, '').trim(); };
  function recipeOf(code){
    code = baseName(code);
    var hit = null;
    benches().some(function(b){ return b.items.some(function(it){ if (it.name === code){ hit = { bench: b, item: it }; return true; } }); });
    return hit;
  }
  function ingNodes(it, path, seen, depth){
    return it.ingredients.map(function(g, gi){
      var key = path + '>' + g.name + gi, sr = srcOf(g.name), sub = recipeOf(g.name), kids = [];
      var mid = !!sub && seen.indexOf(g.name) < 0 && depth < 6;
      if (mid) kids = ingNodes(sub.item, key, seen.concat(g.name), depth + 1);
      return { key: key, type: 'ing', dc: mid ? 1 : 0, code: g.name, title: sr.label || (sub ? sub.item.label : g.name) + (/\+\d+\s*$/.test(g.name) ? ' ' + g.name.match(/\+\d+\s*$/)[0] : ''), sub: sr.text, q: '×' + g.qty,
        cls: (sr.miss ? ' miss' : '') + (mid ? ' mid' : '') + kindCls(g.name), kids: kids, find: g.name + ' ' + sr.label + ' ' + sr.text };
    });
  }
  var craftMap = MindMap({
    box: '#mm', bar: '#mmBar', search: '#mmSearch', key: 'craft4', startClosed: true,
    visible: function(){ return DB.crafting && !$('#viewMap').hidden && !$('#tab-craft').hidden; },
    collapse: function(c){ cats().forEach(function(x){ c['c:' + x.id] = 1; }); srcs().forEach(function(x){ c['s:' + x.id] = 1; }); benches().forEach(function(b){ c['b:' + b.id] = 1; b.items.forEach(function(it){ c['r:' + it.id] = 1; }); }); mats().forEach(function(m){ c['j:' + m.cat + ':' + (m.job || 'Chưa ghi nghề')] = 1; }); },
    build: function(){
      var total = 0;
      var catN = cats().map(function(c){
        var bs = benches().filter(function(b){ return b.cat === c.id; }), n = 0;
        var bn = bs.map(function(b){
          total += b.items.length; n += b.items.length;
          var rn = b.items.map(function(it){
            var key = 'r:' + it.id;
            return { key: key, type: 'rc', bench: b.id, id: it.id, title: it.label + (it.count > 1 ? ' ×' + it.count : ''), sub: (it.rate == null ? 100 : it.rate) + '% · ' + (+it.fee ? (+it.fee).toLocaleString('vi-VN') + '$ · ' : '') + it.name,
              kids: it.ingredients.length ? ingNodes(it, key, [it.name], 0) : [{ key: key + '>none', type: 'empty', title: 'Không cần nguyên liệu', kids: [] }],
              find: it.label + ' ' + it.name };
          });
          if (!rn.length) rn = [{ key: 'b:' + b.id + '>none', type: 'empty', title: 'Chưa có công thức — bấm để thêm', bench: b.id, act: 'addr', kids: [] }];
          return { key: 'b:' + b.id, type: 'bench', id: b.id, cc: ccOf(b.cat), title: b.ten, sub: b.items.length + ' công thức', add: 'addr', edit: 1, kids: rn, find: b.ten };
        });
        if (!bn.length) bn = [{ key: 'c:' + c.id + '>none', type: 'empty', title: 'Chưa có bàn — bấm để thêm', cat: c.id, act: 'addb', kids: [] }];
        return { key: 'c:' + c.id, type: 'cat', id: c.id, cc: ccOf(c.id), title: c.ten, sub: n + ' công thức', add: 'addb', edit: 1, fold: 1, kids: bn, find: c.ten };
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
    return { key: 'g:nguon', type: 'group', title: 'Nguyên liệu', sub: list.length + ' món · theo nghề', fold: 1, find: 'nguon nguyen lieu', kids: srcs().map(function(x){
      var mine = list.filter(function(m){ return m.cat === x.id; }), jobs = [];
      mine.forEach(function(m){ var j = m.job || 'Chưa ghi nghề'; if (jobs.indexOf(j) < 0) jobs.push(j); });
      return { key: 's:' + x.id, type: 'cat', cls: ' k-' + x.id, title: x.ten, sub: jobs.length + ' nghề · ' + mine.length + ' món', fold: 1, find: x.ten,
        kids: jobs.length ? jobs.map(function(j){
          var ms = mine.filter(function(m){ return (m.job || 'Chưa ghi nghề') === j; });
          return { key: 'j:' + x.id + ':' + j, type: 'bench', cls: ' k-' + x.id, title: j, sub: ms.length + ' món', fold: 1, find: j, kids: ms.map(function(m){
            var tmp = /Mã tạm/.test(m.note || '');
            return { key: 'm:' + m.id, type: 'ing', matId: m.id, code: m.code, cls: (tmp ? ' miss' : '') + ' k-' + x.id, title: m.label, sub: m.src, kids: [], find: m.label + ' ' + m.code + ' ' + m.src + ' ' + (m.note || '') };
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
    hookWhere(d, function(){ return 'Nhiệm vụ: ' + msForm.ten.value.trim(); });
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

  /* ================= TRÙNG / ĐANG CÓ Ở ĐÂU ================= */
  /* cả server dùng chung vật phẩm: gõ tên ở đâu cũng báo món đó đang xuất hiện ở chỗ nào khác */
  function itemKey(name){ name = baseName(name); var m = matByCode(name); return m ? 'm:' + m.code : 'n:' + fold(name).trim(); }
  function placesOf(name, skip){
    if (!name || !String(name).trim()) return [];
    var k = itemKey(name), out = [], add = function(t){ if (t !== skip && out.indexOf(t) < 0) out.push(t); };
    var same = function(n){ return n && itemKey(n) === k; };
    mats().forEach(function(m){ if (same(m.code) || same(m.label)) add('Nguyên liệu · ' + (m.job || m.src || '')); });
    benches().forEach(function(b){ b.items.forEach(function(it){
      if (same(it.name) || same(it.label)) add('Công thức: ' + it.label);
      if (it.ingredients.some(function(g){ return same(g.name); })) add('Dùng để chế: ' + it.label);
    }); });
    var T = DB.trade || {}, E = DB.events || {};
    (T.items || []).forEach(function(e){
      if ((e.outs || []).some(function(o){ return same(o.name); })) add('Thương mại: ' + e.ten);
      if ((e.costs || []).some(function(o){ return same(o.name); })) add('Chi phí của: ' + e.ten);
    });
    (E.gachas || []).forEach(function(g){ if ((g.prizes || []).some(function(p){ return same(p.name); })) add('Lootbox: ' + g.ten); });
    (E.acts || []).forEach(function(a){ if ((a.rewards || []).some(function(r){ return same(r.name); })) add('Sự kiện: ' + a.ten); });
    ((DB.missions && DB.missions.items) || []).forEach(function(it){ if ((it.rewards || []).some(function(r){ return same(r.name); })) add('Nhiệm vụ: ' + it.ten); });
    return out;
  }
  function whereHtml(name, skip){
    var p = placesOf(name, skip); if (!p.length) return '';
    return '<i class="where">Đang có ở: ' + esc(p.slice(0, 5).join(' · ')) + (p.length > 5 ? ' · +' + (p.length - 5) + ' chỗ khác' : '') + '</i>';
  }
  /* gắn dòng gợi ý dưới một hàng nhập (tên ở ô input đầu tiên) */
  function hookWhere(row, skipFn){
    var inp = $('input', row), h = $('.sp-ing-hint', row);
    if (!h){ h = doc.createElement('div'); h.className = 'sp-ing-hint'; row.appendChild(h); }
    var upd = function(){ h.innerHTML = whereHtml(inp.value.trim(), skipFn ? skipFn() : null); };
    inp.addEventListener('input', upd); upd();
  }

  /* ================= THƯƠNG MẠI ================= */
  /* Chỉ tính toán và gợi ý — không tự đổi giá. Tiền / giờ = (thu − chi mỗi vòng) × số vòng / giờ ÷ số người chia. */
  var money = function(n){ n = Math.round(n || 0); return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('vi-VN') + '$'; };
  var num = function(n){ return (Math.round(n * 1000) / 1000).toLocaleString('vi-VN'); };
  var trKind = 'map';
  function TR(){
    var t = DB.trade || (DB.trade = clone(DEFAULTS.trade));
    t.cfg = t.cfg || clone(DEFAULTS.trade.cfg); t.items = t.items || []; t.sinks = t.sinks || [];
    return t;
  }
  function analyze(e){
    var cfg = TR().cfg, base = +cfg.base || 1, mul = +cfg.mul || 1;
    var rev = 0, cost = 0, noPrice = !e.outs.length;
    e.outs.forEach(function(o){ rev += (+o.price || 0) * (+o.qty || 0); if (!(+o.price > 0)) noPrice = true; });
    e.costs.forEach(function(c){ cost += (+c.price || 0) * (+c.qty || 0); });
    var billPct = e.kind === 'dn' ? (cfg.bill == null ? 10 : +cfg.bill || 0) : 0, bill = rev * billPct / 100; cost += bill;
    var noCostPrice = e.costs.some(function(c){ return !(+c.price > 0) && (+c.qty > 0); });
    var cyc = (+e.sec || 1) * (1 + (+e.over || 0) / 100);
    var cdSec = (+e.cd || 0) * 60, limited = cdSec > cyc; if (limited) cyc = cdSec;
    var perCycH = 3600 / cyc, share = Math.max(1, +e.share || 1);
    var profit = rev - cost, perH = profit * perCycH / share, revH = rev * perCycH, costH = cost * perCycH;
    var heso = +e.heso > 0 ? +e.heso : 1, target = (e.kind === 'ban' ? base * mul : base) * heso, r = perH / target;
    var st, label, verdict;
    if (rev <= 0){ st = 'na'; label = 'Chưa nhập giá'; verdict = 'Chưa đủ số liệu'; }
    else if (r > 2){ st = 'bad'; label = 'Quá cao'; verdict = 'Không nên để vậy'; }
    else if (r > 1.25){ st = 'warn'; label = 'Cao'; verdict = 'Nên chỉnh giảm'; }
    else if (r >= .8){ st = 'ok'; label = 'Cân bằng'; verdict = 'Nên giữ'; }
    else if (r >= .5){ st = 'low'; label = 'Thấp'; verdict = 'Nên chỉnh tăng'; }
    else { st = 'low'; label = 'Quá thấp'; verdict = 'Không nên để vậy'; }
    var dev = Math.round((r - 1) * 100), why = [], fix = [];
    var nguoi = +e.nguoi || 0, sys = e.src !== 'nguoi-choi';
    if (rev > 0){
      why.push('Mỗi người kiếm khoảng <b>' + money(perH) + '/giờ</b>, bằng <b>' + Math.round(r * 100) + '%</b> mức chuẩn ' + money(target) + (e.kind === 'ban' ? ' (nghề bẩn được gấp ' + mul + ' lần vì có rủi ro PD)' : '') + (heso !== 1 ? ', hệ số cấp ×' + num(heso) : '') + '.');
      why.push('1 vòng tính cả đi lại mất ~' + Math.round(cyc) + ' giây' + (limited ? ' (bị giới hạn bởi cooldown ' + e.cd + ' phút)' : '') + ' → ' + num(perCycH) + ' vòng/giờ' + (share > 1 ? ', chia ' + share + ' người' : '') + '.');
      if (sys && nguoi) why.push('Với ~' + nguoi + ' người làm cùng lúc, nguồn này in ra khoảng <b>' + money(revH * nguoi / share) + '/giờ</b> tiền mới vào server.');
      if (!sys) why.push('Tiền đến từ người chơi khác nên <b>không in thêm tiền</b>, chỉ chuyển tay. Phần nguyên liệu nhập từ NPC là tiền bị thu hồi, tốt cho kinh tế.');
      if (sys && cost <= 0) why.push('Không có chi phí mỗi vòng: 100% số tiền làm ra là tiền mới, không thu lại được gì.');
      else if (sys && rev > 0) why.push('Chi phí mỗi vòng thu hồi lại ' + Math.round(cost / rev * 100) + '% số tiền làm ra.');
      if (bill > 0) why.push('Đã trừ thuế hoá đơn doanh nghiệp ' + billPct + '% (' + money(bill) + ' mỗi vòng) — khoản này bị thu hồi khỏi server.');
      if (noPrice) why.push('Một số dòng thu chưa có giá — kết quả đang thấp hơn thực tế.');
      if (noCostPrice) why.push('Một số dòng chi chưa có giá — nhập giá để tính đúng phần thu hồi.');
      if (r > 1.25){
        var down = Math.round((1 - 1 / r) * 100);
        fix.push('Giảm giá bán khoảng <b>' + down + '%</b> (nhân giá hiện tại với ' + (1 / r).toFixed(2).replace('.', ',') + ') để về mức chuẩn.');
        fix.push('Hoặc kéo dài 1 vòng lên khoảng <b>' + Math.round(cyc * r) + ' giây</b> (thêm thời gian xử lý, đi xa hơn).');
        if (!limited) fix.push('Hoặc thêm cooldown khoảng <b>' + Math.max(1, Math.round(cyc * r / 60)) + ' phút</b> giữa các lượt.');
        fix.push('Hoặc thêm chi phí mỗi vòng khoảng <b>' + money(profit - profit / r) + '</b> (phí, độ bền dụng cụ, nguyên liệu) để thu hồi lại tiền.');
        fix.push('Đổi một phần tiền thưởng thành nguyên liệu dùng ở Chế tạo, để tiền không vào thẳng túi người chơi.');
      } else if (r < .8 && rev > 0){
        var up = Math.round((1 / r - 1) * 100);
        fix.push('Tăng giá bán khoảng <b>' + up + '%</b> (nhân giá hiện tại với ' + (1 / r).toFixed(2).replace('.', ',') + ').');
        fix.push('Hoặc rút 1 vòng còn khoảng <b>' + Math.max(1, Math.round(cyc * r)) + ' giây</b> (dụng cụ cấp cao nhanh hơn, máy xử lý nhanh hơn).');
        fix.push('Hoặc cho ra thêm món hiếm có giá trị ở Chế tạo, để nghề có lý do để làm ngoài tiền.');
      } else if (rev > 0) fix.push('Giữ nguyên. Chỉ cần theo dõi giá chợ sau khi mở server.');
    } else fix.push('Nhập giá bán cho các dòng thu để panel tính được.');
    return { rev: rev, cost: cost, profit: profit, perH: perH, revH: revH, costH: costH, r: r, st: st, label: label, verdict: verdict, dev: dev, why: why, fix: fix, cyc: cyc, target: target, share: share, sys: sys };
  }
  function economy(){
    var T = TR(), inH = 0, outH = 0, bad = 0;
    T.items.forEach(function(e){
      var a = analyze(e), n = +e.nguoi || 0;
      if (a.sys) inH += a.revH / a.share * n;
      outH += a.costH / a.share * n;
      if (a.st === 'bad' || a.st === 'warn' || (a.st === 'low' && a.label === 'Quá thấp')) bad++;
    });
    T.sinks.forEach(function(k){ outH += (+k.price || 0) * (+k.perH || 0) * (+k.nguoi || 0); });
    ((DB.events && DB.events.gachas) || []).forEach(function(g){ if (g.cur === 'tien') outH += (+g.price || 0) * (+g.opens || 0); });
    return { inH: inH, outH: outH, rec: inH ? outH / inH * 100 : 0, bad: bad };
  }
  function renderTrade(){
    if (!DB.trade) return;
    var T = TR(), cfg = T.cfg;
    ['cfBase', 'cfMul', 'cfRec', 'cfBill'].forEach(function(id, i){ var el = $('#' + id); if (doc.activeElement !== el) el.value = [cfg.base, cfg.mul, cfg.recover, cfg.bill == null ? 10 : cfg.bill][i]; });
    var E = economy();
    var v = $('#trVerdict'), goal = +cfg.recover || 0;
    if (!E.inH){ v.className = 'tr-verdict'; v.innerHTML = 'Chưa có nguồn nào có giá để tính.'; }
    else if (E.rec < goal * .6){ v.className = 'tr-verdict bad'; v.innerHTML = '<b>Thu hồi quá ít (' + Math.round(E.rec) + '% / mục tiêu ' + goal + '%).</b> Mỗi giờ server dư ra khoảng ' + money(E.inH - E.outH) + ' — tiền sẽ mất giá nhanh. Cần thêm khoản thu hồi ở mục "Thu hồi tiền" hoặc giảm các nguồn đang đỏ.'; }
    else if (E.rec < goal){ v.className = 'tr-verdict warn'; v.innerHTML = '<b>Thu hồi còn thiếu (' + Math.round(E.rec) + '% / ' + goal + '%).</b> Cần thu thêm khoảng ' + money(E.inH * goal / 100 - E.outH) + '/giờ để đạt mục tiêu.'; }
    else { v.className = 'tr-verdict ok'; v.innerHTML = '<b>Thu hồi đạt mục tiêu (' + Math.round(E.rec) + '%).</b> Tiền in ra và tiền thu lại đang cân.'; }
    if (E.inH) v.innerHTML += '<small>In ra ~' + money(E.inH) + '/giờ · thu hồi ~' + money(E.outH) + '/giờ' + (E.bad ? ' · ' + E.bad + ' nguồn đang lệch' : '') + '</small>';

    var cnt = { sach: 0, ban: 0, dn: 0, sink: T.sinks.length };
    T.items.forEach(function(e){ cnt[e.kind] = (cnt[e.kind] || 0) + 1; });
    $$('#trSeg button').forEach(function(b){ var k = b.getAttribute('data-k'), i = $('i', b); b.setAttribute('aria-selected', k === trKind); if (i) i.textContent = cnt[k] || 0; });

    var box = $('#trList');
    $('#trMapWrap').hidden = trKind !== 'map'; box.hidden = trKind === 'map' || trKind === 'kg'; $('#trAdd').hidden = trKind === 'map' || trKind === 'kg';
    $('#kgWrap').hidden = trKind !== 'kg';
    if (trKind === 'map'){ tradeMap.render(); return; }
    if (trKind === 'kg'){ renderKg(); return; }
    if (trKind === 'sink'){
      var gs = ((DB.events && DB.events.gachas) || []).filter(function(g){ return g.cur === 'tien' && +g.price > 0; });
      box.innerHTML = (T.sinks.length || gs.length) ? '<table><thead><tr><th>Khoản thu hồi</th><th class="n">Giá / lần</th><th class="n">Lần / giờ / người</th><th class="n">Số người</th><th class="n">Thu hồi / giờ</th></tr></thead><tbody>'
        + T.sinks.map(function(k){ var h = (+k.price || 0) * (+k.perH || 0) * (+k.nguoi || 0);
          return '<tr class="row" data-sk="' + esc(k.id) + '"><td><b>' + esc(k.ten) + '</b>' + (k.note ? '<small>' + esc(k.note) + '</small>' : '') + '</td><td class="n">' + (+k.price > 0 ? money(k.price) : '<span class="chip na">Nhập giá</span>') + '</td><td class="n">' + num(+k.perH || 0) + '</td><td class="n">' + (+k.nguoi || 0) + '</td><td class="n"><b>' + money(h) + '</b></td></tr>'; }).join('')
        + gs.map(function(g){ return '<tr><td><b>Gacha: ' + esc(g.ten) + '</b><small>Tự lấy từ tab Sự kiện</small></td><td class="n">' + money(g.price) + '</td><td class="n" colspan="2">' + num(+g.opens || 0) + ' lượt / giờ (toàn server)</td><td class="n"><b>' + money((+g.price || 0) * (+g.opens || 0)) + '</b></td></tr>'; }).join('')
        + '</tbody></table>' : '<p class="sp-empty" style="padding:16px">Chưa có khoản thu hồi nào.</p>';
      return;
    }
    var list = T.items.filter(function(e){ return e.kind === trKind; });
    box.innerHTML = list.length ? '<table><thead><tr><th>Nguồn</th><th class="n">1 vòng</th><th class="n">Thu / vòng</th><th class="n">Chi / vòng</th><th class="n">Lãi / giờ / người</th><th>So với chuẩn</th><th>Đánh giá</th></tr></thead><tbody>'
      + list.map(function(e){
        var a = analyze(e), w = Math.min(100, a.r / 3 * 100), col = { ok: '#7fe08a', warn: '#e8a24a', bad: 'var(--red)', low: '#9fb4d8', na: '#3a3132' }[a.st];
        return '<tr class="row k-' + e.kind + '" data-tr="' + esc(e.id) + '"><td><b>' + esc(e.ten) + '</b><small>' + esc(e.job || '') + (e.src === 'nguoi-choi' ? ' · tiền từ người chơi' : '') + (+e.cd ? ' · cooldown ' + e.cd + ' phút' : '') + '</small></td>'
          + '<td class="n">' + Math.round(a.cyc) + ' giây</td><td class="n">' + money(a.rev) + '</td><td class="n">' + (a.cost ? money(a.cost) : '—') + '</td>'
          + '<td class="n"><b>' + (a.rev > 0 ? money(a.perH) : '—') + '</b></td>'
          + '<td><div class="tr-meter" title="Vạch giữa = 100% mức chuẩn, vùng xanh = 80–125%"><em style="left:' + (80 / 3) + '%;width:' + (45 / 3) + '%"></em><i style="width:' + w + '%;background:' + col + '"></i><u style="left:33.33%"></u></div><small>' + (a.rev > 0 ? (a.dev > 0 ? '+' : '') + a.dev + '% so với chuẩn' : 'chưa tính được') + '</small></td>'
          + '<td><span class="chip ' + a.st + '">' + a.label + '</span><small>' + a.verdict + '</small></td></tr>';
      }).join('') + '</tbody></table>' : '<p class="sp-empty" style="padding:16px">Chưa có nguồn nào trong mục này. Bấm + Thêm.</p>';
  }

  /* ---------- cân nặng: sức chứa bản thân, balo, cốp xe theo dòng xe, kg từng món ---------- */
  function KGD(){
    var T = TR(); T.kg = T.kg || { player: 30, slots: 40, balo: [], trunks: [], items: [] };
    var k = T.kg; k.balo = k.balo || []; k.trunks = k.trunks || []; k.items = k.items || []; return k;
  }
  function kgOf(name){
    var K = KGD(), f = fold(baseName(name)).trim(), m = matByCode(name), alt = m ? fold(m.label).trim() : '', code = m ? m.code : '';
    for (var i = 0; i < K.items.length; i++){ var n = fold(K.items[i].name).trim(); if (n === f || (alt && n === alt) || (code && K.items[i].name === code)) return +K.items[i].kg; }
    return null;
  }
  function priceOf(name){
    var f = fold(name).trim(), p = 0;
    TR().items.forEach(function(e){ e.outs.forEach(function(o){ if (fold(o.name).trim() === f && +o.price > p) p = +o.price; }); });
    return p;
  }
  function kgNames(){
    var seen = {}, out = [];
    var add = function(n, from){ n = String(n || '').trim(); if (!n || /^WEAPON_|vũ khí \+|cùng tier|bất kỳ/i.test(n)) return; var m = matByCode(n); if (m) n = m.label; var f = fold(n).trim(); if (seen[f]) return; seen[f] = 1; out.push({ name: n, from: from }); };
    TR().items.forEach(function(e){ e.outs.forEach(function(o){ if (!/^tiền thưởng|^phí sửa/i.test(o.name)) add(o.name, e.ten); }); });
    mats().forEach(function(m){ add(m.label || m.code, m.src || ''); });
    KGD().items.forEach(function(x){ add(x.name, ''); });
    return out;
  }
  function kgCap(){ var K = KGD(), b = 0; K.balo.forEach(function(x){ b = Math.max(b, +x.kg || 0); }); return { me: +K.player || 0, best: (+K.player || 0) + b }; }
  function kgAnalyze(e){
    var kg = 0, miss = 0, val = 0;
    e.outs.forEach(function(o){ var w = kgOf(o.name); if (w == null){ if (!/^tiền thưởng|^phí sửa/i.test(o.name)) miss++; return; } kg += w * (+o.qty || 0); val += (+o.price || 0) * (+o.qty || 0); });
    var cap = kgCap(), a = analyze(e), cyc = a.cyc;
    if (!(kg > 0)) return { kg: 0, miss: miss, st: 'na', label: miss ? 'Chưa nhập kg' : 'Không nặng', note: miss ? 'Nhập kg cho các món ra của nghề này.' : 'Thưởng bằng tiền, không chiếm túi.' };
    var n1 = cap.me / kg, m1 = n1 * cyc / 60, n2 = cap.best / kg, m2 = n2 * cyc / 60, bag = val / kg * cap.me;
    var st, label, note;
    if (m1 < 5){ st = 'bad'; label = 'Đầy quá nhanh'; note = 'Đầy túi sau ~' + Math.max(1, Math.round(m1)) + ' phút: phải chạy đi bán liên tục. Giảm kg món ra, cho bán tại chỗ hoặc bắt dùng xe.'; }
    else if (m1 < 15){ st = 'warn'; label = 'Hơi nhanh'; note = 'Đầy túi sau ~' + Math.round(m1) + ' phút, có balo lớn ~' + Math.round(m2) + ' phút. Hợp lý nếu điểm bán gần.'; }
    else if (m1 <= 60){ st = 'ok'; label = 'Hợp lý'; note = 'Đầy túi sau ~' + Math.round(m1) + ' phút, có balo lớn ~' + Math.round(m2) + ' phút.'; }
    else { st = 'low'; label = 'Rất nhẹ'; note = 'Làm hơn 1 tiếng mới đầy túi: không cần xe. Có thể tăng kg để người chơi phải dùng xe, chở nhiều thì có rủi ro bị cướp.'; }
    if (e.kind === 'ban' && bag > 0) note += ' 1 túi đầy đáng ~' + money(bag) + ' — bị bắt / bị cướp là mất cả túi.';
    return { kg: kg, miss: miss, cyc: cyc, n1: n1, m1: m1, m2: m2, bag: bag, st: st, label: label, note: note };
  }
  function renderKg(){
    var box = $('#kgWrap'); if (box.contains(doc.activeElement) && doc.activeElement.tagName === 'INPUT') return;
    var K = KGD(), cap = kgCap(), T = TR();
    var cell = function(attr, v, step){ return '<input class="sp-in kg-in" type="number" min="0" step="' + (step || 'any') + '" ' + attr + ' value="' + esc(v == null ? '' : v) + '">'; };
    var h = '<div class="kg-top">'
      + '<label>Sức chứa bản thân<span>kg, chưa đeo balo</span>' + cell('data-kgp="player"', K.player, 1) + '</label>'
      + '<label>Số ô túi bản thân<span>ô</span>' + cell('data-kgp="slots"', K.slots, 1) + '</label>'
      + '<p>Tối đa khi đeo balo lớn nhất: <b>' + num(cap.best) + ' kg</b>. Cân nặng của mọi món ra ở Thương mại được tính theo bảng này để biết bao lâu đầy túi và 1 túi đáng bao nhiêu tiền.</p></div>';
    h += '<h3 class="kg-h">Balo <button class="sp-btn sm" type="button" data-kgadd="balo">+ Balo</button></h3><div class="tbl tr-tbl"><table><thead><tr><th>Balo</th><th class="n">Cộng thêm (kg)</th><th class="n">Tổng khi đeo</th><th></th></tr></thead><tbody>'
      + K.balo.map(function(b, i){ return '<tr><td><input class="sp-in kg-txt" data-kgb="' + i + '" data-f="ten" value="' + esc(b.ten) + '"></td><td class="n">' + cell('data-kgb="' + i + '" data-f="kg"', b.kg) + '</td><td class="n">' + num((+K.player || 0) + (+b.kg || 0)) + ' kg</td><td class="n"><button class="sp-ic del" type="button" data-kgdel="balo" data-i="' + i + '" aria-label="Xoá">×</button></td></tr>'; }).join('')
      + '</tbody></table></div>';
    h += '<h3 class="kg-h">Cốp xe theo dòng xe <small>class GTA 0–22, dùng cho ox_inventory</small></h3><div class="tbl tr-tbl"><table><thead><tr><th>Dòng xe</th><th>Ví dụ</th><th class="n">Cốp (kg)</th><th class="n">Số ô</th><th class="n">Bằng mấy túi người</th></tr></thead><tbody>'
      + K.trunks.map(function(t, i){ return '<tr><td><b>' + esc(t.ten) + '</b><small>class ' + t.cls + '</small></td><td><small>' + esc(t.vd || '') + '</small></td><td class="n">' + cell('data-kgt="' + i + '" data-f="kg"', t.kg) + '</td><td class="n">' + cell('data-kgt="' + i + '" data-f="slots"', t.slots, 1) + '</td><td class="n">' + (cap.me ? num(Math.round((+t.kg || 0) / cap.me * 10) / 10) : '—') + '</td></tr>'; }).join('')
      + '</tbody></table></div>';
    var rows = T.items.map(function(e){ return { e: e, k: kgAnalyze(e) }; });
    h += '<h3 class="kg-h">Nghề × túi đồ</h3><div class="tbl tr-tbl"><table><thead><tr><th>Nguồn</th><th class="n">kg / vòng</th><th class="n">Đầy túi sau</th><th class="n">1 túi đầy đáng</th><th>Đánh giá</th></tr></thead><tbody>'
      + rows.map(function(x){ var k = x.k; return '<tr class="k-' + x.e.kind + '"><td><b>' + esc(x.e.ten) + '</b><small>' + esc(x.e.job || '') + '</small></td><td class="n">' + (k.kg ? num(Math.round(k.kg * 100) / 100) : '—') + '</td><td class="n">' + (k.m1 ? Math.round(k.m1) + ' phút<small>' + Math.floor(k.n1) + ' vòng</small>' : '—') + '</td><td class="n">' + (k.bag ? money(k.bag) : '—') + '</td><td><span class="chip ' + k.st + '">' + k.label + '</span><small>' + k.note + '</small></td></tr>'; }).join('')
      + '</tbody></table></div>';
    var names = kgNames();
    h += '<h3 class="kg-h">Cân nặng từng món <small>' + names.length + ' món · gõ thẳng vào ô kg</small> <button class="sp-btn sm" type="button" data-kgexp>Xuất Lua (ox_inventory)</button></h3><div class="tbl tr-tbl"><table><thead><tr><th>Món</th><th>Ở đâu ra</th><th class="n">kg / món</th><th class="n">Giá bán</th><th class="n">$ / kg</th></tr></thead><tbody>'
      + names.map(function(n){ var w = kgOf(n.name), p = priceOf(n.name);
        return '<tr class="' + kindCls(n.name).trim() + '"><td><b>' + esc(n.name) + '</b></td><td><small>' + esc(n.from || '') + '</small></td><td class="n">' + cell('data-kgi="' + esc(n.name) + '"', w, 'any') + (w == null ? '<small class="kg-miss">chưa nhập</small>' : '') + '</td><td class="n">' + (p ? money(p) : '—') + '</td><td class="n">' + (p && w ? money(p / w) : '—') + '</td></tr>'; }).join('')
      + '</tbody></table></div>';
    box.innerHTML = h;
  }
  $('#kgWrap').addEventListener('change', function(ev){
    var t = ev.target; if (!t.matches('input')) return;
    var v = t.classList.contains('kg-txt') ? t.value.trim() : (t.value === '' ? null : +t.value);
    var lbl;
    mutate('trade', function(){
      var K = KGD();
      if (t.hasAttribute('data-kgp')){ K[t.getAttribute('data-kgp')] = v || 0; lbl = 'đổi ' + (t.getAttribute('data-kgp') === 'player' ? 'sức chứa bản thân' : 'số ô túi') + ' thành ' + v; }
      else if (t.hasAttribute('data-kgb')){ var b = K.balo[+t.getAttribute('data-kgb')]; if (b){ b[t.getAttribute('data-f')] = t.getAttribute('data-f') === 'kg' ? (v || 0) : v; lbl = 'sửa balo "' + b.ten + '"'; } }
      else if (t.hasAttribute('data-kgt')){ var tr = K.trunks[+t.getAttribute('data-kgt')]; if (tr){ tr[t.getAttribute('data-f')] = v || 0; lbl = 'đổi cốp ' + tr.ten + ' (' + t.getAttribute('data-f') + ' = ' + (v || 0) + ')'; } }
      else if (t.hasAttribute('data-kgi')){
        var n = t.getAttribute('data-kgi'), f = fold(n).trim(), hit = K.items.filter(function(x){ return fold(x.name).trim() === f; })[0];
        if (v == null){ K.items = K.items.filter(function(x){ return x !== hit; }); } else if (hit) hit.kg = v; else K.items.push({ name: n, kg: v });
        lbl = 'đặt cân nặng "' + n + '" = ' + (v == null ? 'trống' : v + ' kg');
      }
    }, function(){ return lbl || 'sửa cân nặng'; }).then(function(){ renderKg(); });
  });
  $('#kgWrap').addEventListener('click', function(ev){
    var b = ev.target.closest('[data-kgadd],[data-kgdel],[data-kgexp]'); if (!b) return;
    if (b.hasAttribute('data-kgexp')) return kgExport();
    if (b.hasAttribute('data-kgadd')) mutate('trade', function(){ KGD().balo.push({ id: uid(), ten: 'Balo mới', kg: 10 }); }, 'thêm balo').then(renderKg);
    else { var i = +b.getAttribute('data-i'), K = KGD(), x = K.balo[i]; if (x && confirm('Xoá "' + x.ten + '"?')) mutate('trade', function(){ KGD().balo.splice(i, 1); }, 'xoá balo "' + x.ten + '"').then(renderKg); }
  });
  function kgExport(){
    var K = KGD(), L = ['-- Onyx: cân nặng từ Staff Panel (ox_inventory dùng gram)', '-- server.cfg:', 'setr inventory:weight ' + Math.round((+K.player || 0) * 1000), 'setr inventory:slots ' + (+K.slots || 0), '', '-- data/items.lua: sửa weight của các item', '--[['];
    K.items.forEach(function(x){ var m = matByCode(x.name); L.push(("['" + (m ? m.code : x.name) + "']").padEnd(36) + ' = { weight = ' + Math.round((+x.kg || 0) * 1000) + ' }, -- ' + x.name); });
    L.push(']]', '', '-- data/vehicles.lua: trunk theo class { số ô, gram }', 'trunk = {');
    K.trunks.forEach(function(t){ L.push('\t[' + t.cls + '] = { ' + (+t.slots || 0) + ', ' + Math.round((+t.kg || 0) * 1000) + ' }, -- ' + t.ten); });
    L.push('}', '', '-- Balo (cộng thêm sức chứa)');
    K.balo.forEach(function(b){ L.push('-- ' + b.ten + ': +' + b.kg + ' kg'); });
    download('onyx-cannang-' + stamp() + '.lua', L.join('\n') + '\n', 'text/plain');
  }
  /* ---------- sơ đồ dòng tiền: tiền vào → vật phẩm → bán / chế tạo, và tiền thu hồi ---------- */
  var tradeMap = MindMap({
    box: '#mmT', bar: '#mmBarT', search: '#mmSearchT', key: 'trade1', startClosed: true,
    visible: function(){ return DB.trade && !$('#tab-trade').hidden && !$('#trMapWrap').hidden; },
    collapse: function(c){ TR().items.forEach(function(e){ c['te:' + e.id] = 1; }); c['g:cost'] = 1; },
    build: function(){
      var T = TR(), E = economy(), EVd = DB.events || {};
      var usedIn = function(name){ var r = []; benches().forEach(function(b){ b.items.forEach(function(it){ if (it.ingredients.some(function(g){ return itemKey(g.name) === itemKey(name); })) r.push(it.label); }); }); return r; };
      var KN = { sach: 'Thương mại sạch', ban: 'Thương mại bẩn', dn: 'Doanh nghiệp' };
      var inKids = ['sach', 'ban', 'dn'].map(function(k){
        var list = T.items.filter(function(e){ return e.kind === k; });
        return { key: 'ti:' + k, type: 'cat', cls: ' k-' + k, title: KN[k], sub: list.length + ' nguồn', fold: 1, find: KN[k], kids: list.length ? list.map(function(e){
          var a = analyze(e);
          return { key: 'te:' + e.id, type: 'bench', trId: e.id, cls: ' st-' + a.st + ' k-' + e.kind, title: e.ten, sub: (a.rev > 0 ? money(a.perH) + '/giờ · ' : '') + a.label, find: e.ten + ' ' + (e.job || ''),
            kids: e.outs.map(function(o, i){
              var u = usedIn(o.name);
              return { key: 'to:' + e.id + ':' + i, type: 'ing', trId: e.id, cls: (u.length ? '' : ' money-in') + ' k-' + e.kind, title: o.name + (+o.qty !== 1 ? ' ×' + num(+o.qty) : ''),
                sub: (+o.price ? money(o.price) + ' → bán' : 'chưa có giá') + (u.length ? ' · chế ' + u.slice(0, 2).join(', ') + (u.length > 2 ? '…' : '') : ''), kids: [], find: o.name };
            }) };
        }) : [{ key: 'ti:' + k + '>none', type: 'empty', title: 'Chưa có nguồn', kids: [] }] };
      });
      /* vật phẩm từ thương mại đi vào công thức */
      var flow = {}, flowKids = [];
      T.items.forEach(function(e){ e.outs.forEach(function(o){ var u = usedIn(o.name); if (u.length){ var key = itemKey(o.name); if (!flow[key]){ flow[key] = 1; flowKids.push({ key: 'tf:' + key, type: 'ing', cls: ' k-' + e.kind, title: o.name, sub: '→ ' + u.join(', '), kids: [], find: o.name + ' ' + u.join(' ') }); } } }); });
      /* tiền ra */
      var sinks = T.sinks.map(function(k){ var h = (+k.price || 0) * (+k.perH || 0) * (+k.nguoi || 0); return { key: 'ts:' + k.id, type: 'ing', skId: k.id, cls: ' money-out', title: k.ten, sub: +k.price ? '−' + money(h) + '/giờ' : 'chưa có giá', kids: [], find: k.ten }; });
      var costs = []; T.items.forEach(function(e){ var a = analyze(e); if (a.cost > 0) costs.push({ key: 'tc:' + e.id, type: 'ing', trId: e.id, cls: ' money-out', title: e.ten, sub: '−' + money(a.costH / a.share * (+e.nguoi || 0)) + '/giờ', kids: [], find: e.ten }); });
      var fees = []; benches().forEach(function(b){ b.items.forEach(function(it){ if (+it.fee > 0){ var r = Math.max(1, it.rate == null ? 100 : +it.rate); fees.push({ key: 'tr:' + it.id, type: 'ing', rcBench: b.id, rcId: it.id, cls: ' money-out', title: it.label, sub: money(it.fee) + '/lần · ' + r + '% → ~' + money(it.fee * 100 / r) + ' mỗi lần thành công', kids: [], find: it.label }); } }); });
      var boxes = (EVd.gachas || []).filter(function(g){ return g.cur === 'tien' && +g.price > 0; }).map(function(g){ return { key: 'tg:' + g.id, type: 'ing', gaId: g.id, cls: ' money-out', title: g.ten, sub: '−' + money(g.price * (+g.opens || 0)) + '/giờ', kids: [], find: g.ten }; });
      var none = function(k, t){ return [{ key: k + '>none', type: 'empty', title: t, kids: [] }]; };
      return { key: 'root', type: 'root', title: 'Dòng tiền Onyx', sub: 'Thu hồi ' + Math.round(E.rec) + '% / mục tiêu ' + T.cfg.recover + '%', kids: [
        { key: 'g:in', type: 'group', cls: ' money-in', title: 'Tiền vào', sub: '+' + money(E.inH) + '/giờ', fold: 1, kids: inKids },
        { key: 'g:item', type: 'group', title: 'Vật phẩm → Chế tạo', sub: flowKids.length + ' món đi vào công thức', fold: 1, kids: flowKids.length ? [{ key: 'gi:list', type: 'cat', title: 'Không bán, giữ lại chế', sub: flowKids.length + ' món', fold: 1, kids: flowKids }] : none('gi', 'Chưa món nào vừa kiếm được vừa dùng chế') },
        { key: 'g:out', type: 'group', cls: ' money-out', title: 'Tiền ra / thu hồi', sub: '−' + money(E.outH) + '/giờ', fold: 1, kids: [
          { key: 'g:sink', type: 'cat', title: 'Khoản thu hồi', sub: sinks.length + ' khoản', fold: 1, kids: sinks.length ? sinks : none('g:sink', 'Chưa có') },
          { key: 'g:cost', type: 'cat', title: 'Chi phí mỗi vòng', sub: costs.length + ' nguồn có chi', fold: 1, kids: costs.length ? costs : none('g:cost', 'Chưa nguồn nào có giá chi') },
          { key: 'g:fee', type: 'cat', title: 'Phí chế tạo', sub: fees.length + ' công thức', fold: 1, kids: fees.length ? fees : none('g:fee', 'Chưa có công thức thu phí') },
          { key: 'g:box', type: 'cat', title: 'Lootbox tiền game', sub: boxes.length + ' hòm', fold: 1, kids: boxes.length ? boxes : none('g:box', 'Chưa có') }
        ] }
      ] };
    },
    click: function(n){
      var T = TR();
      if (n.trId){ var it = T.items.filter(function(x){ return x.id === n.trId; })[0]; if (it) return openTr(clone(it)); }
      if (n.skId){ var k = T.sinks.filter(function(x){ return x.id === n.skId; })[0]; if (k) return openSk(k); }
      if (n.gaId){ var g = EV().gachas.filter(function(x){ return x.id === n.gaId; })[0]; if (g) return openGa(clone(g)); }
      if (n.rcId){ var b = findBench(n.rcBench), r = b && b.items.filter(function(x){ return x.id === n.rcId; })[0]; if (r){ curBench = b.id; renderBenches(); return openRecipe(r); } }
    }
  });
  $('#trSeg').addEventListener('click', function(e){ var b = e.target.closest('[data-k]'); if (!b) return; trKind = b.getAttribute('data-k'); renderTrade(); });
  ['cfBase', 'cfMul', 'cfRec', 'cfBill'].forEach(function(id, i){
    $('#' + id).addEventListener('change', function(){
      var v = +this.value; if (!(v >= 0)) return;
      var key = ['base', 'mul', 'recover', 'bill'][i], lbl = ['mức chuẩn nghề sạch', 'hệ số nghề bẩn', 'thu hồi mục tiêu', 'thuế hoá đơn doanh nghiệp (%)'][i];
      mutate('trade', function(){ TR().cfg[key] = v; }, 'đổi ' + lbl + ' thành ' + v.toLocaleString('vi-VN'));
    });
  });

  /* ---------- sửa nguồn tiền ---------- */
  var trModal = $('#trModal'), trForm = $('#trForm'), trId = null;
  function trRow(boxId, r){
    var d = doc.createElement('div'); d.className = 'sp-ing';
    d.innerHTML = '<input class="sp-in" placeholder="Tên" value="' + esc(r ? r.name : '') + '">'
      + '<input class="sp-in" type="number" min="0" step="any" placeholder="Giá $" value="' + esc(r && +r.price ? r.price : '') + '">'
      + '<input class="sp-in" type="number" min="0" step="any" placeholder="Số lượng" value="' + esc(r ? r.qty : 1) + '">'
      + '<button class="sp-ic del" type="button" aria-label="Bỏ dòng">×</button>';
    $('button', d).addEventListener('click', function(){ d.remove(); liveAn(); });
    $$('input', d).forEach(function(i){ i.addEventListener('input', liveAn); });
    $('#' + boxId).appendChild(d);
    hookWhere(d, function(){ var t = trForm.ten.value.trim(); return boxId === 'trOuts' ? 'Thương mại: ' + t : 'Chi phí của: ' + t; });
  }
  $$('[data-addrow]').forEach(function(b){ b.addEventListener('click', function(){ trRow(b.getAttribute('data-addrow')); }); });
  function readRows(boxId){ return $$('#' + boxId + ' .sp-ing').map(function(r){ var i = $$('input', r); return { name: i[0].value.trim(), price: +i[1].value || 0, qty: +i[2].value || 0 }; }).filter(function(x){ return x.name; }); }
  function readTr(){
    return { ten: trForm.ten.value.trim(), kind: trForm.kind.value, src: trForm.src.value, sec: +trForm.sec.value || 1, over: +trForm.over.value || 0, cd: +trForm.cd.value || 0,
      share: Math.max(1, +trForm.share.value || 1), nguoi: +trForm.nguoi.value || 0, heso: +trForm.heso.value || 1, note: trForm.note.value.trim(), outs: readRows('trOuts'), costs: readRows('trCosts') };
  }
  function liveAn(){
    var a = analyze(readTr());
    $('#trAn').innerHTML = '<div class="tr-top"><span class="big">' + (a.rev > 0 ? money(a.perH) : '—') + '</span><span>/ giờ / người</span><span class="chip ' + a.st + '">' + a.label + '</span><b>' + a.verdict + '</b>'
      + (a.rev > 0 ? '<span>' + (a.dev > 0 ? '+' : '') + a.dev + '% so với chuẩn ' + money(a.target) + '</span>' : '') + '</div>'
      + (a.why.length ? '<h5>Vì sao</h5><ul>' + a.why.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul>' : '')
      + '<h5>Đề xuất</h5><ul>' + a.fix.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul>';
  }
  ['ten', 'kind', 'src', 'sec', 'over', 'cd', 'share', 'nguoi', 'heso'].forEach(function(n){ trForm[n].addEventListener('input', liveAn); });
  function openTr(e){
    trId = e ? e.id : null;
    $('#trTitle').textContent = e ? 'Sửa nguồn tiền' : 'Nguồn tiền mới';
    e = e || { ten: '', kind: trKind === 'sink' ? 'sach' : trKind, src: trKind === 'dn' ? 'nguoi-choi' : 'he-thong', sec: 60, over: 10, cd: 0, share: 1, nguoi: 5, note: '', outs: [{ name: '', price: 0, qty: 1 }], costs: [] };
    ['ten', 'kind', 'src', 'sec', 'over', 'cd', 'share', 'nguoi', 'heso', 'note'].forEach(function(n){ trForm[n].value = e[n] == null ? (n === 'heso' ? 1 : '') : e[n]; });
    $('#trOuts').innerHTML = ''; $('#trCosts').innerHTML = '';
    e.outs.forEach(function(r){ trRow('trOuts', r); }); e.costs.forEach(function(r){ trRow('trCosts', r); });
    $('#trDel').hidden = !trId; liveAn(); openModal(trModal);
  }
  trForm.addEventListener('submit', function(ev){
    ev.preventDefault();
    var d = readTr(); if (!d.ten) return; d.by = ME; d.at = Date.now();
    var id = trId, a = analyze(d);
    mutate('trade', function(){ var T = TR(); if (id){ T.items.forEach(function(x, i){ if (x.id === id){ d.id = id; T.items[i] = d; } }); } else { d.id = uid(); T.items.push(d); } },
      (id ? 'sửa' : 'thêm') + ' nguồn tiền "' + d.ten + '"' + (a.rev > 0 ? ' (' + money(a.perH) + '/giờ, ' + a.label.toLowerCase() + ')' : ''));
    trKind = d.kind; closeModal(trModal);
  });
  $('#trDel').addEventListener('click', function(){
    var id = trId, e = TR().items.filter(function(x){ return x.id === id; })[0]; if (!e || !confirm('Xoá nguồn "' + e.ten + '"?')) return;
    mutate('trade', function(){ var T = TR(); T.items = T.items.filter(function(x){ return x.id !== id; }); }, 'xoá nguồn tiền "' + e.ten + '"'); closeModal(trModal);
  });

  /* ---------- thu hồi tiền ---------- */
  var skModal = $('#skModal'), skForm = $('#skForm'), skId = null;
  function openSk(k){
    skId = k ? k.id : null; $('#skTitle').textContent = k ? 'Sửa khoản thu hồi' : 'Khoản thu hồi mới';
    k = k || { ten: '', price: '', perH: 1, nguoi: 10, note: '' };
    ['ten', 'price', 'perH', 'nguoi', 'note'].forEach(function(n){ skForm[n].value = k[n] == null ? '' : (n === 'price' && !+k[n] ? '' : k[n]); });
    $('#skDel').hidden = !skId; openModal(skModal);
  }
  skForm.addEventListener('submit', function(ev){
    ev.preventDefault();
    var d = { ten: skForm.ten.value.trim(), price: +skForm.price.value || 0, perH: +skForm.perH.value || 0, nguoi: +skForm.nguoi.value || 0, note: skForm.note.value.trim(), by: ME, at: Date.now() };
    if (!d.ten) return; var id = skId;
    mutate('trade', function(){ var T = TR(); if (id){ T.sinks.forEach(function(x, i){ if (x.id === id){ d.id = id; T.sinks[i] = d; } }); } else { d.id = uid(); T.sinks.push(d); } }, (id ? 'sửa' : 'thêm') + ' khoản thu hồi "' + d.ten + '"');
    closeModal(skModal);
  });
  $('#skDel').addEventListener('click', function(){
    var id = skId, k = TR().sinks.filter(function(x){ return x.id === id; })[0]; if (!k || !confirm('Xoá khoản "' + k.ten + '"?')) return;
    mutate('trade', function(){ var T = TR(); T.sinks = T.sinks.filter(function(x){ return x.id !== id; }); }, 'xoá khoản thu hồi "' + k.ten + '"'); closeModal(skModal);
  });
  $('#trList').addEventListener('click', function(e){
    var r = e.target.closest('tr.row'); if (!r) return;
    var T = TR();
    if (r.hasAttribute('data-sk')){ var k = T.sinks.filter(function(x){ return x.id === r.getAttribute('data-sk'); })[0]; if (k) openSk(k); return; }
    var it = T.items.filter(function(x){ return x.id === r.getAttribute('data-tr'); })[0]; if (it) openTr(clone(it));
  });
  $('#trAdd').addEventListener('click', function(){ if (trKind === 'sink') openSk(null); else openTr(null); });

  /* ================= SỰ KIỆN: GACHA + DONATE ================= */
  var evKind = 'battlepass', pvpKind = 'chiemdong', PVPT = ['chiemdong', 'airdrop', 'cuopco', 'audition'];
  function EV(){ var e = DB.events || (DB.events = clone(DEFAULTS.events)); e.gachas = e.gachas || []; e.packs = e.packs || []; if (!e.acts) e.acts = clone(DEFAULTS.events.acts); return e; }
  var ACT_NAME = { airdrop: 'Airdrop', cuopco: 'Cướp cờ', audition: 'Audition', chiemdong: 'Chiếm đóng', battlepass: 'Battle pass', diemdanh: 'Điểm danh tháng' };
  var GA_NAME = { donate: 'Đồ donate', skin: 'Skin / trang trí', nl: 'Nguyên liệu', xe: 'Xe' };
  function actAn(a){
    var base = +((DB.trade && DB.trade.cfg && DB.trade.cfg.base) || 15000), total = 0, noVal = !a.rewards.length, why = [], fix = [];
    a.rewards.forEach(function(r){ total += (+r.qty || 0) * (+r.value || 0); if (!(+r.value > 0)) noVal = true; });
    var win = Math.max(1, +a.winners || 1), per = total / win, hrs = per / base, day = total * (+a.perDay || 0), st, label;
    var days = +a.perDay > 0 && +a.perDay < 1 ? 1 / +a.perDay : 1, hd = hrs / days, cash = 0;
    a.rewards.forEach(function(r){ if (/tiền|\$|quỹ/i.test(r.name)) cash += (+r.qty || 0) * (+r.value || 0); });
    var cashPct = total > 0 ? Math.round(cash / total * 100) : null;
    if (total <= 0){ st = 'na'; label = 'Chưa nhập giá trị'; fix.push('Nhập giá trị quy ra $ cho từng phần thưởng (giá bán chợ hoặc giá trị ước tính).'); return { total: total, per: per, hrs: hrs, day: day, days: days, st: st, label: label, why: why, fix: fix }; }
    if (hd > 6){ st = 'bad'; label = 'Quá cao'; } else if (hd > 3){ st = 'warn'; label = 'Cao'; } else if (hd >= .5){ st = 'ok'; label = 'Ổn'; } else { st = 'low'; label = 'Thấp'; }
    why.push('Mỗi lần trao tổng <b>' + money(total) + '</b>' + (win > 1 ? ', chia ' + win + ' người → mỗi người <b>' + money(per) + '</b>' : '') + '.');
    why.push('Bằng khoảng <b>' + (Math.round(hrs * 10) / 10).toLocaleString('vi-VN') + ' giờ</b> làm nghề sạch ở mức chuẩn ' + money(base) + '/giờ.');
    if (days > 1) why.push('Trao ' + Math.round(days) + ' ngày một lần → tính ra <b>' + (Math.round(hd * 10) / 10).toLocaleString('vi-VN') + ' giờ làm nghề / ngày</b> (mức hợp lý 0,5–3).');
    else if (+a.perDay) why.push('Mở ' + num(+a.perDay) + ' lần/ngày → mỗi ngày đưa ra khoảng <b>' + money(day) + '</b> giá trị.');
    if (cashPct != null) why.push('Tiền mặt chiếm <b>' + cashPct + '%</b> giá trị thưởng' + (cashPct > 30 ? ' — cao: tiền vào thẳng túi, không quay về server.' : '. Phần còn lại là rương / đá / bộ phận → người chơi phải trả phí chế tạo, tiền quay về server.'));
    if (+a.players && +a.winners) why.push('Tỉ lệ thắng ~' + Math.round(Math.min(1, win / +a.players) * 100) + '% (' + win + '/' + a.players + ' người).');
    if (noVal) why.push('Có phần thưởng chưa nhập giá trị — kết quả đang thấp hơn thực tế.');
    if (cashPct > 30) fix.push('Đổi bớt tiền mặt thành rương / đá / bộ phận vũ khí để giữ vòng tuần hoàn.');
    if (st === 'bad' || st === 'warn'){ fix.push('Giảm phần thưởng khoảng ' + Math.round((1 - 3 / hd) * 100) + '% để về mức ~3 giờ làm nghề / ngày.'); fix.push('Hoặc đổi một phần thưởng thành nguyên liệu Chế tạo / hòm lootbox thay vì đồ bán được tiền ngay.'); fix.push('Hoặc giảm số lần mở mỗi ngày.'); }
    else if (st === 'low'){ fix.push('Thưởng chưa tới 30 phút làm nghề — người chơi ít lý do tham gia. Tăng phần thưởng hoặc thêm món hiếm.'); }
    else fix.push('Giữ nguyên. Sự kiện có rủi ro / cạnh tranh nên thưởng 0,5–3 giờ làm nghề là hợp lý.');
    return { total: total, per: per, hrs: hrs, day: day, days: days, cashPct: cashPct, st: st, label: label, why: why, fix: fix };
  }
  var unit = function(g){ return g.cur === 'tien' ? '$' : (g.cur === 'coin' ? ' Onyx Coins' : ' vé'); };
  var fmtU = function(n, g){ return (Math.round((n || 0) * 100) / 100).toLocaleString('vi-VN') + unit(g); };
  function gachaAn(g){
    var sum = 0, ev = 0, rare = null, price = +g.price || 0, why = [], fix = [], st = 'ok', label = 'Ổn';
    g.prizes.forEach(function(p){ var r = +p.rate || 0; sum += r; ev += r / 100 * (+p.value || 0); if (r > 0 && (!rare || r < +rare.rate)) rare = p; });
    var rtp = price ? ev / price : 0;
    if (!g.prizes.length || !price){ st = 'na'; label = 'Chưa đủ số liệu'; fix.push('Nhập giá mở và giải thưởng để tính.'); return { sum: sum, ev: ev, rtp: rtp, rare: rare, st: st, label: label, why: why, fix: fix }; }
    if (!(ev > 0) && Math.abs(sum - 100) <= .01){ st = 'na'; label = 'Tỉ lệ đúng · chưa nhập giá trị giải'; if (rare) why.push('Món hiếm nhất "' + esc(rare.name) + '" (' + num(+rare.rate) + '%): trung bình mở <b>' + num(Math.round(100 / +rare.rate)) + ' lần</b> mới ra.'); fix.push('Nhập giá trị từng giải (quy ra $) để tính % trả lại.'); return { sum: sum, ev: ev, rtp: rtp, rare: rare, st: st, label: label, why: why, fix: fix }; }
    if (Math.abs(sum - 100) > .01){ st = 'warn'; label = 'Tỉ lệ sai'; why.push('Tổng tỉ lệ đang là <b>' + num(sum) + '%</b>, phải đúng 100%.'); fix.push((sum > 100 ? 'Giảm' : 'Tăng') + ' tổng tỉ lệ ' + num(Math.abs(100 - sum)) + '% (thường chỉnh ở giải phổ biến nhất).'); }
    why.push('Mỗi lần mở trả lại trung bình <b>' + fmtU(ev, g) + '</b> trên giá ' + fmtU(price, g) + ' → người chơi nhận lại <b>' + Math.round(rtp * 100) + '%</b>.');
    if (rare) why.push('Món hiếm nhất "' + esc(rare.name) + '" (' + num(+rare.rate) + '%): trung bình mở <b>' + num(Math.round(100 / +rare.rate)) + ' lần</b>, tốn khoảng <b>' + fmtU(price * 100 / +rare.rate, g) + '</b> mới ra.');
    if (st !== 'warn'){
      if (rtp > 1){ st = 'bad'; label = 'Lỗ cho server';
        why.push(g.cur === 'tien' ? 'Mở càng nhiều càng lời → hòm này <b>in thêm tiền</b> thay vì thu hồi.' : 'Giá trị trả ra cao hơn giá mở, người chơi luôn có lời.');
        fix.push('Tăng giá mở lên ít nhất ' + fmtU(ev / .85, g) + ' (để trả lại ~85%), hoặc giảm tỉ lệ các giải giá trị cao.'); }
      else if (rtp >= .5){ st = 'ok'; label = 'Ổn';
        if (g.cur === 'tien') why.push('Mỗi lần mở server thu hồi lại khoảng ' + fmtU(price - ev, g) + ' tiền (phần giá trị không trả lại).');
        fix.push('Giữ nguyên. Theo dõi giá chợ của các giải sau khi mở.'); }
      else if (rtp >= .3){ st = 'warn'; label = 'Hơi lỗ cho người chơi'; fix.push('Người chơi nhận lại dưới 50% — vẫn được nếu hòm có món hiếm hấp dẫn. Nếu ít người mở, tăng tỉ lệ giải giữa hoặc giảm giá còn ~' + fmtU(ev / .6, g) + '.'); }
      else { st = 'low'; label = 'Quá lỗ, ít người mở'; fix.push('Giảm giá mở còn khoảng ' + fmtU(ev / .6, g) + ' hoặc tăng giá trị giải để người chơi nhận lại 50–85%.'); }
      if (rare && +rare.rate < .1) fix.push('Món hiếm dưới 0,1% rất khó ra — cân nhắc thêm cơ chế bảo hiểm (mở đủ N lần chắc chắn ra).');
    }
    return { sum: sum, ev: ev, rtp: rtp, rare: rare, st: st, label: label, why: why, fix: fix };
  }
  var IMPACT = { cos: ['Chỉ ngoại hình', 'ok'], light: ['Lợi thế nhẹ', 'warn'], strong: ['Pay-to-win', 'bad'] };
  function renderEvents(){
    if (!DB.events) return;
    var E = EV(), cnt = { battlepass: 0, diemdanh: 0, lootbox: E.gachas.length };
    E.acts.forEach(function(a){ cnt[a.type] = (cnt[a.type] || 0) + 1; });
    $$('#evSeg button').forEach(function(b){ var k = b.getAttribute('data-k'); b.setAttribute('aria-selected', k === evKind); b.style.setProperty('--cc', ccOf(k)); $('i', b).textContent = cnt[k] || 0; });
    /* donate (tab riêng) */
    $('#dnList').innerHTML = E.packs.length ? '<table><thead><tr><th>Gói</th><th>Loại</th><th class="n">Giá</th><th>Nội dung</th><th>Ảnh hưởng</th></tr></thead><tbody>' + E.packs.map(function(p){
      var im = IMPACT[p.impact] || IMPACT.cos;
      return '<tr class="row cc" style="--cc:' + ccOf(p.kind) + '" data-pk="' + esc(p.id) + '"><td><b>' + esc(p.ten) + '</b>' + (p.note ? '<small>' + esc(p.note) + '</small>' : '') + '</td><td><span class="tag" style="--cc:' + ccOf(p.kind) + '">' + esc(p.kind || '') + '</span></td><td class="n">' + (+p.price ? (+p.price).toLocaleString('vi-VN') + 'đ' : (p.kind === 'Quy định' ? '—' : /miễn phí/i.test(p.content || '') ? '<span class="chip ok">Miễn phí</span>' : '<span class="chip na">Nhập giá</span>')) + '</td>'
        + '<td><small style="white-space:pre-wrap">' + esc(p.content || '') + '</small></td><td><span class="chip ' + im[1] + '">' + im[0] + '</span>' + (p.impact === 'strong' ? '<small class="warnline">Người không donate khó bắt kịp — dễ mất người chơi</small>' : '') + '</td></tr>';
    }).join('') + '</tbody></table>' : '<p class="sp-empty" style="padding:16px">Chưa có gói donate nào. Bấm + Thêm gói.</p>';
    var box = $('#evList');
    if (evKind === 'lootbox'){
      box.innerHTML = E.gachas.length ? '<table><thead><tr><th>Lootbox</th><th>Loại</th><th class="n">Giá mở</th><th class="n">Giải</th><th class="n">Trả lại</th><th>Món hiếm nhất</th><th>Đánh giá</th></tr></thead><tbody>' + E.gachas.map(function(g){
        var a = gachaAn(g);
        return '<tr class="row cc" style="--cc:' + ccOf(g.type) + '" data-ga="' + esc(g.id) + '"><td><b>' + esc(g.ten) + '</b><small>' + ({ tien: 'Tiền trong game', coin: 'Onyx Coins', item: 'Vật phẩm / chế tạo' })[g.cur] + (g.cur === 'tien' && +g.opens ? ' · thu hồi ~' + money((+g.price || 0) * (+g.opens || 0)) + '/giờ' : '') + '</small></td>'
          + '<td>' + (GA_NAME[g.type] || '') + '</td><td class="n">' + (+g.price ? fmtU(+g.price, g) : '—') + '</td><td class="n">' + g.prizes.length + (Math.abs(a.sum - 100) > .01 && g.prizes.length ? '<small class="warnline">tổng ' + num(a.sum) + '%</small>' : '') + '</td>'
          + '<td class="n"><b>' + (a.st === 'na' ? '—' : Math.round(a.rtp * 100) + '%') + '</b></td>'
          + '<td>' + (a.rare ? '<span class="rar" style="--cc:' + rarity(a.rare.rate)[1] + '">' + rarity(a.rare.rate)[0] + '</span> ' + esc(a.rare.name) + '<small>' + num(+a.rare.rate) + '% · ~' + num(Math.round(100 / +a.rare.rate)) + ' lần mở</small>' : '—') + '</td>'
          + '<td><span class="chip ' + a.st + '">' + a.label + '</span></td></tr>';
      }).join('') + '</tbody></table>' : '<p class="sp-empty" style="padding:16px">Chưa có lootbox nào. Bấm + Thêm (chọn loại: đồ donate, nguyên liệu, xe).</p>';
      renderPvp(); return;
    }
    box.innerHTML = actTable(E.acts.filter(function(a){ return a.type === evKind; }));
    renderPvp();
  }
  function actTable(list){
    return list.length ? '<table><thead><tr><th>Sự kiện</th><th>Lịch</th><th class="n">Lần / ngày</th><th class="n">Thưởng / lần</th><th class="n">Mỗi người thắng</th><th class="n">= giờ làm nghề</th><th>Đánh giá</th></tr></thead><tbody>' + list.map(function(a){
      var x = actAn(a);
      return '<tr class="row cc" style="--cc:' + ccOf(a.type) + '" data-at="' + esc(a.id) + '"><td><b>' + esc(a.ten) + '</b><small>' + (a.rewards || []).map(function(r){ return esc(r.name) + (+r.qty > 1 ? ' ×' + r.qty : ''); }).join(', ') + '</small></td>'
        + '<td>' + (a.lich ? esc(a.lich) : '<span class="chip na">Chưa có lịch</span>') + '</td><td class="n">' + (+a.perDay ? (+a.perDay < 1 ? '1 lần / ' + Math.round(1 / +a.perDay) + ' ngày' : num(+a.perDay)) : '—') + '</td>'
        + '<td class="n">' + (x.total ? money(x.total) : '—') + '</td><td class="n"><b>' + (x.total ? money(x.per) : '—') + '</b></td>'
        + '<td class="n">' + (x.total ? (Math.round(x.hrs * 10) / 10).toLocaleString('vi-VN') + ' giờ' + (x.days > 1 ? '<small>~' + (Math.round(x.hrs / x.days * 10) / 10).toLocaleString('vi-VN') + ' giờ / ngày</small>' : '') : '—') + '</td><td><span class="chip ' + x.st + '">' + x.label + '</span>' + (x.cashPct != null ? '<small>tiền mặt ' + x.cashPct + '%</small>' : '') + '</td></tr>';
    }).join('') + '</tbody></table>' : '<p class="sp-empty" style="padding:16px">Chưa có sự kiện nào trong mục này. Bấm + Thêm.</p>';
  }
  function renderPvp(){
    var E = EV(), cnt = {}; E.acts.forEach(function(a){ cnt[a.type] = (cnt[a.type] || 0) + 1; });
    $$('#pvpSeg button').forEach(function(b){ var k = b.getAttribute('data-k'); b.setAttribute('aria-selected', k === pvpKind); b.style.setProperty('--cc', ccOf(k)); $('i', b).textContent = cnt[k] || 0; });
    $('#cntPvp').textContent = PVPT.reduce(function(n, k){ return n + (cnt[k] || 0); }, 0);
    $('#pvpList').innerHTML = actTable(E.acts.filter(function(a){ return a.type === pvpKind; }));
  }
  $('#pvpSeg').addEventListener('click', function(e){ var b = e.target.closest('[data-k]'); if (!b) return; pvpKind = b.getAttribute('data-k'); renderPvp(); });
  $('#pvpAdd').addEventListener('click', function(){ openAt(null, pvpKind); });
  $('#pvpList').addEventListener('click', function(e){ var r = e.target.closest('tr.row[data-at]'); if (!r) return; var a = EV().acts.filter(function(x){ return x.id === r.getAttribute('data-at'); })[0]; if (a) openAt(clone(a)); });
  $('#evSeg').addEventListener('click', function(e){ var b = e.target.closest('[data-k]'); if (!b) return; evKind = b.getAttribute('data-k'); renderEvents(); });

  var gaModal = $('#gaModal'), gaForm = $('#gaForm'), gaId = null;
  function gaRow(p){
    var d = doc.createElement('div'); d.className = 'sp-ing';
    d.innerHTML = '<input class="sp-in" list="matList" placeholder="Giải thưởng" value="' + esc(p ? p.name : '') + '">'
      + '<input class="sp-in" type="number" min="0" step="any" placeholder="Tỉ lệ %" value="' + esc(p && p.rate !== '' ? p.rate : '') + '">'
      + '<input class="sp-in" type="number" min="0" step="any" placeholder="Giá trị" value="' + esc(p && +p.value ? p.value : '') + '">'
      + '<button class="sp-ic del" type="button" aria-label="Bỏ giải">×</button>';
    $('button', d).addEventListener('click', function(){ d.remove(); gaLive(); });
    $$('input', d).forEach(function(i){ i.addEventListener('input', gaLive); });
    $('#gaPrizes').appendChild(d);
    hookWhere(d, function(){ return 'Lootbox: ' + gaForm.ten.value.trim(); });
  }
  $('#gaAddPrize').addEventListener('click', function(){ gaRow(); });
  function readGa(){
    return { ten: gaForm.ten.value.trim(), type: gaForm.type.value, price: +gaForm.price.value || 0, cur: gaForm.cur.value, opens: +gaForm.opens.value || 0, note: gaForm.note.value.trim(),
      prizes: $$('#gaPrizes .sp-ing').map(function(r){ var i = $$('input', r); return { name: i[0].value.trim(), rate: +i[1].value || 0, value: +i[2].value || 0 }; }).filter(function(p){ return p.name; }) };
  }
  function gaLive(){
    var g = readGa(), a = gachaAn(g);
    $('#gaAn').innerHTML = '<div class="tr-top"><span class="big">' + (a.st === 'na' ? '—' : Math.round(a.rtp * 100) + '%') + '</span><span>trả lại cho người chơi</span><span class="chip ' + a.st + '">' + a.label + '</span><span>Tổng tỉ lệ: ' + num(a.sum) + '%</span></div>'
      + (a.why.length ? '<h5>Vì sao</h5><ul>' + a.why.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul>' : '')
      + '<h5>Đề xuất</h5><ul>' + a.fix.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ul>';
  }
  ['price', 'cur', 'opens'].forEach(function(n){ gaForm[n].addEventListener('input', gaLive); });
  function openGa(g){
    gaId = g ? g.id : null; $('#gaTitle').textContent = g ? 'Sửa hòm gacha' : 'Hòm gacha mới';
    g = g || { ten: '', type: 'nl', price: '', cur: 'tien', opens: '', note: '', prizes: [{ name: '', rate: '', value: '' }] };
    ['ten', 'type', 'price', 'cur', 'opens', 'note'].forEach(function(n){ gaForm[n].value = g[n] == null ? '' : g[n]; });
    $('#gaPrizes').innerHTML = ''; g.prizes.forEach(gaRow);
    $('#gaDel').hidden = !gaId; gaLive(); openModal(gaModal);
  }
  gaForm.addEventListener('submit', function(ev){
    ev.preventDefault(); var d = readGa(); if (!d.ten) return; d.by = ME; d.at = Date.now(); var id = gaId, a = gachaAn(d);
    mutate('events', function(){ var E = EV(); if (id){ E.gachas.forEach(function(x, i){ if (x.id === id){ d.id = id; E.gachas[i] = d; } }); } else { d.id = uid(); E.gachas.push(d); } },
      (id ? 'sửa' : 'thêm') + ' lootbox "' + d.ten + '"' + (a.st !== 'na' ? ' (trả lại ' + Math.round(a.rtp * 100) + '%)' : ''));
    evKind = 'lootbox'; closeModal(gaModal);
  });
  $('#gaDel').addEventListener('click', function(){
    var id = gaId, g = EV().gachas.filter(function(x){ return x.id === id; })[0]; if (!g || !confirm('Xoá hòm "' + g.ten + '"?')) return;
    mutate('events', function(){ var E = EV(); E.gachas = E.gachas.filter(function(x){ return x.id !== id; }); }, 'xoá gacha "' + g.ten + '"'); closeModal(gaModal);
  });

  var dnModal = $('#dnModal'), dnForm = $('#dnForm'), dnId = null;
  function openDn(p){
    dnId = p ? p.id : null; $('#dnTitle').textContent = p ? 'Sửa gói donate' : 'Gói donate mới';
    p = p || { ten: '', price: '', kind: 'Trang phục', impact: 'cos', content: '', note: '' };
    ['ten', 'price', 'kind', 'impact', 'content', 'note'].forEach(function(n){ dnForm[n].value = p[n] == null ? '' : p[n]; });
    $('#dnDel').hidden = !dnId; openModal(dnModal);
  }
  dnForm.addEventListener('submit', function(ev){
    ev.preventDefault();
    var d = { ten: dnForm.ten.value.trim(), price: +dnForm.price.value || 0, kind: dnForm.kind.value, impact: dnForm.impact.value, content: dnForm.content.value.trim(), note: dnForm.note.value.trim(), by: ME, at: Date.now() };
    if (!d.ten) return; var id = dnId;
    mutate('events', function(){ var E = EV(); if (id){ E.packs.forEach(function(x, i){ if (x.id === id){ d.id = id; E.packs[i] = d; } }); } else { d.id = uid(); E.packs.push(d); } }, (id ? 'sửa' : 'thêm') + ' gói donate "' + d.ten + '"');
    closeModal(dnModal);
  });
  $('#dnDel').addEventListener('click', function(){
    var id = dnId, p = EV().packs.filter(function(x){ return x.id === id; })[0]; if (!p || !confirm('Xoá gói "' + p.ten + '"?')) return;
    mutate('events', function(){ var E = EV(); E.packs = E.packs.filter(function(x){ return x.id !== id; }); }, 'xoá gói donate "' + p.ten + '"'); closeModal(dnModal);
  });
  $('#evList').addEventListener('click', function(e){
    var r = e.target.closest('tr.row'); if (!r) return; var E = EV();
    if (r.hasAttribute('data-at')){ var a = E.acts.filter(function(x){ return x.id === r.getAttribute('data-at'); })[0]; if (a) openAt(clone(a)); return; }
    var g = E.gachas.filter(function(x){ return x.id === r.getAttribute('data-ga'); })[0]; if (g) openGa(clone(g));
  });
  $('#dnList').addEventListener('click', function(e){
    var r = e.target.closest('tr.row'); if (!r) return; var p = EV().packs.filter(function(x){ return x.id === r.getAttribute('data-pk'); })[0]; if (p) openDn(p);
  });
  $('#evAdd').addEventListener('click', function(){ if (evKind === 'lootbox') openGa(null); else openAt(null, evKind); });
  $('#dnAdd').addEventListener('click', function(){ openDn(null); });

  /* ---------- sự kiện Airdrop / Cướp cờ / Audition ---------- */
  var atModal = $('#atModal'), atForm = $('#atForm'), atId = null;
  function atRow(r){
    var d = doc.createElement('div'); d.className = 'sp-ing';
    d.innerHTML = '<input class="sp-in" list="matList" placeholder="Phần thưởng" value="' + esc(r ? r.name : '') + '">'
      + '<input class="sp-in" type="number" min="0" step="any" placeholder="Số lượng" value="' + esc(r ? r.qty : 1) + '">'
      + '<input class="sp-in" type="number" min="0" step="any" placeholder="Giá trị $" value="' + esc(r && +r.value ? r.value : '') + '">'
      + '<button class="sp-ic del" type="button" aria-label="Bỏ phần thưởng">×</button>';
    $('button', d).addEventListener('click', function(){ d.remove(); atLive(); });
    $$('input', d).forEach(function(i){ i.addEventListener('input', atLive); });
    $('#atRw').appendChild(d);
    hookWhere(d, function(){ return 'Sự kiện: ' + atForm.ten.value.trim(); });
  }
  $('#atAddRw').addEventListener('click', function(){ atRow(); });
  function readAt(){
    return { ten: atForm.ten.value.trim(), type: atForm.type.value, lich: atForm.lich.value.trim(), perDay: +atForm.perDay.value || 0, players: +atForm.players.value || 0, winners: +atForm.winners.value || 0, note: atForm.note.value.trim(),
      rewards: $$('#atRw .sp-ing').map(function(r){ var i = $$('input', r); return { name: i[0].value.trim(), qty: +i[1].value || 0, value: +i[2].value || 0 }; }).filter(function(x){ return x.name; }) };
  }
  function atLive(){
    var x = actAn(readAt());
    $('#atAn').innerHTML = '<div class="tr-top"><span class="big">' + (x.total ? money(x.per) : '—') + '</span><span>mỗi người thắng</span><span class="chip ' + x.st + '">' + x.label + '</span>' + (x.total ? '<span>≈ ' + (Math.round(x.hrs * 10) / 10).toLocaleString('vi-VN') + ' giờ làm nghề sạch</span>' : '') + '</div>'
      + (x.why.length ? '<h5>Vì sao</h5><ul>' + x.why.map(function(w){ return '<li>' + w + '</li>'; }).join('') + '</ul>' : '')
      + '<h5>Đề xuất</h5><ul>' + x.fix.map(function(w){ return '<li>' + w + '</li>'; }).join('') + '</ul>';
  }
  ['perDay', 'players', 'winners'].forEach(function(n){ atForm[n].addEventListener('input', atLive); });
  function openAt(a, kind){
    atId = a ? a.id : null; $('#atTitle').textContent = a ? 'Sửa sự kiện' : 'Sự kiện mới'; kind = kind || evKind;
    a = a || { ten: ACT_NAME[kind] || '', type: kind, lich: '', perDay: '', players: '', winners: 1, note: '', rewards: [{ name: '', qty: 1, value: '' }] };
    ['ten', 'type', 'lich', 'perDay', 'players', 'winners', 'note'].forEach(function(n){ atForm[n].value = a[n] == null || a[n] === 0 && n !== 'winners' ? '' : a[n]; });
    $('#atRw').innerHTML = ''; a.rewards.forEach(atRow);
    $('#atDel').hidden = !atId; atLive(); openModal(atModal);
  }
  atForm.addEventListener('submit', function(ev){
    ev.preventDefault(); var d = readAt(); if (!d.ten) return; d.by = ME; d.at = Date.now(); var id = atId, x = actAn(d);
    mutate('events', function(){ var E = EV(); if (id){ E.acts.forEach(function(y, i){ if (y.id === id){ d.id = id; E.acts[i] = d; } }); } else { d.id = uid(); E.acts.push(d); } },
      (id ? 'sửa' : 'thêm') + ' sự kiện "' + d.ten + '"' + (x.total ? ' (mỗi người thắng ' + money(x.per) + ')' : ''));
    if (PVPT.indexOf(d.type) > -1) pvpKind = d.type; else evKind = d.type; closeModal(atModal);
  });
  $('#atDel').addEventListener('click', function(){
    var id = atId, a = EV().acts.filter(function(x){ return x.id === id; })[0]; if (!a || !confirm('Xoá sự kiện "' + a.ten + '"?')) return;
    mutate('events', function(){ var E = EV(); E.acts = E.acts.filter(function(x){ return x.id !== id; }); }, 'xoá sự kiện "' + a.ten + '"'); closeModal(atModal);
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
    var d = { name: memForm.mname.value.trim(), role: memForm.role.value.trim(), dc: memForm.dc.value.trim(), note: memForm.note.value.trim(), by: ME, at: Date.now() }, id = memId;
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

  /* ================= CON TRỎ TRỰC TIẾP + AI ĐANG ONLINE ================= */
  var TAB_NAME = { home: 'Tổng quan', craft: 'Chế tạo', mission: 'Nhiệm vụ', trade: 'Thương mại', event: 'Sự kiện', donate: 'Donate', team: 'Đội ngũ' };
  function colorOf(n){ var h = 0; String(n || '').split('').forEach(function(c){ h = (h * 31 + c.charCodeAt(0)) % 360; }); return 'hsl(' + h + ',75%,62%)'; }
  function trackMe(){ if (chan && live && ME) try { chan.track({ who: ME, tab: curTab, at: Date.now() }); } catch(e){} }
  var curLayer = doc.createElement('div'); curLayer.className = 'cur-layer'; doc.body.appendChild(curLayer);
  var cursors = {};
  function mainBox(){ var r = $('.sp-main').getBoundingClientRect(); return { l: r.left + scrollX, t: r.top + scrollY, w: r.width }; }
  function drawCursor(p){
    if (!p || p.id === SESS) return;
    var c = cursors[p.id];
    if (p.tab !== curTab || p.gone){ if (c){ c.el.remove(); delete cursors[p.id]; } return; }
    if (!c){
      c = cursors[p.id] = { el: doc.createElement('div') };
      c.el.className = 'cur';
      c.el.innerHTML = '<svg width="16" height="20" viewBox="0 0 16 20"><path d="M1 1 L1 16 L5 12 L8 19 L11 17.6 L8 11 L14 11 Z" fill="currentColor" stroke="#000" stroke-width="1"/></svg><span></span>';
      curLayer.appendChild(c.el);
    }
    c.el.style.setProperty('--c', colorOf(p.who)); $('span', c.el).textContent = p.who;
    var b = mainBox(); c.el.style.transform = 'translate(' + Math.round(b.l + p.x * b.w) + 'px,' + Math.round(b.t + p.y) + 'px)';
    c.el.classList.remove('idle'); clearTimeout(c.t); c.t = setTimeout(function(){ c.el.classList.add('idle'); }, 5000);
  }
  function clearCursors(){ if (!cursors) return; Object.keys(cursors).forEach(function(k){ cursors[k].el.remove(); }); cursors = {}; }
  var lastSend = 0;
  doc.addEventListener('mousemove', function(e){
    if (!chan || !live || !ME) return;
    var t = Date.now(); if (t - lastSend < 70) return; lastSend = t;
    var b = mainBox();
    try { chan.send({ type: 'broadcast', event: 'cur', payload: { id: SESS, who: ME, tab: curTab, x: (e.pageX - b.l) / b.w, y: e.pageY - b.t } }); } catch(x){}
  });
  addEventListener('beforeunload', function(){ if (chan && live) try { chan.send({ type: 'broadcast', event: 'cur', payload: { id: SESS, gone: 1 } }); } catch(x){} });
  function drawOnline(){
    if (!chan) return;
    var st = chan.presenceState(), seen = {}, list = [];
    Object.keys(st).forEach(function(k){ (st[k] || []).forEach(function(m){ if (m.who && !seen[m.who]){ seen[m.who] = 1; list.push(m); } }); });
    Object.keys(cursors).forEach(function(k){ if (!st[k]){ cursors[k].el.remove(); delete cursors[k]; } });
    $('#online').innerHTML = list.map(function(m){
      return '<span class="av" style="--c:' + colorOf(m.who) + '" title="' + esc(m.who + ' · đang xem ' + (TAB_NAME[m.tab] || m.tab)) + '">' + esc(m.who.slice(0, 1).toUpperCase()) + '</span>';
    }).join('') + (list.length ? '<em>' + list.length + ' online</em>' : '');
  }

  /* ================= LỊCH SỬ CHỈNH SỬA ================= */
  var hist = $('#hist'), histWho = $('#histWho'), histQ = $('#histQ');
  function renderHist(){
    if (hist.hidden) return;
    var all = DB.log || [], who = histWho.value, q = fold(histQ.value.trim()), names = [];
    all.forEach(function(l){ if (l.who && names.indexOf(l.who) < 0) names.push(l.who); });
    var cur = histWho.value;
    histWho.innerHTML = '<option value="">Tất cả mọi người</option>' + names.map(function(n){ return '<option' + (n === cur ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
    var list = all.filter(function(l){ return (!who || l.who === who) && (!q || fold(l.text + ' ' + l.who).indexOf(q) > -1); });
    var day = '';
    $('#histList').innerHTML = list.length ? list.map(function(l){
      var d = new Date(l.at).toLocaleDateString('vi-VN'), head = d !== day ? '<li class="d">' + d + '</li>' : ''; day = d;
      return head + '<li><i style="--c:' + colorOf(l.who) + '">' + esc((l.who || '?').slice(0, 1).toUpperCase()) + '</i><div><b>' + esc(l.who || '—') + '</b> ' + esc(l.text) + '<time>' + new Date(l.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + '</time></div></li>';
    }).join('') : '<li class="sp-empty">Không có chỉnh sửa nào khớp</li>';
  }
  $('#histBtn').addEventListener('click', function(){ hist.hidden = !hist.hidden; renderHist(); });
  $('#histClose').addEventListener('click', function(){ hist.hidden = true; });
  histWho.addEventListener('change', renderHist); histQ.addEventListener('input', renderHist);
  /* ai sửa lần cuối: hiện khi rê chuột lên dòng */
  function lastBy(x){ return x && x.by && x.at ? x.by + ' sửa lần cuối · ' + fmtDate(x.at) : ''; }
  doc.addEventListener('mouseover', function(e){
    var r = e.target.closest('tr.row,.mm-n,.sp-task,.sp-note,.sp-mat,.sp-rc,.sp-mem'); if (!r || r.hasAttribute('title')) return;
    var x = null, T = DB.trade || {}, E = DB.events || {};
    if (r.dataset.tr) x = (T.items || []).filter(function(i){ return i.id === r.dataset.tr; })[0];
    else if (r.dataset.sk) x = (T.sinks || []).filter(function(i){ return i.id === r.dataset.sk; })[0];
    else if (r.dataset.ga) x = (E.gachas || []).filter(function(i){ return i.id === r.dataset.ga; })[0];
    else if (r.dataset.at) x = (E.acts || []).filter(function(i){ return i.id === r.dataset.at; })[0];
    else if (r.dataset.pk) x = (E.packs || []).filter(function(i){ return i.id === r.dataset.pk; })[0];
    else if (r.dataset.id){ var id = r.dataset.id; x = [].concat(DB.tasks || [], DB.notes || [], (DB.crafting && DB.crafting.mats) || [], DB.team || []).filter(function(i){ return i.id === id; })[0];
      if (!x && DB.crafting) benches().forEach(function(b){ b.items.forEach(function(i){ if (i.id === id) x = i; }); }); }
    else if (r.dataset.k){ var k = r.dataset.k, m = k.match(/^(?:r|m|ms):(.+)$/);
      if (m){ var id2 = m[1]; benches().forEach(function(b){ b.items.forEach(function(i){ if (i.id === id2) x = i; }); }); if (!x) x = mats().filter(function(i){ return i.id === id2; })[0]; if (!x && DB.missions) x = (DB.missions.items || []).filter(function(i){ return i.id === id2; })[0]; } }
    var t = lastBy(x); if (t) r.setAttribute('title', t);
  });

  function renderLog(){
    if (!$('#log')) return; var a = (DB.log || []).slice(0, 15);
    $('#log').innerHTML = a.length ? a.map(function(l){
      return '<li><b>' + esc(l.who || '—') + '</b><span>' + esc(l.text) + '</span><time>' + fmtDate(l.at) + '</time></li>';
    }).join('') : '<li class="sp-empty" style="border:0">Chưa có hoạt động</li>';
  }


  /* ---------- xuất tổng hợp: 1 file Markdown đọc được + JSON gốc, để đưa Claude / dev hiểu toàn bộ hệ thống ---------- */
  function dumpAll(){
    var L = [], P = function(){ L.push.apply(L, arguments); };
    var md = function(x){ return String(x == null ? '' : x).replace(/\|/g, '/').replace(/\n+/g, ' ').trim(); };
    var nm = function(code){ var c = baseName(code), m = matByCode(c), pb = producedBy(c), lv = /\+\d+\s*$/.test(code) ? ' ' + code.match(/\+\d+\s*$/)[0].trim() : '';
      if (m) return m.label + ' `' + m.code + '`';
      if (pb.length){ var lb = ''; pb[0].items.some(function(it){ if (it.name === c){ lb = it.label.replace(/\s*\(.*\)\s*$/, ''); return true; } }); return (lb || c) + lv + ' `' + c + '` (chế ở ' + pb.map(function(b){ return b.ten; }).join(', ') + ')'; }
      return '`' + code + '`'; };
    var now = new Date();
    P('# Onyx Community — tổng hợp Staff Panel', '', 'Xuất lúc ' + now.toLocaleString('vi-VN') + ' bởi ' + (ME || '?') + '. File này gom toàn bộ dữ liệu team soạn trên dashboard: chế tạo, nguyên liệu, nhiệm vụ, thương mại (tiền / giờ, thu hồi), cân nặng + cốp xe, sự kiện, lootbox, donate, việc cần làm. Phần cuối là JSON gốc đầy đủ.', '',
      '## Mục lục', '1. Chế tạo', '2. Nguyên liệu', '3. Nhiệm vụ', '4. Thương mại', '5. Cân nặng & cốp xe', '6. Sự kiện & lootbox', '7. Donate', '8. Việc & ghi chú', '9. Đội ngũ', '10. JSON gốc', '');
    /* 1. chế tạo */
    P('## 1. Chế tạo', '');
    cats().forEach(function(c){
      var bs = benches().filter(function(b){ return b.cat === c.id; }); if (!bs.length) return;
      P('### ' + c.ten, '');
      bs.forEach(function(b){
        if (!b.items.length) return;
        P('#### ' + b.ten + ' (' + b.items.length + ' công thức)', '');
        b.items.forEach(function(it){
          P('- **' + md(it.label) + '** → `' + it.name + '` ×' + (it.count || 1) + ' · tỉ lệ ' + (it.rate == null ? 100 : it.rate) + '% · phí ' + money(+it.fee || 0) + ' · ' + (+it.time || 0) + 's');
          if (it.feeKind === 'ban' || (it.keep || []).length || +it.pity) P('  - ' + [it.feeKind === 'ban' ? 'phí trả bằng tiền bẩn' : '', (it.keep || []).length ? 'cần có (không mất): ' + it.keep.map(nm).join(', ') : '', +it.pity ? 'đảm bảo ' + it.pity : ''].filter(Boolean).join(' · '));
          P('  - Nguyên liệu: ' + (it.ingredients.length ? it.ingredients.map(function(g){ return g.qty + '× ' + nm(g.name); }).join(', ') : '—'));
          if (it.note) P('  - Ghi chú: ' + md(it.note));
        });
        P('');
      });
    });
    /* 2. nguyên liệu */
    P('## 2. Nguyên liệu', '', '| Mã | Tên | Nguồn thuộc | Nghề | Lấy ở đâu | Dùng để chế | Ghi chú |', '|---|---|---|---|---|---|---|');
    mats().forEach(function(m){
      var used = []; benches().forEach(function(b){ b.items.forEach(function(it){ if (it.ingredients.some(function(g){ return itemKey(g.name) === itemKey(m.code); })) used.push(it.label); }); });
      var c = findSrc(m.cat);
      P('| `' + m.code + '` | ' + md(m.label) + ' | ' + md(c ? c.ten : m.cat) + ' | ' + md(m.job) + ' | ' + md(m.src) + ' | ' + md(used.join(', ')) + ' | ' + md(m.note) + ' |');
    });
    P('');
    /* 3. nhiệm vụ */
    var M = ms(); P('## 3. Nhiệm vụ', '');
    M.groups.forEach(function(g){
      var list = M.items.filter(function(it){ return it.group === g.id; }); if (!list.length) return;
      P('### ' + g.ten, '');
      list.forEach(function(it){ P('- **' + md(it.ten) + '** · ' + md(it.lap) + ' · ' + md(it.st) + (it.req ? ' · yêu cầu: ' + md(it.req) : '') + (it.money ? ' · tiền: ' + md(it.money) : '') + ' · thưởng: ' + ((it.rewards || []).map(function(r){ return r.qty + '× ' + nm(r.name); }).join(', ') || '—') + (it.note ? ' · ' + md(it.note) : '')); });
      P('');
    });
    if (!M.items.length) P('Chưa có nhiệm vụ.', '');
    /* 4. thương mại */
    var T = TR(), E = economy();
    P('## 4. Thương mại', '', '- Mức chuẩn nghề sạch: ' + money(T.cfg.base) + '/giờ/người · nghề bẩn gấp ' + T.cfg.mul + ' · thu hồi mục tiêu ' + T.cfg.recover + '% · thuế hoá đơn DN ' + (T.cfg.bill == null ? 10 : T.cfg.bill) + '%',
      '- Ước toàn server: in ra ' + money(E.inH) + '/giờ · thu hồi ' + money(E.outH) + '/giờ · đạt ' + Math.round(E.rec) + '% · ' + E.bad + ' nguồn lệch', '',
      '| Nguồn | Mục | 1 vòng | Cooldown | Chia | Hệ số | Thu / vòng | Chi / vòng | Lãi / giờ / người | So chuẩn | Đánh giá |', '|---|---|---|---|---|---|---|---|---|---|---|');
    var KN = { sach: 'Sạch', ban: 'Bẩn', dn: 'Doanh nghiệp' };
    T.items.forEach(function(e){ var a = analyze(e); P('| ' + md(e.ten) + ' | ' + (KN[e.kind] || e.kind) + ' | ' + Math.round(a.cyc) + 's | ' + (+e.cd || 0) + 'p | ' + (+e.share || 1) + ' | ' + (+e.heso || 1) + ' | ' + money(a.rev) + ' | ' + money(a.cost) + ' | ' + money(a.perH) + ' | ' + (a.rev > 0 ? (a.dev > 0 ? '+' : '') + a.dev + '%' : '—') + ' | ' + a.label + ' |'); });
    P('', '### Chi tiết thu / chi từng nguồn', '');
    T.items.forEach(function(e){ P('- **' + md(e.ten) + '** (' + md(e.job) + ', ~' + (+e.nguoi || 0) + ' người, tiền từ ' + (e.src === 'nguoi-choi' ? 'người chơi' : 'hệ thống') + ')',
      '  - Thu: ' + (e.outs.map(function(o){ return md(o.name) + ' ' + money(o.price) + ' ×' + o.qty; }).join(', ') || '—'),
      '  - Chi: ' + (e.costs.map(function(o){ return md(o.name) + ' ' + money(o.price) + ' ×' + o.qty; }).join(', ') || '—') ); if (e.note) P('  - Ghi chú: ' + md(e.note)); });
    P('', '### Khoản thu hồi tiền', '', '| Khoản | Giá / lần | Lần / giờ / người | Số người | Thu hồi / giờ | Ghi chú |', '|---|---|---|---|---|---|');
    T.sinks.forEach(function(k){ P('| ' + md(k.ten) + ' | ' + money(k.price) + ' | ' + (+k.perH || 0) + ' | ' + (+k.nguoi || 0) + ' | ' + money((+k.price || 0) * (+k.perH || 0) * (+k.nguoi || 0)) + ' | ' + md(k.note) + ' |'); });
    P('');
    /* 5. cân nặng */
    var K = KGD();
    P('## 5. Cân nặng & cốp xe', '', '- Sức chứa bản thân: ' + K.player + ' kg · ' + K.slots + ' ô', '- Balo: ' + (K.balo.map(function(b){ return b.ten + ' +' + b.kg + ' kg'; }).join(' · ') || '—'), '',
      '| Class | Dòng xe | Ví dụ | Cốp kg | Số ô |', '|---|---|---|---|---|');
    K.trunks.forEach(function(t){ P('| ' + t.cls + ' | ' + md(t.ten) + ' | ' + md(t.vd) + ' | ' + t.kg + ' | ' + t.slots + ' |'); });
    P('', '| Nguồn | kg / vòng | Đầy túi sau | 1 túi đáng | Đánh giá |', '|---|---|---|---|---|');
    T.items.forEach(function(e){ var k = kgAnalyze(e); P('| ' + md(e.ten) + ' | ' + (k.kg ? Math.round(k.kg * 100) / 100 : '—') + ' | ' + (k.m1 ? Math.round(k.m1) + ' phút' : '—') + ' | ' + (k.bag ? money(k.bag) : '—') + ' | ' + k.label + ' |'); });
    P('', '| Món | kg |', '|---|---|');
    K.items.forEach(function(x){ P('| ' + md(x.name) + ' | ' + x.kg + ' |'); });
    P('');
    /* 6. sự kiện */
    var V = EV(); P('## 6. Sự kiện & lootbox', '');
    V.acts.forEach(function(a){ var an = actAn(a); P('- **' + md(a.ten) + '** (' + a.type + ') · lịch: ' + (md(a.lich) || '—') + ' · ' + (+a.perDay || 0) + ' lần/ngày · ' + (+a.players || 0) + ' người · ' + (+a.winners || 0) + ' người thắng · ' + an.label,
      '  - Thưởng: ' + (a.rewards.map(function(r){ return r.qty + '× ' + md(r.name) + (+r.value ? ' (' + money(r.value) + ')' : ''); }).join(', ') || '—') ); if (a.note) P('  - Ghi chú: ' + md(a.note)); });
    P('');
    V.gachas.forEach(function(g){ var an = gachaAn(g);
      P('### ' + md(g.ten), '', '- Loại ' + g.type + ' · giá mở ' + g.price + ' ' + (g.cur === 'tien' ? '$' : g.cur) + ' · ' + (+g.opens || 0) + ' lượt/giờ · trả lại ' + Math.round(an.rtp * 100) + '% · ' + an.label + (g.note ? ' · ' + md(g.note) : ''), '', '| Giải | Tỉ lệ % | Giá trị |', '|---|---|---|');
      g.prizes.forEach(function(p){ P('| ' + md(p.name) + ' | ' + p.rate + ' | ' + (+p.value ? money(p.value) : '—') + ' |'); });
      P(''); });
    /* 7. donate */
    P('## 7. Donate', '');
    (V.packs || []).forEach(function(d){ P('- **' + md(d.ten) + '** · ' + (+d.price || 0) + ' · ' + md(d.kind) + ' · ảnh hưởng: ' + md(d.impact) + (d.content ? ' · gồm: ' + md(d.content) : '') + (d.note ? ' · ' + md(d.note) : '')); });
    if (!(V.packs || []).length) P('Chưa có gói donate.');
    P('');
    /* 8. việc & ghi chú */
    P('## 8. Việc & ghi chú', '');
    var ST = { todo: 'Cần làm', doing: 'Đang làm', done: 'Xong' };
    ['doing', 'todo', 'done'].forEach(function(k){ var l = DB.tasks.filter(function(t){ return t.s === k; }); if (!l.length) return; P('### ' + ST[k], ''); l.forEach(function(t){ P('- ' + md(t.title || t.t || t.text) + (t.who ? ' — ' + md(t.who) : '') + (t.by ? ' (ghi bởi ' + md(t.by) + ')' : '')); }); P(''); });
    (DB.notes || []).forEach(function(n){ P('> ' + md(n.text || n.t) + (n.by ? ' — ' + md(n.by) : ''), ''); });
    /* 9. đội ngũ */
    P('## 9. Đội ngũ', '');
    (DB.team || []).forEach(function(m){ P('- ' + md(m.name) + ' · ' + md(m.role) + (m.note ? ' · ' + md(m.note) : '')); });
    P('', '## 10. JSON gốc', '', 'Toàn bộ dữ liệu (trừ lịch sử chỉnh sửa) để làm code / nhập lại.', '', '```json');
    var raw = clone(DB); delete raw.log; P(JSON.stringify(raw, null, 1), '```', '');
    download('onyx-tonghop-' + stamp() + '.md', L.join('\n'), 'text/markdown');
    mutate('log', function(){}, 'xuất file tổng hợp');
  }
  $('#dumpBtn').addEventListener('click', dumpAll);
  /* ================= VẼ LẠI ================= */
  function renderAll(){
    syncNames(); renderHist(); drawOnline();
    renderNotes(); renderTasks(); renderBenches(); renderMats(); renderMap(); missionMap.render(); renderTrade(); renderEvents(); renderTeam(); renderLog();
  }
  /* ---------- nạp dữ liệu có sẵn (data-staff-seed.js) đúng 1 lần cho cả team, chỉ gộp thêm ---------- */
  function applySeed(){
    var list = [window.ONYX_SEED, window.ONYX_SEED2, window.ONYX_SEED3, window.ONYX_SEED4, window.ONYX_SEED5, window.ONYX_SEED6, window.ONYX_SEED7, window.ONYX_SEED8].filter(function(S){ return S && S.version && (DB.meta.seeds || []).indexOf(S.version) < 0; });
    if (!list.length) return Promise.resolve();
    busy = true;
    var chain = Promise.resolve();
    list.forEach(function(S){ chain = chain.then(function(){ return applyOne(S); }); });
    return chain.then(function(){ busy = false; renderAll(); });
  }
  var fpRows = function(a){ return JSON.stringify((a || []).map(function(o){ return [String(o.name), +o.price || 0, +o.qty || 0]; })); };
  var fpIngs = function(a){ return JSON.stringify((a || []).map(function(o){ return [String(o.name), +o.qty || 0]; })); };
  var fpTr = function(e){ return JSON.stringify([+e.sec || 0, +e.over || 0, +e.cd || 0, +e.share || 0, +e.heso || 1]) + fpRows(e.outs) + fpRows(e.costs); };
  var fpSk = function(k){ return JSON.stringify([String(k.ten), +k.price || 0, +k.perH || 0, +k.nguoi || 0]); };
  function applyOne(S){
    var claimed = false, now = Date.now();
    return save('meta', function(m){ m.seeds = m.seeds || []; if (m.seeds.indexOf(S.version) < 0){ m.seeds.push(S.version); claimed = true; } }).then(function(ok){
      if (!ok || !claimed) return;
      var stamp = function(x){ x = clone(x); x.by = ME; x.at = now; return x; };
      return save('crafting', function(c){
        mats(); cats();
        if (S.wipe){
          /* xoá toàn bộ công thức cũ, giữ 1 bản sao lưu cuối cùng trong crafting.archive */
          c.archive = { at: now, by: ME, cats: c.cats, benches: c.benches };
          c.cats = clone(S.cats || []); c.benches = [];
        }
        (S.cats || []).forEach(function(x){ if (!c.cats.some(function(y){ return y.id === x.id; })) c.cats.push(clone(x)); });
        (S.srcs || []).forEach(function(x){ srcs(); if (!c.srcs.some(function(y){ return y.id === x.id; })) c.srcs.push(clone(x)); });
        var have = {}; c.mats.forEach(function(m){ have[m.code] = 1; });
        (S.mats || []).forEach(function(m){ if (!have[m.code]) c.mats.push(stamp(m)); });
        c.benches = c.benches || [];
        (S.benches || []).forEach(function(bn){ if (!c.benches.some(function(x){ return x.id === bn.id; })) c.benches.push({ id: bn.id, ten: bn.ten, cat: bn.cat, items: [] }); });
        (S.recipes || []).forEach(function(r){
          var bn = c.benches.filter(function(x){ return x.id === r.bench; })[0]; if (!bn) return;
          if (!bn.items.some(function(x){ return x.id === r.item.id; })) bn.items.push(stamp(r.item));
        });
      }).then(function(){ if (!S.benchRebuild && !S.matSet) return;
        /* thay công thức vũ khí cũ chưa ai sửa bằng bản mới; công thức team tự thêm / đã sửa thì giữ */
        return save('crafting', function(c){
          var B = S.benchRebuild || { drop: {}, recipes: [] };
          benches().forEach(function(b){ b.items = b.items.filter(function(it){ var o = B.drop[it.id]; return !(o && fpIngs(it.ingredients) === fpIngs(o)); }); });
          B.recipes.forEach(function(x){ var b = benches().filter(function(y){ return y.id === x.bench; })[0]; if (b && !b.items.some(function(it){ return it.id === x.item.id; })) b.items.push(stamp(x.item)); });
          Object.keys(S.matSet || {}).forEach(function(code){ mats().forEach(function(m){ if (m.code === code) Object.assign(m, S.matSet[code]); }); });
        });
      }).then(function(){ if (!S.acts && !S.actSet && !S.packs) return;
        return save('events', function(){
          var E = EV();
          (S.acts || []).forEach(function(a){ if (!E.acts.some(function(x){ return x.id === a.id; })) E.acts.push(stamp(a)); });
          Object.keys(S.actSet || {}).forEach(function(id){ E.acts.forEach(function(a){ if (a.id === id && !a.rewards.some(function(x){ return +x.value > 0; })) Object.assign(a, clone(S.actSet[id])); }); });
          (S.packs || []).forEach(function(p){ if (!E.packs.some(function(x){ return x.id === p.id; })) E.packs.push(stamp(p)); });
        });
      }).then(function(){ if (!S.benchRename && !S.catRename) return;
        return save('crafting', function(){ benches().forEach(function(b){ var x = (S.benchRename || {})[b.id]; if (x && b.ten === x.old) b.ten = x.new; }); cats().forEach(function(c){ var x = (S.catRename || {})[c.id]; if (x && c.ten === x.old) c.ten = x.new; }); });
      }).then(function(){ if (!S.gachaSet) return;
        return save('events', function(){ EV().gachas.forEach(function(g){ var x = S.gachaSet[g.id]; if (x && x.prizes && JSON.stringify(g.prizes.map(function(p){ return p.name; })) === JSON.stringify(x.old)) g.prizes = clone(x.prizes); }); });
      }).then(function(){ if (!S.kgAdd) return;
        return save('trade', function(){ var K = KGD(); S.kgAdd.forEach(function(x){ if (!K.items.some(function(y){ return fold(y.name) === fold(x.name); })) K.items.push(clone(x)); }); });
      }).then(function(){ if (!S.recipeSet) return;
        /* chỉ thay nguyên liệu của công thức chưa ai sửa (còn y như bản nạp trước) */
        return save('crafting', function(){ benches().forEach(function(b){ b.items.forEach(function(it){ var x = S.recipeSet[it.id]; if (x && fpIngs(it.ingredients) === fpIngs(x.old)) it.ingredients = clone(x.ings); }); }); });
      }).then(function(){ if (!S.gachas || !S.gachas.length) return;
        return save('events', function(){ var E = EV(); S.gachas.forEach(function(g){ if (!E.gachas.some(function(x){ return x.id === g.id; })) E.gachas.push(stamp(g)); }); });
      }).then(function(){ if (!S.tradeSet && !S.sinkSet && !S.kg) return;
        return save('trade', function(){
          var T = TR();
          Object.keys(S.tradeSet || {}).forEach(function(id){ var x = S.tradeSet[id]; T.items.forEach(function(e, i){ if (e.id === id && fpTr(e) === fpTr(x.old)){ var n = clone(x.new); n.by = e.by; n.at = e.at; T.items[i] = n; } }); });
          (S.sinkSet || []).forEach(function(x){
            var i = -1; T.sinks.forEach(function(k, j){ if (k.id === x.new.id) i = j; });
            if (i < 0) T.sinks.push(stamp(x.new));
            else if (x.old && fpSk(T.sinks[i]) === fpSk(x.old)) T.sinks[i] = Object.assign(clone(x.new), { by: T.sinks[i].by, at: T.sinks[i].at });
          });
          if (S.kg && !T.kg) T.kg = clone(S.kg);
        });
      }).then(function(){ if (!S.trade && !S.tradeReplace) return;
        return save('trade', function(){
          var T = TR(), ids = T.items.map(function(x){ return x.id; });
          (S.trade || []).forEach(function(e){ if (ids.indexOf(e.id) < 0) T.items.push(stamp(e)); });
          Object.keys(S.tradeReplace || {}).forEach(function(id){
            T.items.forEach(function(e){
              /* chỉ thay dòng thu đang để trống (chưa ai nhập giá) */
              if (e.id === id && e.outs.every(function(o){ return !(+o.price > 0); })) e.outs = clone(S.tradeReplace[id]);
            });
          });
        }); })
        .then(function(){ if (S.tasks && S.tasks.length) return save('tasks', function(a){ var ids = a.map(function(x){ return x.id; }); S.tasks.forEach(function(t){ if (ids.indexOf(t.id) < 0) a.push(stamp(t)); }); }); })
        .then(function(){ if (S.notes && S.notes.length) return save('notes', function(a){ var ids = a.map(function(x){ return x.id; }); S.notes.forEach(function(nt){ if (ids.indexOf(nt.id) < 0) a.unshift(stamp(nt)); }); }); })
        .then(function(){
          var parts = [];
          if ((S.mats || []).length) parts.push(S.mats.length + ' nguyên liệu');
          if ((S.recipes || []).length) parts.push(S.recipes.length + ' công thức'); if (S.benchRebuild) parts.push(S.benchRebuild.recipes.length + ' công thức mới');
          if ((S.trade || []).length) parts.push(S.trade.length + ' nguồn tiền'); if (S.tradeSet) parts.push('cân bằng ' + Object.keys(S.tradeSet).length + ' nguồn tiền, ' + (S.sinkSet || []).length + ' khoản thu hồi, cân nặng + cốp xe, ' + Object.keys(S.recipeSet || {}).length + ' công thức dùng nguyên liệu thô'); if ((S.gachas || []).length) parts.push(S.gachas.length + ' lootbox');
          if ((S.tasks || []).length) parts.push(S.tasks.length + ' việc'); if ((S.acts || []).length) parts.push(S.acts.length + ' sự kiện'); if ((S.packs || []).length) parts.push(S.packs.length + ' gói donate');
          return save('log', function(a){ a.unshift({ who: ME, text: 'nạp dữ liệu ' + (S.version.indexOf('byou') > -1 ? 'XOÁ toàn bộ công thức cũ, thay bằng công thức khung Byou (đá quý Onyx)' : S.version.indexOf('pvp-mua') > -1 ? 'thưởng PVP / chiếm đóng, sự kiện mùa, gacha skin, đồ trang trí, bảng giá donate' : S.version.indexOf('logic') > -1 ? 'sửa công thức cho có lý (sơ chế rồi mới ghép)' : S.version.indexOf('balo') > -1 ? 'chế balo + rương gacha' : S.version.indexOf('bophan') > -1 ? 'vũ khí ghép từ bộ phận + đá theo tier' : S.version.indexOf('canbang') > -1 ? 'cân bằng thương mại' : S.version.indexOf('vukhi') > -1 ? 'chế tạo vũ khí + vật phẩm bẩn' : '5 nghề sạch + nghề bẩn') + ' (' + parts.join(', ') + ')', at: now }); a.length = Math.min(a.length, LOG_MAX); });
        })
        .then(function(){ say('Đã nạp dữ liệu mới lên dashboard'); });
    });
  }
  loadAll().then(function(){ renderAll(); if (ME) applySeed(); else whoWait = true; });
})();
