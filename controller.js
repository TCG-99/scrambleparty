/* Scramble Party - CONTROLLER (runs on each phone) */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search), joinParam = qs.get('join');
  if (!joinParam) return;
  var hostId = window.UCH.room.peerId(joinParam);
  // local=1: this page is embedded in the host tab (debug overlay) and talks to it with postMessage, no PeerJS / no internet
  var LOCAL = qs.get('local') === '1' && window.parent !== window, DBG = qs.get('dbg') || '';

  var U = window.UCH, R = U.R, PIECES = U.PIECES, T = U.T;
  document.body.classList.add('ctrl');
  var root = document.getElementById('ctrl');
  root.innerHTML = '<div id="upd" class="hidden"></div><div id="bar"></div><div id="main"></div><div id="overlay" class="hidden"></div>';
  var bar = document.getElementById('bar'), main = document.getElementById('main'), overlay = document.getElementById('overlay');

  var KEYN = 'uch_key' + (DBG ? '_dbg' + DBG : ''), NAMEN = 'uch_name' + (DBG ? '_dbg' + DBG : '');   // debug controllers never clash with your real phone identity
  var key = localStorage.getItem(KEYN);
  if (!key) { key = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(KEYN, key); }
  var myName = localStorage.getItem(NAMEN) || (DBG ? T('name.debug') + DBG : '');
  var peer = null, conn = null, me = { id: 0, name: '', color: '#888', score: 0, skin: null };
  var st = { phase: 'join' };
  var giveHeld = false, giveStart = 0, giveRaf = 0, GIVE_MS = 1500;
  var ax = 0, jumpHeld = false, stick = { x: 0, y: 0 }, lastStick = { x: 9, y: 9 };
  var coatTimer = 0, inSeq = 0, lastInAt = 0, calmUntil = 0, rtt = 0, route = '';
  var retryTimer = null, connectTimer = null, joined = false;

  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* ignore */ } }
  function send(m) {
    if (window.__uchSent) window.__uchSent.push(m);          // test hook
    try { if (conn && conn.open) conn.send(m); } catch (e) { /* ignore */ }
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) {
    if (!(e.target.closest && e.target.closest('.grid'))) e.preventDefault(); // allow scrolling the pick list only
  }, { passive: false });

  /* ---------- connection ---------- */
  function setMsg(t, bad) { var el = document.getElementById('msg'); if (el) { el.textContent = t; el.className = bad ? 'bad' : ''; } }

  function connect() {
    clearTimeout(retryTimer); clearTimeout(connectTimer);
    if (LOCAL) {                                   // talk straight to the host tab that embeds us
      conn = { open: true, send: function (m) { parent.postMessage({ uch: 'toHost', m: m }, '*'); } };
      send({ t: 'hello', key: key, name: myName });
      return;
    }
    try { if (peer) peer.destroy(); } catch (e) { /* ignore */ }
    conn = null;
    setMsg(T('ctrl.connecting'));
    peer = new Peer();
    connectTimer = setTimeout(function () { fail(T('ctrl.unreachable')); }, 15000);
    peer.on('open', function () {
      conn = peer.connect(hostId, { reliable: false, serialization: 'json' });   // unordered: a late packet never holds up the ones behind it
      conn.on('open', function () { clearTimeout(connectTimer); send({ t: 'hello', key: key, name: myName }); });
      conn.on('data', onData);
      conn.on('close', function () { onLost(); });
      conn.on('error', function () { onLost(); });
    });
    peer.on('error', function (e) {
      if (e && e.type === 'peer-unavailable') fail(T('ctrl.notFound'));
      else fail(T('ctrl.connProblem', { type: e && e.type }));
    });
  }
  function fail(msg) {
    clearTimeout(connectTimer);
    if (joined) { showOverlay(T('ctrl.disconnected')); retryTimer = setTimeout(connect, 2000); }
    else { setMsg(msg, true); var b = document.getElementById('go'); if (b) b.disabled = false; }
  }
  function onLost() {
    if (!joined) return;
    resetInput();
    showOverlay(T('ctrl.lost'));
    retryTimer = setTimeout(connect, 1500);
  }
  function showOverlay(html) { overlay.className = 'ov'; overlay.innerHTML = '<div>' + html + '</div>'; }
  function hideOverlay() { overlay.className = 'hidden'; overlay.innerHTML = ''; }

  function onData(m) {
    switch (m.t) {
      case 'welcome':
        joined = true; me = m; hideOverlay(); renderBar();
        var nb = document.querySelector('#nmb b'); if (nb) nb.textContent = me.name || '';
        if (m.name && m.name !== myName) { myName = m.name; try { localStorage.setItem(NAMEN, myName); } catch (e) { /* ignore */ } }
        if (st.phase === 'lobby') render();
        break;
      case 'pong': if (m.ts) { var d = Date.now() - m.ts; if (d >= 0 && d < 5000) { rtt = rtt ? rtt * 0.7 + d * 0.3 : d; badge(); } } break;
      case 'phase': st = m; hideOverlay(); render(); break;
      case 'pool': if (st.phase === 'pick') { st.offers = m.offers; if (!updatePool()) renderPick(); } break;
      case 'warn': if (st.phase === 'place' && !st.placed) { buzz([80, 60, 80]); urgentPlace(m.valid); } break;
      case 'picked': st.mine = m.type; st.mineSlime = m.slime || null; buzz(30); if (st.phase === 'pick') renderPick(); break;
      case 'pickfail':
        st.offers = m.offers; buzz([60, 40, 60]);
        if (st.phase === 'pick') { if (!updatePool()) renderPick(); flash(T('ctrl.taken')); }
        break;
      case 'placed':
        if (m.ok) { st.placed = true; buzz(30); renderPlace(); }
        else { buzz([60, 40, 60]); flash(T('ctrl.blocked')); }
        break;
      case 'died': buzz(250); resetInput(); if (st.phase === 'run') showOut(T('ctrl.out'), T('ctrl.watch')); break;
      case 'finished': buzz([40, 60, 40]); resetInput(); if (st.phase === 'run') showOut(T('ctrl.made'), T('ctrl.waitOthers')); break;
    }
  }

  /* ---------- views ---------- */
  function renderBar() {
    bar.innerHTML = '<span id="face"></span><b>' + esc(me.name || '') + '</b>' +
      '<span class="sp"></span><span id="net" class="net"></span><button id="fs" title="' + esc(T('ctrl.fullscreen')) + '">&#x26F6;</button>';
    var fe = document.getElementById('face');
    if (me.skin) { fe.appendChild(R.faceCanvas(me.skin, 30)); } else { fe.className = 'dot'; fe.style.background = me.color; }
    var fs = document.getElementById('fs');
    var el = document.documentElement, canFs = !!(el.requestFullscreen || el.webkitRequestFullscreen), standalone = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches);
    if (standalone) fs.style.display = 'none';                       // already opened from the home screen: no bars to hide
    fs.onclick = function () {
      if (!canFs) { flashLong(T('ctrl.fsIos')); return; }            // iPhone Safari has no Fullscreen API (iPad does)
      try { var p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el); if (p && p.then) p.then(function () { try { screen.orientation.lock('landscape').catch(function () {}); } catch (e) { /* ignore */ } }, function () {}); } catch (e) { /* ignore */ }
    };
  }

  function flashLong(t) {
    var f = document.createElement('div'); f.className = 'flash'; f.style.maxWidth = '80%'; f.style.fontSize = '14px'; f.textContent = t; main.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 6000);
  }
  function flash(t) {
    var f = document.createElement('div'); f.className = 'flash'; f.textContent = t; main.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1400);
  }
  function showOut(title, sub) {
    var o = document.createElement('div'); o.className = 'out';
    o.innerHTML = '<h2>' + title + '</h2><p>' + sub + '</p>';
    main.appendChild(o);
  }
  function resetInput() { ax = 0; jumpHeld = false; stick.x = 0; stick.y = 0; setGive(false); sendIn(); }

  // "new version" notice: shown on the lobby/between rounds, never while you are running
  function showUpdate() {
    var u = document.getElementById('upd'); if (!u) return;
    var on = U.update && U.update.available && st.phase !== 'run';
    if (on && !u.firstChild) {
      u.innerHTML = '<span class="ic">&#x21bb;</span><span class="tx"><b>' + esc(T('update.title')) + '</b><small>' + esc(T('update.sub')) + '</small></span><button id="reload" type="button">' + esc(T('update.reload')) + '</button>';
      document.getElementById('reload').onclick = function () { location.reload(); };
    }
    u.className = on ? 'upd' : 'hidden';
  }
  if (U.update) U.update.onChange(showUpdate);

  function fitCtrl() { var r = document.getElementById('ctrl'); if (!r) return; var vv = window.visualViewport, h = Math.round(vv ? vv.height : window.innerHeight); r.style.height = h + 'px'; }
  window.addEventListener('resize', fitCtrl); window.addEventListener('orientationchange', function () { setTimeout(fitCtrl, 250); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitCtrl);
  fitCtrl();

  function render() {
    resetInput();
    showUpdate();
    setTimeout(applyKeys, 0);
    switch (st.phase) {
      case 'join': renderJoin(); break;
      case 'lobby': renderLobby(); break;
      case 'pick': renderPick(); break;
      case 'place': renderPlace(); break;
      case 'run': renderRun(); break;
      case 'score': renderScore(); break;
      case 'gameover': renderOver(); break;
    }
  }

  function nickBox(id) {
    return '<label class="nl" for="' + id + '">' + esc(T('ctrl.nickLabel')) + '</label>' +
      '<input id="' + id + '" maxlength="14" placeholder="' + esc(T('ctrl.nickname')) + '" value="' + esc(myName) + '" autocomplete="off" autocapitalize="words" spellcheck="false">';
  }
  function renderJoin() {
    bar.innerHTML = '';
    main.innerHTML = '<div class="center"><img class="logo" src="assets/logo.svg" alt="' + esc(T('app.title')) + '">' + nickBox('nm') +
      '<button id="go" class="big">' + esc(T('ctrl.join')) + '</button><p id="msg"></p></div>';
    var go = document.getElementById('go'), nm = document.getElementById('nm');
    go.onclick = function () {
      myName = nm.value.replace(/\s+/g, ' ').trim().slice(0, 14); try { localStorage.setItem(NAMEN, myName); } catch (e) { /* ignore */ }
      go.disabled = true; connect();
    };
  }
  // the lobby is playable: same pad as the game, with a name button instead of GIVE UP
  function renderLobby() {
    giveHeld = false;
    main.innerHTML = '<div class="zones run"><div id="pad" class="zone pad"><div class="half l">&#9664;</div><div class="half r">&#9654;</div></div>' +
      '<div class="mid"><button id="psh" class="psh" type="button">' + esc(T('ctrl.push')) + '</button>' +
      '<button id="nmb" class="nmb" type="button"><span>&#9998;</span><b>' + esc(me.name || '') + '</b></button><small>' + esc(T('ctrl.lobbyHint')) + '</small></div>' +
      '<div id="jmp" class="zone jump"><div class="bigbtn">' + esc(T('ctrl.jump')) + '</div></div></div>';
    bindPad(document.getElementById('pad'));
    bindJump(document.getElementById('jmp'));
    bindPush();
    document.getElementById('nmb').onclick = openNameEditor;
  }
  function bindPush() {
    var psh = document.getElementById('psh');
    psh.addEventListener('pointerdown', function (e) { e.preventDefault(); psh.classList.add('on'); buzz(25); send({ t: 'push' }); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { psh.addEventListener(n, function () { psh.classList.remove('on'); }); });
  }
  function openNameEditor() {
    resetInput();
    var m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = '<div class="mbox"><div class="nick">' + nickBox('nm2') + '<button id="sv" class="big alt">' + esc(T('ctrl.save')) + '</button></div></div>';
    main.appendChild(m);
    var nm = document.getElementById('nm2'), sv = document.getElementById('sv');
    function close() { if (m.parentNode) m.parentNode.removeChild(m); }
    function save() {
      var v = nm.value.replace(/\s+/g, ' ').trim().slice(0, 14);
      if (v && v !== me.name) send({ t: 'rename', name: v });
      close();
    }
    sv.onclick = save;
    nm.onkeydown = function (e) { if (e.key === 'Enter') save(); };
    m.addEventListener('pointerdown', function (e) { if (e.target === m) close(); });
    nm.focus();
  }

  function waitingFor(active) {
    if (active) return false;
    main.innerHTML = '<div class="center"><h2>' + esc(T('ctrl.roundProgress')) + '</h2><p>' + esc(T('ctrl.nextRound')) + '</p></div>';
    return true;
  }

  // taken pieces stay where they are, greyed out with the taker's name, so the list never shifts under a thumb
  function paintTaken() {
    var cards = main.querySelectorAll('.card');
    (st.offers || []).forEach(function (o, i) {
      var cd = cards[i]; if (!cd) return;
      var gone = !!o.by; cd.classList.toggle('gone', gone); cd.disabled = gone;
      var tag = cd.querySelector('.takenTag');
      if (tag) { tag.textContent = gone ? T('ctrl.takenBy', { name: o.byName || '' }) : ''; tag.style.color = o.byColor || ''; }
    });
  }
  // in-place refresh: returns false when the grid on screen no longer matches (then the caller redraws)
  function updatePool() {
    var cards = main.querySelectorAll('.grid .card');
    if (!cards.length || cards.length !== (st.offers || []).length) return false;
    for (var i = 0; i < cards.length; i++) if (String(cards[i].getAttribute('data-oid')) !== String(st.offers[i].oid)) return false;
    paintTaken();
    return true;
  }
  function urgentPlace(valid) {
    var b = document.getElementById('plc'); if (!b) return;
    b.classList.add('urgent'); b.textContent = T('ctrl.placeNow');
    if (valid === false) flash(T('ctrl.warnMove'));
  }
  function renderPick() {
    if (waitingFor(st.active)) return;
    if (st.mine) {
      main.innerHTML = '<div class="center"><h2>' + esc(T('ctrl.youPicked')) + '</h2><canvas id="pic" width="200" height="120"></canvas><h2>' + esc(U.pieceName(st.mine)) + '</h2><p>' + esc(T('ctrl.waitingOthers')) + '</p></div>';
      R.pieceIcon(document.getElementById('pic'), st.mine, st.mineSlime);
      return;
    }
    var html = '<div class="head">' + esc(T('ctrl.pickTitle')) + '</div><div class="grid">';
    (st.offers || []).forEach(function (o) {
      var tip = U.pieceTip(o.type), isCoat = PIECES[o.type].kind === 'coat';
      html += '<button class="card ' + PIECES[o.type].cat + (isCoat ? ' coat' : '') + (o.by ? ' gone' : '') + '" data-oid="' + o.oid + '"' + (o.by ? ' disabled' : '') + '><canvas width="120" height="64"></canvas><span>' + esc(U.pieceName(o.type)) + '</span>' +
        (isCoat ? '<em class="onblock">' + esc(T('ctrl.onBlock')) + '</em>' : (tip ? '<small>' + esc(tip) + '</small>' : '')) + '<i class="takenTag"></i></button>';
    });
    main.innerHTML = html + '</div>';
    paintTaken();
    var cards = main.querySelectorAll('.card');
    clearInterval(coatTimer);
    coatTimer = setInterval(function () {                              // keeps the "drop it ON a block" arrow bobbing
      (st.offers || []).forEach(function (o, i) { if (cards[i] && PIECES[o.type].kind === 'coat' && cards[i].isConnected) R.pieceIcon(cards[i].querySelector('canvas'), o.type); });
      if (!cards[0] || !cards[0].isConnected) clearInterval(coatTimer);
    }, 120);
    (st.offers || []).forEach(function (o, i) {
      R.pieceIcon(cards[i].querySelector('canvas'), o.type, o.slime);
      cards[i].onclick = function () {
        if (cards[i].classList.contains('gone')) return;
        // instant local feedback; the host's answer (picked / pickfail) replaces this view
        buzz(20);
        var grid = main.querySelector('.grid');
        grid.classList.add('locked'); cards[i].classList.add('sel');
        var label = cards[i].querySelector('span'); if (label) label.textContent = T('ctrl.picking');
        send({ t: 'pick', oid: o.oid });
        setTimeout(function () {                 // no answer: unlock so the player can retry
          if (st.phase === 'pick' && !st.mine) renderPick();
        }, 2500);
      };
    });
  }

  function placeHint(type) {
    var def = PIECES[type], tip = U.pieceTip(type);
    if (def.kind === 'coat') return T('ctrl.hintCoat', { tip: tip });
    if (def.kind === 'bomb') return T('ctrl.hintBomb', { tip: tip });
    return tip ? T('ctrl.hintMoveTip', { tip: tip }) : T('ctrl.hintMove');
  }

  function renderPlace() {
    if (waitingFor(st.active)) return;
    if (!st.piece) { main.innerHTML = '<div class="center"><h2>' + esc(T('ctrl.noPiece')) + '</h2></div>'; return; }
    var name = U.pieceName(st.piece.type);
    if (st.placed) {
      main.innerHTML = '<div class="center"><h2>' + esc(T('ctrl.placed')) + '</h2><p>' + esc(T('ctrl.watchScreen')) + '</p></div>';
      return;
    }
    main.innerHTML = '<div class="pinfo"><canvas id="pic" width="90" height="54"></canvas><div><b>' + esc(name) + '</b><small>' + esc(placeHint(st.piece.type)) + '</small></div></div>' +
      '<div class="zones"><div id="stick" class="zone stick"><div class="hint">' + esc(T('ctrl.drag')) + '</div><div class="knob"></div></div>' +
      '<div class="zone btns"><button id="rot" class="big alt">' + esc(T('ctrl.rotate')) + '</button><button id="plc" class="big ok">' + esc(T('ctrl.place')) + '</button></div></div>';
    R.pieceIcon(document.getElementById('pic'), st.piece.type, st.piece.slime);
    bindStick(document.getElementById('stick'));
    document.getElementById('rot').onclick = function () { buzz(10); send({ t: 'rot' }); };
    document.getElementById('plc').onclick = function () { send({ t: 'place' }); };
    if (st.warn) urgentPlace();
  }

  function renderRun() {
    if (waitingFor(st.active)) return;
    giveHeld = false;
    main.innerHTML = '<div class="zones run"><div id="pad" class="zone pad"><div class="half l">&#9664;</div><div class="half r">&#9654;</div></div>' +
      '<div class="mid"><button id="psh" class="psh" type="button">' + esc(T('ctrl.push')) + '</button><button id="gup" class="gup" type="button"><span>' + T('ctrl.giveUp') + '</span></button><small>' + T('ctrl.giveUpHint') + '</small></div>' +
      '<div id="jmp" class="zone jump"><div class="bigbtn">' + esc(T('ctrl.jump')) + '</div></div></div>';
    bindPad(document.getElementById('pad'));
    bindJump(document.getElementById('jmp'));
    bindGiveUp(document.getElementById('gup'));
    bindPush();
  }

  function renderScore() {
    var d = st.delta;
    if (!d) { main.innerHTML = '<div class="center"><h2>' + esc(T('ctrl.roundOver')) + '</h2></div>'; return; }
    var lines = [];
    if (d.finish) lines.push(T('ctrl.sFinish', { n: d.finish }));
    if (d.speed) lines.push(T('ctrl.sSpeed', { n: d.speed }));
    if (d.solo) lines.push(T('ctrl.sSolo', { n: d.solo }));
    if (d.trap) lines.push(T('ctrl.sTrap', { n: d.trap }));
    main.innerHTML = '<div class="center"><h1>' + (d.total ? '+' + d.total : '+0') + '</h1><p>' + (lines.map(esc).join('<br>') || esc(d.finished ? T('ctrl.allFinished') : T('ctrl.noPoints'))) + '</p>' +
      '<h2>' + esc(T('ctrl.total', { s: st.score, t: st.target })) + '</h2><p>' + esc(T('ctrl.rank', { n: st.rank })) + '</p></div>';
  }

  function renderOver() {
    main.innerHTML = '<div class="center"><h1>' + esc(st.you ? T('ctrl.youWin') : T('ctrl.gameOver')) + '</h1><p>' + esc(T('ctrl.winner', { name: st.winner || '' })) + '</p></div>';
    if (st.you) buzz([100, 60, 100, 60, 200]);
  }

  /* ---------- touch controls ---------- */
  function sendIn() { send({ t: 'in', ax: ax, j: jumpHeld, q: ++inSeq }); lastInAt = Date.now(); }
  function setAx(v) { if (v === ax) return; ax = v; sendIn(); }

  function bindPad(el) {
    var id = null;
    function calc(e) {
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
      setAx(x < 0.5 ? -1 : 1); el.classList.toggle('l', x < 0.5); el.classList.toggle('r', x >= 0.5);
    }
    function end(e) { if (e.pointerId !== id) return; id = null; setAx(0); el.classList.remove('l', 'r'); }
    el.addEventListener('pointerdown', function (e) { if (id !== null) return; id = e.pointerId; el.setPointerCapture(id); calc(e); e.preventDefault(); });
    el.addEventListener('pointermove', function (e) { if (e.pointerId === id) calc(e); });
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  // "give up" (stuck? hold the ring button ~1.5s). The host owns the timer; the ring here is just feedback.
  function setGive(on) {
    if (on === giveHeld) return;
    giveHeld = on; send({ t: 'giveup', on: on });
    var el = document.getElementById('gup');
    if (el) el.classList.toggle('on', on);
    cancelAnimationFrame(giveRaf);
    function tick() {
      var e = document.getElementById('gup'); if (!e) return;
      var f = giveHeld ? Math.min(1, (performance.now() - giveStart) / GIVE_MS) : 0;
      e.style.setProperty('--p', f);
      if (giveHeld) giveRaf = requestAnimationFrame(tick);
    }
    if (on) { giveStart = performance.now(); buzz(15); tick(); } else tick();
  }
  function bindGiveUp(el) {
    var id = null;
    el.addEventListener('pointerdown', function (e) { if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch (x) { /* ignore */ } setGive(true); e.preventDefault(); });
    function end(e) { if (e.pointerId !== id) return; id = null; setGive(false); }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  function bindJump(el) {
    var id = null;
    function set(v) { if (jumpHeld === v) return; jumpHeld = v; el.classList.toggle('on', v); sendIn(); }
    el.addEventListener('pointerdown', function (e) { if (id !== null) return; id = e.pointerId; el.setPointerCapture(id); set(true); e.preventDefault(); });
    function end(e) { if (e.pointerId !== id) return; id = null; set(false); }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }

  function bindStick(el) {
    var id = null, ox = 0, oy = 0, knob = el.querySelector('.knob'), RAD = 60;
    function upd(e) {
      var dx = e.clientX - ox, dy = e.clientY - oy, len = Math.hypot(dx, dy), m = Math.min(1, len / RAD);
      if (len < 6) m = 0;
      stick.x = len ? dx / len * m : 0; stick.y = len ? dy / len * m : 0;
      knob.style.transform = 'translate(-50%,-50%) translate(' + (stick.x * RAD) + 'px,' + (stick.y * RAD) + 'px)';
    }
    function end(e) {
      if (e.pointerId !== id) return; id = null; stick.x = 0; stick.y = 0; knob.classList.remove('on');
    }
    el.addEventListener('pointerdown', function (e) {
      if (id !== null) return; id = e.pointerId; el.setPointerCapture(id);
      var r = el.getBoundingClientRect(); ox = e.clientX; oy = e.clientY;
      knob.style.left = (ox - r.left) + 'px'; knob.style.top = (oy - r.top) + 'px';
      knob.classList.add('on'); upd(e); e.preventDefault();
    });
    el.addEventListener('pointermove', function (e) { if (e.pointerId === id) upd(e); });
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }


  /* ---------- keyboard (handy for debugging from a desktop tab) ----------
   * run:   arrows / A D = move, Space / Up / W = jump, hold G = give up
   * place: arrows / WASD = move the piece, R = rotate, Enter or Space = place
   * pick:  1-9 = take that piece
   * join:  Enter in the name box joins                                           */
  var held = {};
  function isTyping(e) { var t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA'); }
  function k(e) { return e.key.length === 1 ? e.key.toLowerCase() : e.key; }
  function applyKeys() {
    var l = held.ArrowLeft || held.a, r = held.ArrowRight || held.d, u = held.ArrowUp || held.w, dn = held.ArrowDown || held.s;
    if (st.phase === 'run') {
      setAx((r ? 1 : 0) - (l ? 1 : 0));
      setGive(!!held.g);
      var j = !!(held[' '] || u);
      if (j !== jumpHeld) { jumpHeld = j; sendIn(); }
      var pad = document.getElementById('pad'), jb = document.getElementById('jmp');
      if (pad) { pad.classList.toggle('l', ax < 0); pad.classList.toggle('r', ax > 0); }
      if (jb) jb.classList.toggle('on', jumpHeld);
    } else if (st.phase === 'place') {
      var sx = (r ? 1 : 0) - (l ? 1 : 0), sy = (dn ? 1 : 0) - (u ? 1 : 0), m = Math.hypot(sx, sy) || 1;
      stick.x = sx / m; stick.y = sy / m;
    }
  }
  window.addEventListener('keydown', function (e) {
    if (isTyping(e)) { if (e.key === 'Enter') { var go = document.getElementById('go'); if (go && !go.disabled) go.click(); } return; }
    var key = k(e);
    if (key === ' ' || key.indexOf('Arrow') === 0) e.preventDefault();
    var fresh = !held[key]; held[key] = true;
    if (!fresh) return;
    if (st.phase === 'place') {
      if (key === 'r') { buzz(10); send({ t: 'rot' }); }
      else if (key === 'Enter' || key === ' ') send({ t: 'place' });
    } else if (st.phase === 'pick' && /^[1-9]$/.test(key)) {
      var cards = main.querySelectorAll('.card'), card = cards[+key - 1];
      if (card) card.click();
    }
    applyKeys();
  });
  window.addEventListener('keyup', function (e) { held[k(e)] = false; applyKeys(); });
  window.addEventListener('blur', function () { held = {}; applyKeys(); });
  window.__uchCtrl = { setState: function (s) { st = s; render(); }, stick: function () { return { x: stick.x, y: stick.y }; } };   // test hook

  if (LOCAL) {
    window.addEventListener('message', function (e) {
      if (e.source === parent && e.data && e.data.uch === 'toCtrl') onData(e.data.m);
    });
    window.addEventListener('keydown', function (e) {
      if (isTyping(e)) return;
      if (e.key === 'Escape') { parent.postMessage({ uch: 'escape' }, '*'); e.preventDefault(); }
      else if (e.key === 'c' && !e.repeat) { parent.postMessage({ uch: 'hide' }, '*'); e.preventDefault(); }
    });
  }

  // Input is sent when it changes AND repeated while held, so a dropped or late packet heals within ~50ms
  // (the host ignores anything older than the newest sequence number). Idle controllers stay quiet.
  setInterval(function () {
    if (!conn || !conn.open) return;
    var now = Date.now(), active = ax !== 0 || jumpHeld || stick.x !== 0 || stick.y !== 0;
    var changed = stick.x !== lastStick.x || stick.y !== lastStick.y;
    if (active || changed) calmUntil = now + 400;                   // keep repeating briefly after letting go, so the release gets through too
    if (!active && now > calmUntil) return;
    if (now - lastInAt >= 45) sendIn();
    lastStick = { x: stick.x, y: stick.y };
    send({ t: 'stick', x: +stick.x.toFixed(3), y: +stick.y.toFixed(3), q: inSeq });
  }, 50);

  // heartbeat + round-trip time: the host echoes the timestamp, we show the result as a small badge
  function badge() {
    var el = document.getElementById('net'); if (!el) return;
    el.textContent = rtt ? Math.round(rtt) + ' ms' + (route ? ' \u00b7 ' + route : '') : '';
    el.className = 'net ' + (rtt > 120 || route === 'relay' ? 'bad' : rtt > 60 ? 'mid' : 'ok');
  }
  function probeRoute() {                                              // is the data going straight over the wifi, or through a relay on the internet?
    try {
      var pc = conn && conn.peerConnection; if (!pc || !pc.getStats) return;
      pc.getStats().then(function (rep) {
        var pair = null, cands = {};
        rep.forEach(function (r) { if (r.type === 'local-candidate' || r.type === 'remote-candidate') cands[r.id] = r; });
        rep.forEach(function (r) { if (r.type === 'transport' && r.selectedCandidatePairId) pair = rep.get(r.selectedCandidatePairId); });
        if (!pair) rep.forEach(function (r) { if (r.type === 'candidate-pair' && (r.selected || (r.nominated && r.state === 'succeeded'))) pair = r; });
        if (!pair) return;
        var l = cands[pair.localCandidateId], rm = cands[pair.remoteCandidateId];
        route = (l && l.candidateType === 'relay') || (rm && rm.candidateType === 'relay') ? 'relay' : (l && l.candidateType === 'host' && rm && rm.candidateType === 'host') ? 'local' : 'direct';
        badge();
      });
    } catch (e) { /* ignore */ }
  }
  setInterval(function () { send({ t: 'ping', ts: Date.now(), rtt: Math.round(rtt), route: route }); }, 1000);
  setInterval(probeRoute, 5000);

  // keep the screen awake where the browser allows it (needs https on most phones; harmless otherwise)
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () {}); } catch (e) { /* ignore */ }

  render();
  if (LOCAL) setTimeout(function () { myName = myName || 'Debug'; connect(); }, 50);
})();
