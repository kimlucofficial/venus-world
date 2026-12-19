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
    crafting: { cats: [ { id: 'sach', ten: 'Nghề sạch' }, { id: 'ban', ten: 'Nghề bẩn' } ], benches: [], mats: [] },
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
  var HEAD = remote ? { apikey: CFG.supabaseKey, Authorization: 'Bearer ' + CFG.supabaseKey, 'Content-Type': 'application/json' } : null;

  function rGet(keys){
    var q = keys ? '&key=in.(' + keys.join(',') + ')' : '';
    return fetch(API + '?select=key,data' + q, { headers: HEAD }).then(function(r){ if (!r.ok) throw r; return r.json(); });
  }
  function rPut(key, data){
    var h = clone(HEAD); h.Prefer = 'resolution=merge-duplicates,return=minimal';
    return fetch(API + '?on_conflict=key', { method: 'POST', headers: h, body: JSON.stringify({ key: key, data: data, updated_at: new Date().toISOString() }) })
      .then(function(r){ if (!r.ok) throw r; });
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
    }, function(){
      KEYS.forEach(function(k){ DB[k] = DB[k] || clone(DEFAULTS[k]); });
      syncMsg('lỗi kết nối', true);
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
    }).then(function(){ syncMsg('dùng chung cả team'); return true; }, function(){ syncMsg('lỗi lưu, thử lại', true); say('Lưu thất bại, kiểm tra kết nối'); return false; });
  }
  /* logText: ghi vào "Hoạt động gần đây" kèm tên người đang đăng nhập */
  function mutate(key, fn, logText){
    busy = true;
    return save(key, fn).then(function(ok){
      if (ok && logText) return save('log', function(a){ a.unshift({ who: ME, text: logText, at: Date.now() }); a.length = Math.min(a.length, LOG_MAX); });
    }).then(function(){ busy = false; renderAll(); });
  }

  /* tự cập nhật khi người khác sửa */
  if (remote){
    setInterval(function(){
      if (busy || doc.hidden || $$('.sp-modal:not([hidden])').length) return;
      loadAll().then(renderAll);
    }, 20000);
  }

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
  });
  $('#changeMe').addEventListener('click', function(){ whoModal.hidden = false; });
  setMe(ME);
  if (!ME) whoModal.hidden = false;

  /* ---------- tab ---------- */
  var tabs = $$('.sp-tabs button');
  function showTab(name){
    tabs.forEach(function(b){ b.setAttribute('aria-selected', b.getAttribute('data-tab') === name); });
    $$('.sp-pane').forEach(function(p){ p.hidden = p.id !== 'tab-' + name; });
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
    if (!c.cats || !c.cats.length) c.cats = clone(DEFAULTS.crafting.cats);
    return c.cats;
  }
  function benches(){
    var list = DB.crafting.benches || (DB.crafting.benches = []), c0 = cats()[0].id, ids = cats().map(function(c){ return c.id; });
    list.forEach(function(b){ if (ids.indexOf(b.cat) < 0) b.cat = c0; });
    return list;
  }
  function findBench(id){ return benches().filter(function(b){ return b.id === id; })[0]; }
  function findCat(id){ return cats().filter(function(c){ return c.id === id; })[0]; }
  function mats(){
    var list = DB.crafting.mats || (DB.crafting.mats = []), c0 = cats()[0].id, ids = cats().map(function(c){ return c.id; });
    list.forEach(function(m){ if (ids.indexOf(m.cat) < 0) m.cat = c0; });
    return list;
  }
  function matByCode(code){ return mats().filter(function(m){ return m.code === code; })[0]; }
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
    if (m){ var c = findCat(m.cat); return { label: m.label, text: (c ? c.ten + ' · ' : '') + m.src, miss: false }; }
    if (pb.length) return { label: '', text: 'Chế tạo ở ' + pb.map(function(b){ return b.ten; }).join(', '), miss: false };
    return { label: '', text: 'Chưa khai báo nguồn', miss: true };
  }

  function renderBenches(){
    var list = benches();
    if (!findBench(curBench)) curBench = list[0] ? list[0].id : null;
    $('#benches').innerHTML = cats().map(function(c){
      var mine = list.filter(function(b){ return b.cat === c.id; });
      return '<div class="sp-cat" data-cat="' + esc(c.id) + '">'
        + '<div class="sp-cat-h"><span>' + esc(c.ten) + '</span>'
        + '<button class="sp-ic" data-act="addb" title="Thêm bàn vào ' + esc(c.ten) + '" aria-label="Thêm bàn">+</button>'
        + '<button class="sp-ic" data-act="renc" title="Đổi tên danh mục" aria-label="Đổi tên danh mục">✎</button>'
        + '<button class="sp-ic del" data-act="delc" title="Xoá danh mục" aria-label="Xoá danh mục">×</button></div>'
        + (mine.length ? mine.map(function(b){
          return '<div class="sp-bench' + (b.id === curBench ? ' on' : '') + '" data-id="' + esc(b.id) + '" tabindex="0">'
            + '<span>' + esc(b.ten) + '</span><i>' + b.items.length + '</i>'
            + '<button class="sp-ic" data-act="ren" title="Đổi tên / chuyển danh mục" aria-label="Đổi tên">✎</button>'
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
        var nn = prompt('Tên danh mục', c.ten); if (!nn || !nn.trim()) return;
        return mutate('crafting', function(d){ cats().forEach(function(x){ if (x.id === cid) x.ten = nn.trim(); }); }, 'đổi tên danh mục "' + c.ten + '" thành "' + nn.trim() + '"');
      }
      if (act === 'delc'){
        if (cats().length < 2){ say('Phải còn ít nhất 1 danh mục'); return; }
        var inside = benches().filter(function(x){ return x.cat === cid; });
        var cnt = inside.reduce(function(n, x){ return n + x.items.length; }, 0);
        var keep = cats().filter(function(x){ return x.id !== cid; })[0];
        if (!confirm('Xoá danh mục "' + c.ten + '" cùng ' + inside.length + ' bàn và ' + cnt + ' công thức bên trong?\nNguyên liệu thuộc danh mục này sẽ chuyển sang ' + keep.ten + '.')) return;
        return mutate('crafting', function(d){
          d.cats = cats().filter(function(x){ return x.id !== cid; });
          d.benches = (d.benches || []).filter(function(x){ return x.cat !== cid; });
          (d.mats || []).forEach(function(m){ if (m.cat === cid) m.cat = keep.id; });
        }, 'xoá danh mục "' + c.ten + '"');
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
        var pick = prompt('Thuộc danh mục nào? Nhập số:\n' + opts, String(cats().map(function(x){ return x.id; }).indexOf(bench.cat) + 1));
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
    var n = prompt('Tên danh mục mới (ví dụ: Nghề sự kiện)', ''); if (!n || !n.trim()) return;
    mutate('crafting', function(d){ cats(); d.cats.push({ id: uid(), ten: n.trim() }); }, 'thêm danh mục "' + n.trim() + '"');
  });

  var rcSearch = $('#rcSearch');
  rcSearch.addEventListener('input', renderRecipes);
  var fold = function(s){ return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); };

  function renderRecipes(){
    var bench = findBench(curBench), box = $('#recipes');
    $('#addRecipe').disabled = !bench;
    if (!bench){ $('#benchName').textContent = 'Công thức'; $('#benchSub').textContent = ''; box.innerHTML = '<p class="sp-empty">Bấm + ở Nghề sạch hoặc Nghề bẩn để thêm bàn chế tạo</p>'; return; }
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
    d.innerHTML = '<input class="sp-in" list="matList" placeholder="Mã nguyên liệu (vd: satvun)" pattern="[A-Za-z0-9_]+" title="Chỉ chữ không dấu, số và dấu _" value="' + esc(name || '') + '">'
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
    var bad = ings.filter(function(g){ return !/^[A-Za-z0-9_]+$/.test(g.name) || !(g.qty > 0); })[0];
    if (bad){ say('Nguyên liệu "' + bad.name + '" sai mã hoặc số lượng'); return; }
    var data = { label: rcForm.label.value.trim(), name: rcForm.item.value.trim(), count: Math.max(1, Math.round(+rcForm.count.value || 1)),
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
        var ing = it.ingredients.map(function(g){ return g.name + ' = ' + g.qty; }).join(', ');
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
    $('#viewRc').hidden = v !== 'rc'; $('#viewMat').hidden = v !== 'mat';
    try { sessionStorage.setItem('onyx-staff-view', v); } catch(e){}
  }
  segBtns.forEach(function(b){ b.addEventListener('click', function(){ showView(b.getAttribute('data-view')); }); });
  try { var v0 = sessionStorage.getItem('onyx-staff-view'); if (v0) showView(v0); } catch(e){}

  /* ================= NGUYÊN LIỆU ================= */
  var matCat = 'all', matSearch = $('#matSearch');
  matSearch.addEventListener('input', renderMats);
  $('#matCats').addEventListener('click', function(e){
    var b = e.target.closest('[data-cat]'); if (!b) return;
    matCat = b.getAttribute('data-cat'); renderMats();
  });
  function renderMats(){
    var list = mats();
    if (matCat !== 'all' && !findCat(matCat)) matCat = 'all';
    $('#matCats').innerHTML = [{ id: 'all', ten: 'Tất cả', n: list.length }].concat(cats().map(function(c){ return { id: c.id, ten: c.ten, n: list.filter(function(m){ return m.cat === c.id; }).length }; }))
      .map(function(c){ return '<button type="button" data-cat="' + esc(c.id) + '" aria-pressed="' + (matCat === c.id) + '">' + esc(c.ten) + ' · ' + c.n + '</button>'; }).join('');

    /* mã được dùng trong công thức nhưng chưa ai khai báo nguồn */
    var miss = [];
    benches().forEach(function(b){ b.items.forEach(function(it){ it.ingredients.forEach(function(g){
      if (miss.indexOf(g.name) < 0 && srcOf(g.name).miss) miss.push(g.name);
    }); }); });
    var mb = $('#matMissing');
    mb.hidden = !miss.length;
    if (miss.length) mb.innerHTML = '<p><b>' + miss.length + ' nguyên liệu</b> đang dùng trong công thức nhưng chưa có nguồn — bấm để khai báo</p><div>'
      + miss.map(function(c){ return '<button type="button" data-code="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') + '</div>';

    var q = fold(matSearch.value.trim());
    var shown = list.filter(function(m){
      return (matCat === 'all' || m.cat === matCat) && (!q || fold(m.label + ' ' + m.code + ' ' + m.src + ' ' + (m.note || '')).indexOf(q) > -1);
    }).sort(function(a, b){ return a.label.localeCompare(b.label, 'vi'); });
    $('#mats').innerHTML = shown.length ? shown.map(function(m){
      var c = findCat(m.cat), use = usedIn(m.code);
      return '<div class="sp-mat' + (m.cat === 'ban' ? ' ban' : '') + '" data-id="' + esc(m.id) + '">'
        + '<div class="cat">' + esc(c ? c.ten : '') + '</div><h4>' + esc(m.label) + ' <code>' + esc(m.code) + '</code></h4>'
        + '<div class="src"><span>Lấy từ:</span> ' + esc(m.src) + '</div>'
        + (m.note ? '<div class="note">' + esc(m.note) + '</div>' : '')
        + '<div class="use">' + (use.length ? 'Dùng trong <b>' + use.length + ' công thức</b>: ' + esc(use.slice(0, 4).map(function(u){ return u.item.label; }).join(', ')) + (use.length > 4 ? '…' : '') : 'Chưa dùng trong công thức nào')
        + (m.by ? '<br>' + esc(m.by) + ' sửa lần cuối · ' + fmtDate(m.at) : '') + '</div>'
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
    $('#mtCat').innerHTML = cats().map(function(c){ return '<option value="' + esc(c.id) + '">' + esc(c.ten) + '</option>'; }).join('');
    matForm.label.value = m ? m.label : ''; matForm.code.value = m ? m.code : (presetCode || '');
    matForm.cat.value = m ? m.cat : (matCat !== 'all' ? matCat : cats()[0].id);
    matForm.src.value = m ? m.src : ''; matForm.note.value = m ? (m.note || '') : '';
    openModal(matModal);
    if (presetCode) setTimeout(function(){ matForm.label.focus(); }, 40);
  }
  $('#addMat').addEventListener('click', function(){ openMat(null); });
  $('#matMissing').addEventListener('click', function(e){ var b = e.target.closest('[data-code]'); if (b) openMat(null, b.getAttribute('data-code')); });
  matForm.addEventListener('submit', function(e){
    e.preventDefault();
    var d = { label: matForm.label.value.trim(), code: matForm.code.value.trim(), cat: matForm.cat.value, src: matForm.src.value.trim(), note: matForm.note.value.trim(), by: ME, at: Date.now() };
    var dup = matByCode(d.code);
    if (dup && dup.id !== matId){ say('Mã "' + d.code + '" đã có: ' + dup.label); return; }
    var id = matId, c = findCat(d.cat);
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
    renderNotes(); renderTasks(); renderBenches(); renderMats(); renderTeam(); renderLog();
    $('#stDoing').textContent = DB.tasks.filter(function(t){ return t.s === 'doing'; }).length;
    $('#stTodo').textContent = DB.tasks.filter(function(t){ return t.s === 'todo'; }).length;
    $('#stRecipe').textContent = benches().reduce(function(n, b){ return n + b.items.length; }, 0);
    $('#stTeam').textContent = DB.team.filter(function(m){ return m.name; }).length;
  }
  loadAll().then(renderAll);
})();
