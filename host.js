/* Scramble Party - HOST (the desktop tab you stream) */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search);
  if (qs.get('join') || !qs.get('host')) return; // controller mode is controller.js, the landing page is landing.js

  var U = window.UCH, R = U.R, TILE = U.TILE, W = U.W, H = U.H, PIECES = U.PIECES;
  var T = U.T;
  document.body.classList.add('host');
  var canvas = document.getElementById('stage');
  canvas.width = W; canvas.height = H;
  var ctx = canvas.getContext('2d');
  R.preloadSkins();

  var FIX = 1 / 60, GIVE_HOLD = 1.5;
  var players = [], byId = {}, byKey = {}, nextId = 1, uid = 0;
  var phase = 'lobby', phaseT = 0, round = 0, target = 50;
  var pieces = [], occ = U.makeOcc([]), layout = U.buildLayout([]);
  var pool = [], pickDone = null, placeDone = null, placeWarned = false;
  var sim = new U.Sim();
  // the lobby is a little playground: everybody who has joined can run around while waiting
  var LOBBY_PIECES = [
    { id: 1, type: 'plank5', gx: 7, gy: 19, r: 0, owner: 0 }, { id: 2, type: 'plank5', gx: 12, gy: 19, r: 0, owner: 0 },
    { id: 3, type: 'plank5', gx: 21, gy: 19, r: 0, owner: 0 }, { id: 4, type: 'plank5', gx: 26, gy: 19, r: 0, owner: 0 }, { id: 5, type: 'plank3', gx: 30, gy: 19, r: 0, owner: 0 },   // floor, with a 4-tile gap to jump
    { id: 6, type: 'plank5', gx: 9, gy: 16, r: 0, owner: 0 }, { id: 7, type: 'ladder', gx: 8, gy: 16, r: 0, owner: 0 },                                                          // ladder up to a ledge
    { id: 8, type: 'plank5', gx: 14, gy: 13, r: 0, owner: 0 }, { id: 9, type: 'plank3', gx: 19, gy: 10, r: 0, owner: 0 },                                                      // stairs of platforms
    { id: 10, type: 'conveyor', gx: 22, gy: 18, r: 0, owner: 0 }, { id: 11, type: 'plank5', gx: 27, gy: 15, r: 0, owner: 0 }
  ];
  var lobbySim = new U.Sim(), lobbyReady = false, lobbyAcc = 0, lobbyGone = {};
  var runState = 'count', runT = 0, runTime = 0, finishCd = null, endT = 0, acc = 0, lastResult = null;
  var particles = [], toasts = [], buttons = [], shake = 0, clock = 0, winner = null;
  var rings = [], fading = [], fadeLayout = null;
  var giveUps = 0;                       // players who gave up in the current/last run: makes the next pool kinder
  var peerState = 'connecting', peerErr = '';
  var hostId = U.room.newCode(), codeTries = 0;      // the short code players type or scan
  var lanIp = localStorage.getItem('uch_lan') || '';
  var keys = {};

  /* ---------------- networking ---------------- */
  var peer = null;
  function startPeer() {
    peer = new Peer(U.room.peerId(hostId));
    var me = peer;
    me.on('open', function () { peerState = 'ready'; });
    me.on('error', function (e) {
      if (e && e.type === 'unavailable-id' && codeTries++ < 8) {            // somebody else on the shared broker has this code: take another
        try { me.destroy(); } catch (x) { /* ignore */ }
        hostId = U.room.newCode(); peerState = 'connecting'; startPeer(); return;
      }
      peerState = 'error'; peerErr = e.type || String(e); console.warn('peer error', e);
    });
    me.on('disconnected', function () { setTimeout(function () { try { if (!me.destroyed) me.reconnect(); } catch (x) { /* ignore */ } }, 3000); });
    me.on('connection', function (conn) {
      var pl = null;
      conn.on('data', function (m) { pl = onMsg(conn, pl, m) || pl; });
      conn.on('close', function () { if (pl && pl.conn === conn) { pl.connected = false; onDisconnect(pl); } });
      conn.on('error', function () { if (pl && pl.conn === conn) { pl.connected = false; onDisconnect(pl); } });
    });
  }
  startPeer();

  function send(p, msg) { try { if (p.conn && p.conn.open) p.conn.send(msg); } catch (e) { /* ignore */ } }
  function active() { return players.filter(function (p) { return p.active && p.connected; }); }

  // nicknames: trimmed, no control characters, max 14 chars, and unique (a clash gets " 2", " 3"...)
  function cleanName(s) { return String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14).trim(); }
  function uniqueName(name, self) {
    var base = name, n = 1;
    function taken(nm) { return players.some(function (q) { return q !== self && q.name.toLowerCase() === nm.toLowerCase(); }); }
    while (taken(name)) { n++; var suf = ' ' + n; name = base.slice(0, 14 - suf.length).trim() + suf; }
    return name;
  }
  // local players (keyboard / gamepad) have no phone to type on, so their nickname is edited on the host screen and remembered
  function savedName(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function kindOf(p) { return p.kbd ? 'kbd' : p.pad ? 'pad' : 'phone'; }
  function localKey(p) { return 'uch_nm_' + (p.kbd ? 'kbd' : 'pad' + (p.padIndex || 0)); }
  function renameLocal(p) {
    var v = prompt(T('lobby.renamePrompt'), p.name); if (v == null) return;
    v = cleanName(v); if (!v) return;
    p.name = uniqueName(v, p); try { localStorage.setItem(localKey(p), p.name); } catch (e) { /* ignore */ }
  }
  function welcome(p) { send(p, { t: 'welcome', id: p.id, name: p.name, color: p.color, score: p.score, skin: p.skin }); }

  function addPlayer(key, name, conn, isKbd) {
    var id = nextId++, skin = R.skinFor(players.length);
    var p = {
      id: id, key: key, name: uniqueName(cleanName(name) || T('name.player', { n: id }), null), skin: skin, color: R.skinColor(skin),
      conn: conn, connected: true, kbd: !!isKbd, score: 0, active: false, lastSeen: Date.now(),
      input: { ax: 0, jump: false }, stick: { x: 0, y: 0 }, piece: null, placed: false,
      cx: W / 2, cy: H / 2, r: 0, pickedOid: null, delta: null, giveHeld: false, giveT: 0
    };
    players.push(p); byId[id] = p; byKey[key] = p;
    return p;
  }

  function onMsg(conn, pl, m) {
    if (!m || !m.t) return pl;
    if (m.t === 'hello') {
      var nm = cleanName(m.name);
      var p = byKey[m.key];
      if (p) {
        if (p.conn && p.conn !== conn) { try { p.conn.close(); } catch (e) { /* ignore */ } }
        p.conn = conn; p.connected = true; if (nm) p.name = uniqueName(nm, p);
      } else p = addPlayer(m.key, nm, conn);
      p.lastSeen = Date.now(); p.inSeq = 0; p.jumpPulse = false;       // a fresh controller starts counting from 1 again
      welcome(p);
      sendPhase(p);
      return p;
    }
    if (!pl) return pl;
    pl.lastSeen = Date.now();
    switch (m.t) {
      case 'push': pl.pushPulse = true; break;
      case 'ping': pl.rtt = +m.rtt || 0; pl.route = m.route || ''; if (m.ts) send(pl, { t: 'pong', ts: m.ts }); break;
      case 'rename': var rn = cleanName(m.name); if (rn) { pl.name = uniqueName(rn, pl); welcome(pl); } break;
      case 'in':
        if (m.q && pl.inSeq && m.q <= pl.inSeq && pl.inSeq - m.q < 100000) break;     // older than what we already have: ignore (late or duplicate packet)
        if (m.q) pl.inSeq = m.q;
        if (m.j && !pl.input.jump) pl.jumpPulse = true;                                // a tap shorter than one sim step still counts as a press
        pl.input = { ax: clampN(m.ax) | 0, jump: !!m.j }; pl.inAt = Date.now(); break;
      case 'giveup': pl.giveHeld = !!m.on; if (!m.on) pl.giveT = 0; break;
      case 'stick': if (m.q && pl.inSeq && m.q < pl.inSeq) break; pl.stick = { x: clampN(m.x), y: clampN(m.y) }; break;
      case 'rot': doRotate(pl); break;
      case 'place': doPlace(pl); break;
      case 'pick': doPick(pl, m.oid); break;
    }
    return pl;
  }
  function clampN(v) { v = +v || 0; return Math.max(-1, Math.min(1, v)); }

  function onDisconnect(p) {
    p.input = { ax: 0, jump: false }; p.stick = { x: 0, y: 0 }; p.giveHeld = false; p.giveT = 0;
    if (phase === 'run' && runState !== 'end') {
      var sp = sim.players.filter(function (s) { return s.id === p.id; })[0];
      if (sp && sp.alive && !sp.finished) { sp.alive = false; sp.cause = { type: 'dc', owner: 0 }; }
    }
  }

  function phaseMsg(p) {
    var base = { t: 'phase', phase: phase, active: !!p.active, round: round, target: target };
    if (phase === 'pick') {
      base.offers = remainingOffers();
      base.mine = p.pickedOid ? p.piece.type : null; base.dur = phaseT;
    } else if (phase === 'place') {
      base.piece = p.piece ? { type: p.piece.type, slime: p.piece.slime || null } : null; base.placed = p.placed; base.warn = placeWarned && !p.placed;
    } else if (phase === 'score') {
      base.delta = p.delta; base.score = p.score; base.rank = rankOf(p);
    } else if (phase === 'gameover') {
      base.winner = winner ? winner.name : ''; base.you = winner && winner.id === p.id;
    }
    return base;
  }
  function sendPhase(p) { send(p, phaseMsg(p)); }
  function rankOf(p) {
    var s = players.slice().sort(function (a, b) { return b.score - a.score; });
    return s.indexOf(p) + 1;
  }
  function setPhase(ph, dur) {
    phase = ph; phaseT = dur || 0;
    players.forEach(sendPhase);
  }

  /* ---------------- game flow ---------------- */
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function startGame() {
    players.forEach(function (p) { p.score = 0; });
    pieces = []; occ = U.makeOcc([]); layout = U.buildLayout(pieces); round = 0; winner = null; giveUps = 0;
    startRound();
  }

  function startRound() {
    if (!players.some(function (p) { return p.connected; })) { setPhase('lobby'); return; }
    round++;
    players.forEach(function (p) {
      p.active = p.connected; p.piece = null; p.placed = false; p.pickedOid = null; p.delta = null;
      p.input = { ax: 0, jump: false }; p.stick = { x: 0, y: 0 }; p.r = 0;
    });
    var gu = giveUps; giveUps = 0;
    pool = buildPool(Math.max(6, active().length + 3), gu);
    if (gu) toast(gu === 1 ? T('toast.gaveUpOne') : T('toast.gaveUpMany', { n: gu }), '#ffb86b');
    pickDone = null;
    setPhase('pick', 22);
  }

  // Finite pool: each piece can be taken once. Size = players + 3, so even the last picker
  // still has 4 pieces to choose from, and the pool always mixes platforms, hazards and helpers.
  // `gave` = how many players gave up (got stuck) last round. That makes the pool kinder: the table grows a little,
  // gets more plain "safe" platforms, and bombs become likelier (and bigger) so the mess can be cleared.
  var SAFE_PLATFORMS = ['plank3', 'plank5', 'block2', 'oneway', '*shape'];
  var SHAPE_SLOT = '*shape';             // one pool slot that turns into a random multi-cell platform (the nested pool)
  var SLIME_CHANCE = 0.22;                                               // share of platforms that arrive with one slimed block
  function buildPool(n, gave) {
    gave = Math.max(0, gave | 0);
    var extra = Math.min(gave, 2), base = n;
    n += extra;
    var shapes = Object.keys(PIECES).filter(function (t) { return PIECES[t].group === U.SHAPE_GROUP && U.HIDDEN_FROM_POOL.indexOf(t) < 0; });
    var all = Object.keys(PIECES).filter(function (t) { return !U.isBomb(t) && !PIECES[t].group && U.HIDDEN_FROM_POOL.indexOf(t) < 0; }), byCat = { platform: [], hazard: [], helper: [] }, picks = [];
    if (shapes.length) all.push(SHAPE_SLOT);
    all.forEach(function (t) { byCat[t === SHAPE_SLOT ? 'platform' : PIECES[t].cat].push(t); });
    var safeList = SAFE_PLATFORMS.filter(function (t) { return t !== SHAPE_SLOT || shapes.length; });
    function take(list, k) { shuffle(list.slice()).slice(0, k).forEach(function (t) { picks.push(t); }); }
    take(byCat.platform, 2); take(byCat.hazard, 2); take(byCat.helper, 1);
    var safe = shuffle(safeList.filter(function (t) { return picks.indexOf(t) < 0; }));
    for (var s = 0; s < extra; s++) picks.push(safe.length ? safe.pop() : safeList[(Math.random() * safeList.length) | 0]);
    var guaranteed = picks.length;
    var rest = shuffle(all.filter(function (t) { return picks.indexOf(t) < 0; }));
    while (picks.length < n) { if (!rest.length) rest = shuffle(all.slice()); picks.push(rest.pop()); }
    // chaos: usually one bomb per round (more at big tables, and after anyone gave up). Bombs replace non-guaranteed slots.
    var chance = Math.min(1, 0.55 + 0.2 * gave), nb = ((base / 8) | 0) + (Math.random() < chance ? 1 : 0) + (gave >= 3 ? 1 : 0);
    var bigger = Math.min(0.3, 0.1 * gave), bombs = ['bomb1', 'bomb2', 'bomb3'];
    for (var b = 0; b < nb && guaranteed + b < picks.length; b++) {
      var roll = Math.random();
      picks[picks.length - 1 - b] = roll < 0.5 - bigger ? bombs[0] : roll < 0.85 ? bombs[1] : bombs[2];
    }
    var np = picks.filter(function (t) { return t === 'portal'; }).length;     // a lone portal does nothing: a table with one gets a second
    if (np === 1) {
      for (var pi = picks.length - 1; pi >= guaranteed; pi--) if (!/^bomb/.test(picks[pi]) && picks[pi] !== 'portal') { picks[pi] = 'portal'; np = 2; break; }
      for (pi = picks.length - 1; np === 1 && pi >= guaranteed; pi--) if (picks[pi] !== 'portal') { picks[pi] = 'portal'; np = 2; }      // no plain slot left: it takes a bomb's
      if (np === 1) {                                                          // no room for a second one: swap the lone portal for another helper
        var alt = Object.keys(U.PIECES).filter(function (t) { return U.PIECES[t].cat === 'helper' && t !== 'portal' && picks.indexOf(t) < 0; });
        picks[picks.indexOf('portal')] = alt.length ? alt[(Math.random() * alt.length) | 0] : 'fan';
      }
    }
    var bag = shuffle(shapes.slice());                                   // resolve each shaped-platform slot, avoiding repeats while we can
    picks = picks.map(function (t) { if (t !== SHAPE_SLOT) return t; if (!bag.length) bag = shuffle(shapes.slice()); return bag.pop(); });
    return shuffle(picks).map(function (t, i) { return { oid: i + 1, type: t, by: null, slime: Math.random() < SLIME_CHANCE ? U.randomSlimeCell(t) : null }; });
  }
  // the whole table, in a fixed order: taken pieces stay on the list (greyed out, with who took them) so cards never jump around under a thumb
  function remainingOffers() {
    return pool.map(function (x) { var q = x.by ? byId[x.by] : null; return { oid: x.oid, type: x.type, slime: x.slime || null, by: x.by || 0, byName: q ? q.name : '', byColor: q ? q.color : '' }; });
  }
  // a phone that stopped answering (asleep, wifi dropped) must not hold up the whole table
  function present(p) { return p.kbd || (p.pad && p.connected) || (p.connected && Date.now() - p.lastSeen < 8000); }

  function doPick(p, oid) {
    if (phase !== 'pick' || !p.active) return;
    if (p.pickedOid) { send(p, { t: 'picked', type: p.piece.type, slime: p.piece.slime || null }); return; }   // resync
    var o = pool.filter(function (x) { return x.oid === oid; })[0];
    if (!o || o.by) { send(p, { t: 'pickfail', offers: remainingOffers() }); return; }
    o.by = p.id; p.pickedOid = oid; p.piece = { type: o.type, slime: o.slime || null };
    send(p, { t: 'picked', type: o.type, slime: o.slime || null });
    var offers = remainingOffers();
    players.forEach(function (q) { send(q, { t: 'pool', offers: offers }); });
  }

  function finishPick() {
    active().forEach(function (p) {
      if (p.pickedOid) return;
      var rem = pool.filter(function (o) { return !o.by; });
      if (!rem.length) return;
      var o = rem[(Math.random() * rem.length) | 0];
      o.by = p.id; p.pickedOid = o.oid; p.piece = { type: o.type, slime: o.slime || null };
    });
    startPlace();
  }

  function startPlace() {
    active().forEach(function (p) {
      p.placed = false; p.r = 0;
      p.cx = W / 2 + (Math.random() - 0.5) * 240; p.cy = H / 2 + (Math.random() - 0.5) * 120;
    });
    placeDone = null; placeWarned = false;
    setPhase('place', 35);
  }

  // time is up: a piece that is hovering over a valid spot gets placed there, so forgetting to press PLACE costs nothing
  function autoPlaceAll() {
    active().forEach(function (p) {
      if (!p.piece || p.placed) return;
      var s = U.snap(p.piece.type, p.r, p.cx, p.cy);
      if (canPlaceNow(p.piece.type, s.gx, s.gy, p.r)) { doPlace(p); if (p.placed) toast(T('toast.autoPlaced', { name: p.name }), '#9fb0ea'); }
    });
  }

  function doRotate(p) {
    if (phase !== 'place' || !p.active || !p.piece || p.placed) return;
    p.r = U.cycleRot(p.piece.type, p.r);
  }

  function canPlaceNow(type, gx, gy, r) {
    if (U.isBomb(type)) { var bd = U.dims(PIECES[type], r); return gx >= 0 && gy >= 0 && gx + bd.w <= U.COLS && gy + bd.h <= U.ROWS; }
    return U.isCoat(type) ? U.canPlaceCoat(pieces, type, gx, gy, r) : U.canPlace(occ, type, gx, gy, r);
  }

  function doPlace(p) {
    if (phase !== 'place' || !p.active || !p.piece || p.placed) return;
    var s = U.snap(p.piece.type, p.r, p.cx, p.cy);
    if (!canPlaceNow(p.piece.type, s.gx, s.gy, p.r)) { send(p, { t: 'placed', ok: false }); return; }
    var isCoat = U.isCoat(p.piece.type), isSlime = isCoat && PIECES[p.piece.type].coat === 'slime';
    var glueCount = isSlime ? U.previewLinks(pieces, p.piece.type, s.gx, s.gy, p.r).length : 0;
    var def = PIECES[p.piece.type];
    if (isCoat && def.single && def.w > 1) {              // a strip lands as separate 1x1 coats, only on the cells that are valid
      var cells = U.coatValidCells(pieces, p.piece.type, s.gx, s.gy, p.r);
      cells.forEach(function (cl) { pieces.push({ id: ++uid, type: def.single, gx: cl[0], gy: cl[1], r: 0, owner: p.id, color: p.color }); });
      p.placed = true; layout = U.buildLayout(pieces);
      var cc = { slime: '#58dc46', ice: '#9fe3ff', spike: '#e8505b' }[def.coat];
      cells.forEach(function (cl) { burst((cl[0] + 0.5) * TILE, (cl[1] + 0.5) * TILE, cc, 14); });
      if (isSlime && glueCount) toast(T('toast.glued', { name: p.name }), '#8ef07a');
      send(p, { t: 'placed', ok: true }); return;
    }
    var pc = { id: ++uid, type: p.piece.type, gx: s.gx, gy: s.gy, r: p.r, owner: p.id, color: p.color };
    if (U.isBomb(pc.type)) { p.placed = true; detonateNow(pc, p); send(p, { t: 'placed', ok: true }); return; }   // bombs go off right away and are used up
    pieces.push(pc); U.stamp(occ, pc); p.placed = true;
    if (p.piece.slime) {                                                  // the slimed block becomes a real slime blob on that cell (it glues to neighbours like any slime)
      var sc = U.rotCell(PIECES[pc.type], p.piece.slime, pc.r);
      pieces.push({ id: ++uid, type: 'slime', gx: pc.gx + sc[0], gy: pc.gy + sc[1], r: 0, owner: p.id, color: p.color });
    }
    layout = U.buildLayout(pieces);
    var d = U.dims(PIECES[pc.type], pc.r);
    var coatCol = { slime: '#58dc46', ice: '#9fe3ff', spike: '#e8505b' }[PIECES[p.piece.type].coat];
    burst((s.gx + d.w / 2) * TILE, (s.gy + d.h / 2) * TILE, coatCol || p.color, isCoat ? 22 : 14);
    if (isSlime && glueCount) toast(T('toast.glued', { name: p.name }), '#8ef07a');
    else if (!isCoat) {
      var gg = layout.groupOf[pc.id];
      if (gg && (gg.pieces.length > 1 || gg.hasWorld)) toast(T('toast.stuck', { name: p.name }), '#8ef07a');
    }
    send(p, { t: 'placed', ok: true });
  }

  // a bomb goes off the moment it is placed: whatever is in range is removed for good, and the bomb is used up
  function detonateNow(bomb, p) {
    var res = U.detonate(pieces.concat([bomb])), n = res.destroyed.length;
    res.destroyed.forEach(function (pc) { fading.push({ pc: pc, ttl: 0.7 }); });
    fadeLayout = layout;
    res.blasts.forEach(function (b) {
      rings.push({ x: b.cx, y: b.cy, r: 0, max: b.r, t: 0 });
      burst(b.cx, b.cy, '#ffb86b', 40); burst(b.cx, b.cy, '#fff2c4', 18);
    });
    res.destroyed.forEach(function (pc) {
      var d = U.dims(PIECES[pc.type], pc.r);
      burst((pc.gx + d.w / 2) * TILE, (pc.gy + d.h / 2) * TILE, pc.color || '#9fb0ea', 26);
    });
    pieces.length = 0; res.pieces.forEach(function (pc) { pieces.push(pc); });
    occ = U.makeOcc(pieces); layout = U.buildLayout(pieces);
    shake = Math.max(shake, 18);
    var only = res.destroyed.filter(function (pc) { return !U.isCoat(pc.type); }).length;
    toast(only ? T('toast.boomHit' + (only === 1 ? '1' : 'N') + (n > only ? 'c' : ''), { name: p.name, n: only }) : T('toast.boomNone', { name: p.name }), '#ffb86b');
  }

  function startRun() {
    var act = active();
    if (!act.length) { setPhase('lobby'); return; }
    sim.setup(pieces, act.map(function (p) { return { id: p.id }; }));
    sim.layout.groups.forEach(function (g) {
      if (!g.jammed.length) return;
      toast(T(g.hasWorld ? 'toast.groundLocked' : 'toast.jammed'), '#ffd166');
    });
    act.forEach(function (p) { p.input = { ax: 0, jump: false }; p.giveHeld = false; p.giveT = 0; p.jumpPulse = false; p.pushPulse = false; });
    runState = 'count'; runT = 3; runTime = 0; finishCd = null; acc = 0; endT = 0; lastResult = null;
    setPhase('run', 0);
  }

  function endRun() {
    lastResult = U.scoreRound(sim.players);
    sim.players.forEach(function (sp) {
      var p = byId[sp.id], r = lastResult.res[sp.id];
      p.delta = r; p.score += r.total;
    });
    if (lastResult.everyone) toast(T('toast.everyone'), '#f2c94c');
    setPhase('score', 9);
  }

  function backToLobby() { players.forEach(function (p) { p.active = false; }); pieces = []; occ = U.makeOcc([]); layout = U.buildLayout(pieces); setPhase('lobby'); }

  function afterScore() {
    var top = Math.max.apply(null, players.map(function (p) { return p.score; }));
    if (top >= target) {
      var leaders = players.filter(function (p) { return p.score === top; });
      if (leaders.length === 1) { winner = leaders[0]; setPhase('gameover', 0); confetti(); return; }
      toast(T('toast.tied'), '#f2c94c');
    }
    startRound();
  }

  /* ---------------- effects ---------------- */
  function burst(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, s = 60 + Math.random() * 260;
      particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, life: 0.5 + Math.random() * 0.6, max: 1.1, color: color, size: 2 + Math.random() * 4 });
    }
  }
  function confetti() {
    for (var i = 0; i < 160; i++) {
      particles.push({ x: Math.random() * W, y: -20 - Math.random() * 200, vx: (Math.random() - 0.5) * 80, vy: 80 + Math.random() * 200,
        life: 4 + Math.random() * 3, max: 7, color: 'hsl(' + ((Math.random() * 360) | 0) + ',80%,60%)', size: 4 + Math.random() * 5, grav: 0 });
    }
  }
  function toast(text, color) { toasts.push({ text: text, color: color || '#fff', ttl: 3.2 }); if (toasts.length > 4) toasts.shift(); }

  function handleEvents() {
    var ev = sim.events; sim.events = [];
    ev.forEach(function (e) {
      if (e.body) {                                                      // loose objects (anvils): dust, sparks and a little shake
        if (e.type === 'thud') { burst(e.x, e.y + 14, '#b9c0d4', 10); shake = Math.max(shake, e.v > 500 ? 6 : 3); }
        else if (e.type === 'crushed' || e.type === 'swallowed') burst(e.x, e.y, '#8d97ad', 14);
        else if (e.type === 'bounce') burst(e.x, e.y + 12, '#3ddc84', 8);
        else if (e.type === 'ballbounce') burst(e.x, e.y + 20, '#e8ecff', 4);
        else if (e.type === 'pop') { burst(e.x, e.y, '#ff5a5a', 10); burst(e.x, e.y, '#ffd23c', 8); burst(e.x, e.y, '#4aa8ff', 8); shake = Math.max(shake, 2); }
        else if (e.type === 'dash') burst(e.x, e.y, '#7fe3ff', 8);
        else if (e.type === 'cannon') { burst(e.x, e.y, '#ffe27a', 12); shake = Math.max(shake, 4); }
        else if (e.type === 'boom') { burst(e.x, e.y, '#ffd24a', 28); burst(e.x, e.y, '#ff6a3c', 22); burst(e.x, e.y, '#6b6f80', 14); shake = Math.max(shake, 14); }
        else if (e.type === 'launch') { var ld = [[0, 1], [-1, 0], [0, -1], [1, 0]][e.di & 3]; burst(e.x + ld[0] * 18, e.y + ld[1] * 18, '#d9dde8', 14); shake = Math.max(shake, 3); }
        else if (e.type === 'portal-in' || e.type === 'portal-out') burst(e.x, e.y, '#50c3ff', 12);
        else if (e.type === 'portal-open') [e.a, e.b].forEach(function (ix, n) { var po = sim.portals[ix]; if (po && po.o) burst(po.o.cx, po.o.cy, '#50c3ff', 16); });
        return;
      }
      var p = byId[e.id]; if (!p) return;
      if (e.type === 'portal-in' || e.type === 'portal-out') { burst(e.x, e.y, '#50c3ff', 12); if (e.type === 'portal-out') rumble(p, 0.15, 0.1, 80); return; }
      if (e.type === 'death' && e.cause === 'giveup') {
        burst(e.x, e.y, p.color, 14); send(p, { t: 'died' }); rumble(p, 0.2, 0.3, 120); toast(T('toast.gaveUp', { name: p.name }), '#c9d3ff');
      } else if (e.type === 'death') {
        burst(e.x, e.y, p.color, 28); shake = 7; send(p, { t: 'died' }); rumble(p, 0.9, 0.5, 260);
        var o = byId[e.owner];
        if (o && o !== p) toast(T('toast.trap', { name: p.name, owner: o.name }), o.color);
      } else if (e.type === 'cannon') {
        burst(e.x, e.y, '#ffe27a', 16); shake = Math.max(shake, 5);
      } else if (e.type === 'push') {
        burst(e.tx - e.dir * 10, e.ty, '#ffe08a', 12); var tp = byId[e.to]; if (tp) rumble(tp, 0.5, 0.3, 120);
      } else if (e.type === 'dash') {
        burst(e.x, e.y, '#7fe3ff', 10);
      } else if (e.type === 'gem') {
        burst(e.x, e.y, '#7ff0ff', 18); burst(e.x, e.y, '#b48cff', 8); rumble(p, 0.2, 0.5, 160); toast(T('toast.gem', { name: p.name }), p.color);
      } else if (e.type === 'finish') {
        burst(e.x, e.y, '#f2c94c', 30); send(p, { t: 'finished', order: e.order }); rumble(p, 0.3, 0.8, 300);
        toast(T('toast.goal', { name: p.name }), p.color);
      }
    });
  }

  /* ---------------- update ---------------- */
  function applyKeyboard() {
    var k = players.filter(function (p) { return p.kbd; })[0];
    if (!k) return;
    var ax = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0);
    var j = !!(keys[' '] || keys.ArrowUp || keys.w);
    k.input = { ax: ax, jump: j, ay: keys.ArrowDown || keys.s ? 1 : 0 };
    k.stick = { x: ax, y: (keys.ArrowDown || keys.s ? 1 : 0) - (keys.ArrowUp || keys.w ? 1 : 0) };
    k.giveHeld = !!keys.g; if (!k.giveHeld) k.giveT = 0;
  }

  /* ---------------- gamepads (PS4 / DualSense / Xbox...) ---------------- */
  var padSeen = {};
  function padPlayers() { return players.filter(function (p) { return p.pad; }); }
  function pickCols() { var n = pool.length; return Math.min(n, n > 10 ? 6 : 5); }
  function padSelect(p, dx, dy) {                       // move the highlight over the cards that are still free
    var free = function (i) { return pool[i] && !pool[i].by; }, cur = -1, i;
    for (i = 0; i < pool.length; i++) if (pool[i].oid === p.selOid) cur = i;
    if (cur < 0 || !free(cur)) { cur = -1; for (i = 0; i < pool.length; i++) if (free(i)) { cur = i; break; } }
    if (cur < 0) return;
    var step = dx || dy * pickCols(), j = cur + step;
    while (step && j >= 0 && j < pool.length && !free(j)) j += step;
    if (step && j >= 0 && j < pool.length) cur = j;
    p.selOid = pool[cur].oid;
  }
  function applyGamepads(dt) {
    if (!(U.pad && U.pad.supported)) return;
    var seen = {};
    U.pad.poll(dt).forEach(function (g) {
      var key = 'pad' + g.index, p = byKey[key];
      seen[key] = true;
      if (!p) {
        if (!g.any) return;                                              // joins on the first button press
        p = addPlayer(key, savedName('uch_nm_pad' + g.index) || T('name.pad', { n: g.index + 1 }), null, false); p.pad = true; g.ok = false; g.start = false;
      }
      p.pad = true; p.padIndex = g.index; p.rumble = g.rumble; p.lastSeen = Date.now();
      if (!p.connected) p.connected = true;
      p.input = { ax: g.ax, jump: g.jump };
      p.stick = { x: g.sx, y: g.sy };
      p.giveHeld = g.give; if (!g.give) p.giveT = 0;
      if (phase === 'lobby') { if (g.rot || g.back) p.pushPulse = true; if (g.start && players.some(function (q) { return q.connected; })) startGame(); }
      else if (phase === 'score') { if (g.ok || g.start) afterScore(); }
      else if (phase === 'gameover') { if (g.ok || g.start) backToLobby(); }
      else if (phase === 'pick' && p.active && !p.pickedOid) {
        if (g.nav.x || g.nav.y) padSelect(p, g.nav.x, g.nav.y); else if (!pool.some(function (o) { return o.oid === p.selOid && !o.by; })) padSelect(p, 0, 0);
        if (g.ok && p.selOid) doPick(p, p.selOid);
      } else if (phase === 'run' && p.active) {
        if (g.rot || g.back) p.pushPulse = true;                         // Square / Circle shove
      } else if (phase === 'place' && p.active) {
        if (g.rot) doRotate(p);
        if (g.ok) doPlace(p);
      }
    });
    padPlayers().forEach(function (p) {                                   // unplugged / out of range
      if (!seen['pad' + p.padIndex] && p.connected) { p.connected = false; onDisconnect(p); }
    });
  }
  function rumble(p, strong, weak, ms) { if (p && p.pad && p.rumble) p.rumble(strong, weak, ms); }

  // what every player is pressing right now (phones: repeated state, with taps that were shorter than a step still counted)
  function buildInputs() {
    var inputs = {};
    players.forEach(function (p) {
      var inp = p.connected ? p.input : { ax: 0, jump: false };
      if (p.connected && !p.kbd && !p.pad && (inp.ax || inp.jump) && p.inAt && Date.now() - p.inAt > 1200) inp = p.input = { ax: 0, jump: false };   // a held key stops repeating when the phone dies: let go
      inputs[p.id] = p.jumpPulse ? { ax: inp.ax, jump: true } : inp;
      if (p.pushPulse) inputs[p.id] = Object.assign({}, inputs[p.id], { push: true });
    });
    return inputs;
  }
  // one-shot presses (jump taps, shoves) are used up by the first sim step of the frame
  function clearPulses(inputs) {
    players.forEach(function (p) {
      if (p.jumpPulse) { p.jumpPulse = false; if (!p.input.jump) inputs[p.id] = p.input; }
      if (p.pushPulse) { p.pushPulse = false; inputs[p.id] = Object.assign({}, inputs[p.id], { push: false }); }
    });
  }

  /* ---------------- lobby playground ---------------- */
  function lobbyPlayers() { return players.filter(function (p) { return p.connected; }); }
  function lobbySync() {
    if (!lobbyReady) { lobbySim.setup(LOBBY_PIECES, []); lobbyReady = true; }
    var want = {}; lobbyPlayers().forEach(function (p) { want[p.id] = true; if (!lobbySim.players.some(function (q) { return q.id === p.id; })) lobbySim.addPlayer(p.id); });
    lobbySim.players.slice().forEach(function (q) { if (!want[q.id]) lobbySim.removePlayer(q.id); });
  }
  function lobbyUpdate(dt) {
    lobbySync();
    lobbyAcc += dt;
    var inputs = buildInputs(), first = true;
    while (lobbyAcc >= FIX) { lobbySim.step(FIX, inputs); lobbyAcc -= FIX; if (first) { first = false; clearPulses(inputs); } }
    lobbySim.events.splice(0).forEach(function (e) {
      var p = byId[e.id]; if (!p || e.body) return;
      if (e.type === 'death') { burst(e.x, e.y, p.color, 22); rumble(p, 0.4, 0.3, 140); }
      else if (e.type === 'finish') { burst(e.x, e.y, '#f2c94c', 30); rumble(p, 0.3, 0.8, 240); toast(T('lobby.reached', { name: p.name }), p.color); }
      else if (e.type === 'push') { burst(e.tx - e.dir * 10, e.ty, '#ffe08a', 12); var tp = byId[e.to]; if (tp) rumble(tp, 0.5, 0.3, 120); }
    });
    lobbySim.players.forEach(function (sp) {                              // fall, get hit or reach the flag: back to the start after a moment
      if (sp.alive && !sp.finished) { lobbyGone[sp.id] = 0; return; }
      lobbyGone[sp.id] = (lobbyGone[sp.id] || 0) + dt;
      if (lobbyGone[sp.id] > (sp.finished ? 1.6 : 1.0)) { lobbyGone[sp.id] = 0; lobbySim.respawn(sp); }
    });
  }

  function update(dt) {
    clock += dt; shake = Math.max(0, shake - dt * 30);
    particles = particles.filter(function (p) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.grav == null ? 700 : p.grav + 90) * dt; return p.life > 0;
    });
    toasts = toasts.filter(function (t) { t.ttl -= dt; return t.ttl > 0; });
    rings = rings.filter(function (g) { g.t += dt; g.r = g.max * Math.min(1, g.t / 0.35); return g.t < 0.6; });
    fading = fading.filter(function (f) { f.ttl -= dt; return f.ttl > 0; });
    applyKeyboard();
    applyGamepads(dt);

    if (phase === 'lobby') lobbyUpdate(dt);
    else if (phase === 'pick') {
      phaseT -= dt;
      var act = active().filter(present);
      if (act.length && act.every(function (p) { return p.pickedOid; })) { if (pickDone === null) pickDone = 0.8; }
      if (pickDone !== null) { pickDone -= dt; if (pickDone <= 0) { pickDone = null; finishPick(); return; } }
      if (phaseT <= 0) finishPick();
    } else if (phase === 'place') {
      phaseT -= dt;
      active().forEach(function (p) {
        if (!p.piece || p.placed) return;
        var sx = p.stick.x, sy = p.stick.y, m = Math.min(1, Math.hypot(sx, sy));
        var sp = 260 + 560 * m * m;
        if (m > 0) { p.cx = U.clamp(p.cx + sx / m * m * sp * dt, 0, W); p.cy = U.clamp(p.cy + sy / m * m * sp * dt, 0, H); }
      });
      var a2 = active().filter(present);
      if (a2.every(function (p) { return !p.piece || p.placed; })) { if (placeDone === null) placeDone = 0.9; }
      if (placeDone !== null) { placeDone -= dt; if (placeDone <= 0) { placeDone = null; startRun(); return; } }
      if (!placeWarned && phaseT <= 6) {                                         // last seconds: nudge everyone who still holds a piece
        placeWarned = true;
        active().forEach(function (p) { if (p.piece && !p.placed) { var s0 = U.snap(p.piece.type, p.r, p.cx, p.cy); send(p, { t: 'warn', valid: canPlaceNow(p.piece.type, s0.gx, s0.gy, p.r) }); } });
      }
      if (phaseT <= 0) { autoPlaceAll(); startRun(); }
    } else if (phase === 'run') {
      if (runState === 'count') {
        runT -= dt; if (runT <= 0) runState = 'go';
      } else if (runState === 'go') {
        runTime += dt;
        acc += dt;
        var inputs = buildInputs(), firstStep = true;
        while (acc >= FIX) { sim.step(FIX, inputs); acc -= FIX; if (firstStep) { firstStep = false; clearPulses(inputs); } }

        sim.players.forEach(function (sp) {                       // hold-to-give-up: a full ring ends your run
          var gp = byId[sp.id];
          if (!gp) return;
          if (gp.giveHeld && sp.alive && !sp.finished) {
            gp.giveT += dt;
            if (gp.giveT >= GIVE_HOLD) { gp.giveT = 0; gp.giveHeld = false; giveUps++; sim.kill(sp, 'giveup', 0); }
          } else gp.giveT = 0;
        });
        handleEvents();
        if (sim.finishCount > 0 && finishCd === null) finishCd = 10;
        if (finishCd !== null) finishCd -= dt;
        if (sim.activeCount() === 0 || runTime >= 50 || (finishCd !== null && finishCd <= 0)) { runState = 'end'; endT = 1.6; }
      } else {
        endT -= dt; handleEvents();
        if (endT <= 0) endRun();
      }
    } else if (phase === 'score') {
      phaseT -= dt; if (phaseT <= 0) afterScore();
    }
  }

  /* ---------------- drawing ---------------- */
  function txt(s, x, y, size, color, align, stroke) {
    ctx.font = 'bold ' + size + 'px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'alphabetic';
    if (stroke) { ctx.lineWidth = Math.max(3, size / 6); ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.strokeText(s, x, y); }
    ctx.fillStyle = color || '#fff'; ctx.fillText(s, x, y);
  }
  function panel(x, y, w, h, fill) { ctx.fillStyle = fill || 'rgba(12,16,34,.88)'; R.rr(ctx, x, y, w, h, 14); ctx.fill(); }
  function button(x, y, w, h, label, fn, color) {
    ctx.fillStyle = color || '#4f7cff'; R.rr(ctx, x, y, w, h, 10); ctx.fill();
    txt(label, x + w / 2, y + h / 2 + 7, 20, '#fff');
    buttons.push({ x: x, y: y, w: w, h: h, fn: fn });
  }

  function drawChips() {
    var cw = 140, ch = 24, per = 3;
    players.forEach(function (p, i) {
      var x = 8 + (i % per) * (cw + 6), y = 8 + Math.floor(i / per) * (ch + 5);
      ctx.fillStyle = p.connected ? 'rgba(10,14,30,.7)' : 'rgba(10,14,30,.35)'; R.rr(ctx, x, y, cw, ch, 8); ctx.fill();
      if (!R.drawFace(ctx, p.skin, x + 13, y + 13, 20)) { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x + 12, y + 12, 6, 0, 7); ctx.fill(); }
      txt(p.name, x + 28, y + 17, 13, '#fff', 'left');
      R.deviceIcon(ctx, kindOf(p), x + 28 + ctx.measureText(p.name).width + 11, y + 12, 12, 'rgba(185,196,238,.8)');
      txt(String(p.score), x + cw - 8, y + 17, 14, '#f2c94c', 'right');
    });
  }

  function banner(title, sub) {
    panel(W / 2 - 190, 8, 380, sub ? 58 : 40, 'rgba(10,14,30,.75)');
    txt(title, W / 2, 36, 24, '#fff');
    if (sub) txt(sub, W / 2, 57, 14, '#b9c4ee');
  }

  var qrCache = {};
  function drawQR(text, x, y, size) {
    if (!qrCache[text]) { var qr = qrcode(0, 'M'); qr.addData(text); qr.make(); qrCache[text] = qr; }
    var qr2 = qrCache[text], n = qr2.getModuleCount(), cell = size / (n + 2);
    ctx.fillStyle = '#fff'; R.rr(ctx, x, y, size, size, 8); ctx.fill();
    ctx.fillStyle = '#111';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr2.isDark(r, c)) ctx.fillRect(x + (c + 1) * cell, y + (r + 1) * cell, Math.ceil(cell), Math.ceil(cell));
  }

  function joinUrl() {
    var h = location.hostname, base;
    if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]') {
      if (!lanIp) return null;
      base = location.protocol + '//' + lanIp + (location.port ? ':' + location.port : '') + location.pathname;
    } else base = location.origin + location.pathname;
    return base + '?join=' + hostId;
  }

  var logoImg = new Image(); logoImg.src = 'assets/logo.svg';
  function drawLobby() {
    // the arena (drawn in draw()) is the star: only a thin dimming, and compact panels in the corners above where anyone can reach
    ctx.fillStyle = 'rgba(8,10,24,.35)'; ctx.fillRect(0, 0, W, H);
    if (logoImg.complete && logoImg.naturalWidth) { var lw = 270, lh = lw * 1024 / 1536; ctx.drawImage(logoImg, W / 2 - lw / 2, -6, lw, lh); }
    else txt(T('app.title').toUpperCase(), W / 2, 84, 54, '#f2c94c', 'center', true);
    txt(T('lobby.playHint'), W / 2, 184, 17, '#e6ebff', 'center', true);

    // join panel (left)
    panel(14, 14, 236, 292);
    txt(T('lobby.joinTitle'), 132, 40, 18, '#fff');
    var url = joinUrl();
    if (peerState === 'error') {
      txt(T('lobby.peerError', { err: peerErr }), 132, 120, 13, '#ff8a8a');
      txt(T('lobby.needNet'), 132, 144, 13, '#c9d3ff');
    } else if (peerState === 'connecting') {
      txt(T('lobby.connecting'), 132, 150, 16, '#c9d3ff');
    } else if (!url) {
      txt(T('lobby.localhost1'), 132, 90, 12, '#ffd08a'); txt(T('lobby.localhost2'), 132, 106, 12, '#ffd08a');
      txt(T('lobby.localhost3'), 132, 130, 11, '#c9d3ff'); txt(T('lobby.localhost4'), 132, 145, 11, '#c9d3ff');
      button(42, 170, 180, 40, T('lobby.setWifi'), function () {
        var v = prompt(T('lobby.wifiPrompt'), lanIp || '');
        if (v != null) { lanIp = v.trim(); localStorage.setItem('uch_lan', lanIp); }
      }, '#c9831f');
    } else {
      drawQR(url, 42, 52, 180);
      ctx.font = 'bold 40px "Trebuchet MS", "Segoe UI", sans-serif'; ctx.textAlign = 'center';
      var cw2 = 34, cx0 = 132 - (hostId.length - 1) * cw2 / 2;
      for (var ci = 0; ci < hostId.length; ci++) { ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(hostId[ci], cx0 + ci * cw2, 270); ctx.fillStyle = '#f2c94c'; ctx.fillText(hostId[ci], cx0 + ci * cw2, 270); }
      txt(T('lobby.orCode'), 132, 244, 12, '#c9d3ff');
      txt(url.replace(/^https?:\/\//, '').replace(/\?.*$/, ''), 132, 294, 11, '#9fb0ea');
    }

    // players, target score and START (right, under the full-screen button)
    var px = 1010, pw = 256, py = 58, conn = players.filter(function (p) { return p.connected; }).length;
    var shown = players.slice(0, 7), rows = Math.max(2, shown.length), ey = py + 50 + rows * 31 + (players.length > 7 || (U.pad && U.pad.supported && !padPlayers().length) ? 18 : 0);
    panel(px, py, pw, ey - py + 96);
    txt(T('lobby.players', { n: conn }), px + pw / 2, py + 26, 18, '#fff');
    shown.forEach(function (p, i) {
      var x = px + 10, y = py + 38 + i * 31;
      ctx.fillStyle = p.connected ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.03)'; R.rr(ctx, x, y, pw - 20, 27, 8); ctx.fill();
      if (!R.drawFace(ctx, p.skin, x + 15, y + 14, 30)) { ctx.fillStyle = p.color; R.rr(ctx, x + 6, y + 5, 12, 17, 4); ctx.fill(); }
      txt(p.name, x + 34, y + 19, 15, p.connected ? '#fff' : '#7b84a8', 'left');
      var nw = ctx.measureText(p.name).width, dc = p.connected ? '#9fb0ea' : '#566';
      R.deviceIcon(ctx, kindOf(p), x + 34 + nw + 14, y + 14, 15, dc);
      if (!p.kbd && !p.pad && p.connected && p.rtt) {                    // phones: live round-trip time (green fast, red slow or relayed)
        var pc2 = p.rtt > 120 || p.route === 'relay' ? '#ff8a80' : p.rtt > 60 ? '#f2c94c' : '#7be0a0';
        txt(Math.round(p.rtt) + ' ms' + (p.route === 'relay' ? ' relay' : ''), x + pw - 26, y + 18, 11, pc2, 'right');
      }
      if (p.kbd || p.pad) {                                              // local players: click/tap the row to change the nickname
        R.drawPencil(ctx, x + 34 + nw + 36, y + 14, 13, 'rgba(159,176,234,.6)');
        buttons.push({ x: x, y: y, w: pw - 20, h: 27, fn: function () { renameLocal(p); } });
      }
    });
    if (!players.length) txt(T('lobby.waiting'), px + pw / 2, py + 80, 15, '#7b84a8');
    if (players.length > 7) txt(T('lobby.more', { n: players.length - 7 }), px + pw / 2, ey - 8, 13, '#9fb0ea');
    else if (U.pad && U.pad.supported && !padPlayers().length) txt(T('lobby.padHint'), px + pw / 2, ey - 8, 11, '#7b84a8');
    txt(T('lobby.target'), px + 70, ey + 26, 14, '#c9d3ff');
    button(px + 128, ey + 6, 32, 28, '-', function () { target = Math.max(20, target - 10); }, '#39406a');
    txt(String(target), px + 184, ey + 27, 20, '#f2c94c');
    button(px + 206, ey + 6, 32, 28, '+', function () { target = Math.min(200, target + 10); }, '#39406a');
    button(px + 20, ey + 44, pw - 40, 38, T('lobby.start'), startGame, '#2fb36e');
  }

  function drawPickScreen() {
    ctx.fillStyle = 'rgba(8,10,24,.82)'; ctx.fillRect(0, 0, W, H);
    txt(T('pick.title'), W / 2, 62, 40, '#fff', 'center', true);
    txt(T('pick.sub', { s: Math.ceil(Math.max(0, phaseT)) }), W / 2, 92, 18, '#c9d3ff');
    var n = pool.length, cols = Math.min(n, n > 10 ? 6 : 5), rows = Math.ceil(n / cols);
    var cw = Math.min(210, (W - 160) / cols - 12), chh = Math.min(150, (H - 260) / rows - 12);
    var totW = cols * (cw + 12) - 12, x0 = (W - totW) / 2, y0 = 120;
    pool.forEach(function (o, i) {
      var x = x0 + (i % cols) * (cw + 12), y = y0 + ((i / cols) | 0) * (chh + 12);
      var owner = o.by ? byId[o.by] : null;
      var mouseP = mousePlayer(), hot = false;
      if (!owner && mouseP && mouseP.active && !mouseP.pickedOid) {
        hot = mouse.x >= x && mouse.x <= x + cw && mouse.y >= y && mouse.y <= y + chh;
        buttons.push({ x: x, y: y, w: cw, h: chh, fn: function () { doPick(mouseP, o.oid); } });
      }
      ctx.fillStyle = hot ? 'rgba(143,168,255,.28)' : 'rgba(255,255,255,.08)'; R.rr(ctx, x, y, cw, chh, 12); ctx.fill();
      if (hot) { ctx.strokeStyle = '#8fa8ff'; ctx.lineWidth = 3; R.rr(ctx, x, y, cw, chh, 12); ctx.stroke(); }
      var tip = U.pieceTip(o.type), showTip = tip && chh >= 105;
      R.drawPieceFit(ctx, o.type, x, y + 4, cw, chh - (showTip ? 44 : 30), null, o.slime);
      var cat = PIECES[o.type].cat;
      if (PIECES[o.type].kind === 'coat' && !owner) { ctx.fillStyle = '#ffd24a'; R.rr(ctx, x + 6, y + 6, 100, 20, 10); ctx.fill(); txt(T('pick.onBlock'), x + 56, y + 21, 12, '#2a2208', 'center'); }
      txt(U.pieceName(o.type), x + cw / 2, y + chh - (showTip ? 24 : 10), 15, cat === 'hazard' ? '#ff9aa2' : cat === 'helper' ? '#8ef0b8' : cat === 'chaos' ? '#ffb86b' : '#b9c4ee');
      if (showTip) txt(tip, x + cw / 2, y + chh - 8, 11, '#9fb0ea');
      players.forEach(function (q, qi) {                                  // gamepad highlight
        if (!q.pad || !q.active || q.pickedOid || q.selOid !== o.oid || owner) return;
        var ins = 3 + qi % 3 * 3;
        ctx.strokeStyle = q.color; ctx.lineWidth = 4; R.rr(ctx, x + ins, y + ins, cw - ins * 2, chh - ins * 2, 10); ctx.stroke();
        R.drawFace(ctx, q.skin, x + 16 + qi % 4 * 18, y + 16, 22);
      });
      if (owner) {
        ctx.fillStyle = 'rgba(8,10,24,.7)'; R.rr(ctx, x, y, cw, chh, 12); ctx.fill();
        ctx.strokeStyle = owner.color; ctx.lineWidth = 4; R.rr(ctx, x, y, cw, chh, 12); ctx.stroke();
        txt(owner.name, x + cw / 2, y + chh / 2 + 6, 20, owner.color, 'center', true);
      }
    });
    var act = active(), waiting = act.filter(function (p) { return !p.pickedOid && present(p); });
    if (waiting.length) txt(T('pick.waitingFor', { names: waiting.slice(0, 8).map(function (p) { return p.name; }).join(', ') + (waiting.length > 8 ? '...' : '') }), W / 2, H - 40, 18, '#9fb0ea');
  }

  // big, high-contrast cursor for TVs: white outline, player colour, scaled up, with a pulsing halo
  function cursorShape(x, y, color) {
    var k = 1.9, pulse = 0.5 + 0.5 * Math.sin(clock * 6);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = color; ctx.globalAlpha = 0.25 + 0.2 * pulse; ctx.beginPath(); ctx.arc(8 * k, 11 * k, 20 + 5 * pulse, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    ctx.scale(k, k); ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.lineTo(6, 17); ctx.lineTo(11, 27); ctx.lineTo(15, 25); ctx.lineTo(10, 15); ctx.lineTo(17, 15); ctx.closePath();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = color; ctx.fill();
    ctx.restore();
  }
  function labelPill(text, x, y, color, size) {
    ctx.save(); ctx.font = '700 ' + size + 'px system-ui, sans-serif'; var w = ctx.measureText(text).width + 18, hh = size + 10;
    ctx.fillStyle = 'rgba(8,10,24,.85)'; R.rr(ctx, x - w / 2, y - hh / 2, w, hh, hh / 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 3; R.rr(ctx, x - w / 2, y - hh / 2, w, hh, hh / 2); ctx.stroke(); ctx.restore();
    txt(text, x, y + size * 0.35, size, '#fff', 'center');
  }
  // cells a coat could land on (cached: recomputed only when the pieces change)
  var landCache = { key: '', cells: [] };
  function landCells(type) {
    var def = PIECES[type], one = def.single || type, key = one + ':' + pieces.length + ':' + uid;
    if (landCache.key !== key) {
      landCache.key = key; landCache.cells = [];
      for (var gy = 0; gy < U.ROWS; gy++) for (var gx = 0; gx < U.COLS; gx++) if (U.canPlaceCoat(pieces, one, gx, gy, 0)) landCache.cells.push([gx, gy]);
    }
    return landCache.cells;
  }

  function drawPlaceLayer() {
    var coatMine = active().filter(function (p) { return p.piece && !p.placed && U.isCoat(p.piece.type); })[0];
    if (coatMine) {                                                        // coats must sit ON something: light up every block that can take one
      var lp = 0.35 + 0.25 * Math.sin(clock * 5);
      landCells(coatMine.piece.type).forEach(function (c) {
        ctx.fillStyle = 'rgba(255,255,255,' + (lp * 0.5).toFixed(2) + ')'; ctx.fillRect(c[0] * TILE, c[1] * TILE, TILE, TILE);
        ctx.strokeStyle = 'rgba(255,255,255,' + lp.toFixed(2) + ')'; ctx.lineWidth = 2; ctx.strokeRect(c[0] * TILE + 1, c[1] * TILE + 1, TILE - 2, TILE - 2);
      });
    }
    active().forEach(function (p) {
      if (!p.piece || p.placed) return;
      var s = U.snap(p.piece.type, p.r, p.cx, p.cy), ok = canPlaceNow(p.piece.type, s.gx, s.gy, p.r);
      var d = U.dims(PIECES[p.piece.type], p.r), isCoat = U.isCoat(p.piece.type), isSlime = isCoat && PIECES[p.piece.type].coat === 'slime';
      R.drawPiece(ctx, { type: p.piece.type, gx: s.gx, gy: s.gy, r: p.r, color: p.color, slime: p.piece.slime }, clock, { alpha: ok ? 0.75 : 0.35, ghost: true, frozen: isSlime ? U.frozenMapFor(pieces, p.piece.type, s.gx, s.gy, p.r) : null });
      if (isCoat && PIECES[p.piece.type].single && d.w > 1) {          // strips: show which cells would stay (the rest are ignored)
        var vc = U.coatValidCells(pieces, p.piece.type, s.gx, s.gy, p.r), good = {};
        vc.forEach(function (cl) { good[cl[0] + ',' + cl[1]] = 1; });
        for (var yy = s.gy; yy < s.gy + d.h; yy++) for (var xx = s.gx; xx < s.gx + d.w; xx++) if (!good[xx + ',' + yy]) { ctx.fillStyle = 'rgba(255,60,60,.4)'; ctx.fillRect(xx * TILE, yy * TILE, TILE, TILE); }
        if (vc.length && vc.length < d.w * d.h) txt(T('place.partial'), (s.gx + d.w / 2) * TILE, s.gy * TILE - 40, 15, '#ffd08a', 'center', true);
      }
      if (isSlime && ok) U.previewLinks(pieces, p.piece.type, s.gx, s.gy, p.r).forEach(function (l) { R.linkBlob(ctx, l, 0.85); });   // shows what it would glue
      if (isCoat && !ok) txt(T(PIECES[p.piece.type].coat === 'spike' ? 'place.mustSitNoSpike' : 'place.mustSit'), (s.gx + d.w / 2) * TILE, s.gy * TILE - 40, 15, '#ff8a8a', 'center', true);
      var gcx = (s.gx + d.w / 2) * TILE, gcy = (s.gy + d.h / 2) * TILE, gp = 0.5 + 0.5 * Math.sin(clock * 6);
      ctx.save(); ctx.strokeStyle = ok ? p.color : '#ff4d4d'; ctx.lineWidth = 3; ctx.globalAlpha = 0.5;                  // pulsing halo so you can find your piece in a crowd
      ctx.strokeRect(s.gx * TILE - 4 - 4 * gp, s.gy * TILE - 4 - 4 * gp, d.w * TILE + 8 + 8 * gp, d.h * TILE + 8 + 8 * gp); ctx.restore();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.strokeRect(s.gx * TILE, s.gy * TILE, d.w * TILE, d.h * TILE);
      ctx.strokeStyle = ok ? p.color : '#ff4d4d'; ctx.lineWidth = 4; ctx.setLineDash([10, 6]);
      ctx.strokeRect(s.gx * TILE, s.gy * TILE, d.w * TILE, d.h * TILE); ctx.setLineDash([]);
      if (Math.hypot(p.cx - gcx, p.cy - gcy) > 40) {                          // cursor and piece can be far apart: connect them
        ctx.save(); ctx.strokeStyle = p.color; ctx.globalAlpha = 0.7; ctx.lineWidth = 3; ctx.setLineDash([3, 7]); ctx.beginPath(); ctx.moveTo(p.cx, p.cy); ctx.lineTo(gcx, gcy); ctx.stroke(); ctx.restore();
      }
      labelPill(p.name, gcx, Math.max(16, s.gy * TILE - 18), p.color, 17);
      if (phaseT <= 6) {                                                      // countdown: tell the player what will happen at zero
        var secs = Math.max(1, Math.ceil(phaseT));
        if (ok) labelPill(T('place.autoIn', { s: secs }), gcx, Math.min(H - 16, (s.gy + d.h) * TILE + 20), '#8ef0b8', 17);
        else labelPill(T('place.notPlaced'), gcx, Math.min(H - 16, (s.gy + d.h) * TILE + 20), '#ff6a74', 17);
      }
      if (!ok) { ctx.fillStyle = 'rgba(255,60,60,.25)'; ctx.fillRect(s.gx * TILE, s.gy * TILE, d.w * TILE, d.h * TILE); }
    });
    active().forEach(function (p) {
      if (!p.piece || p.placed) return;
      cursorShape(p.cx, p.cy, p.color);
    });
  }

  function draw() {
    buttons = [];
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    // while building, show every group at rest (slime is placed against that pose); while running, use the sim's clock
    var inLobby = phase === 'lobby' && lobbyReady, ws = inLobby ? lobbySim : sim, wp = inLobby ? LOBBY_PIECES : pieces;
    var running = ((phase === 'run' || phase === 'score') && sim.layout) || inLobby;
    var tWorld = running ? ws.t : clock, poseT = running ? null : 0, L = running ? ws.layout : layout;
    R.drawBase(ctx, clock);
    wp.forEach(function (pc) { R.drawPiece(ctx, pc, tWorld, { layout: L, poseT: poseT, sim: running ? ws : null }); });
    fading.forEach(function (f) { R.drawPiece(ctx, f.pc, clock, { layout: fadeLayout, poseT: 0, alpha: Math.max(0, f.ttl / 0.7) * 0.8, noRing: true, noDot: true }); });
    R.drawLinks(ctx, L, tWorld, poseT);
    if (running) { R.drawFlames(ctx, ws, tWorld); R.drawZaps(ctx, ws, tWorld); R.drawFans(ctx, ws, tWorld); }
    rings.forEach(function (g) {
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - g.t / 0.6);
      ctx.fillStyle = 'rgba(255,200,110,.35)'; ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff2c4'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, 7); ctx.stroke();
      ctx.restore();
    });

    if (phase === 'run' || inLobby) {
      ws.arrows.forEach(function (a) { R.drawArrow(ctx, a); });
      ws.players.forEach(function (sp) {
        var p = byId[sp.id]; if (!p) return;
        if (sp.alive && !sp.finished && !sp.cannon) R.drawPlayer(ctx, sp, p.color, p.name, { skin: p.skin });
        if (sp.alive && !sp.finished && p.giveT > 0.05) R.drawGiveUp(ctx, sp.x + sp.w + 17, sp.y + 14, Math.min(1, p.giveT / GIVE_HOLD), p.color);
      });
    }
    if (phase === 'place') drawPlaceLayer();

    particles.forEach(function (q) {
      ctx.globalAlpha = Math.max(0, Math.min(1, q.life / (q.max * 0.5)));
      ctx.fillStyle = q.color; ctx.fillRect(q.x, q.y, q.size, q.size);
    });
    ctx.globalAlpha = 1;
    ctx.restore();

    if (phase === 'lobby') drawLobby();
    else {
      drawChips();
      if (phase === 'pick') drawPickScreen();
      if (phase === 'place') {
        banner(T('place.banner', { s: Math.ceil(Math.max(0, phaseT)) }), T('round.sub', { n: round, t: target }));
      }
      if (phase === 'run') drawRunOverlay();
      if (phase === 'score') drawScore();
      if (phase === 'gameover') drawGameOver();
    }

    if (phase === 'lobby') drawFsButton();
    drawUpdateNotice();
    // toasts
    toasts.forEach(function (t, i) {
      ctx.globalAlpha = Math.min(1, t.ttl);
      txt(t.text, W / 2, H - 28 - i * 28, 20, t.color, 'center', true);
    });
    ctx.globalAlpha = 1;
  }

  // "new version" notice. Only in the lobby is there a button (reloading mid-game would throw the game away).
  var updSeen = 0;
  function refreshIcon(cx, cy, r, col) {
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI * 0.15, Math.PI * 1.35); ctx.stroke();
    var a = Math.PI * 1.35, ex = cx + Math.cos(a) * r, ey = cy + Math.sin(a) * r;      // arrow head at the end of the arc
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a + Math.PI / 2);
    ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(6, 3); ctx.lineTo(-6, 3); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.restore();
  }
  function drawUpdateNotice() {
    if (!(U.update && U.update.available)) { updSeen = 0; return; }
    if (!updSeen) updSeen = performance.now();
    var k = Math.min(1, (performance.now() - updSeen) / 350), e = 1 - Math.pow(1 - k, 3);          // slide-in
    if (phase === 'lobby') {
      var w = 500, h = 54, x = W / 2 - w / 2, y = 638 + (1 - e) * 30;
      ctx.save(); ctx.globalAlpha = e;
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
      var g = ctx.createLinearGradient(x, y, x + w, y); g.addColorStop(0, '#1d2547'); g.addColorStop(1, '#2a2f5c');
      ctx.fillStyle = g; R.rr(ctx, x, y, w, h, 16); ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(255,200,90,.55)'; ctx.lineWidth = 2; R.rr(ctx, x, y, w, h, 16); ctx.stroke();
      ctx.fillStyle = '#f2b13c'; ctx.beginPath(); ctx.arc(x + 32, y + h / 2, 19, 0, 7); ctx.fill();
      refreshIcon(x + 32, y + h / 2, 8, '#1d2547');
      txt(T('update.title'), x + 64, y + 24, 18, '#fff', 'left');
      txt(T('update.sub'), x + 64, y + 43, 13, '#b9c4ee', 'left');
      var pulse = 1 + Math.sin(clock * 5) * 0.03;
      ctx.translate(x + w - 70, y + h / 2); ctx.scale(pulse, pulse); ctx.translate(-(x + w - 70), -(y + h / 2));
      button(x + w - 124, y + 9, 108, 36, T('update.reload'), function () { location.reload(); }, '#2fb36e');
      ctx.restore();
    } else if (phase !== 'run') {
      ctx.save(); ctx.globalAlpha = e;
      var label = T('update.later'), tw;
      ctx.font = 'bold 13px "Trebuchet MS", "Segoe UI", sans-serif'; tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(12,16,34,.8)'; R.rr(ctx, W - tw - 56, H - 40, tw + 44, 28, 14); ctx.fill();
      ctx.fillStyle = '#f2b13c'; ctx.beginPath(); ctx.arc(W - tw - 38, H - 26, 5, 0, 7); ctx.fill();
      txt(label, W - 20, H - 21, 13, '#ffd08a', 'right');
      ctx.restore();
    }
  }

  function drawRunOverlay() {
    var sub = T('run.round', { n: round });
    if (finishCd !== null && runState === 'go') sub = T('run.hurry', { s: Math.max(0, Math.ceil(finishCd)) });
    banner(T(runState === 'count' ? 'run.getReady' : runState === 'end' ? 'run.time' : 'run.go'), sub);
    if (runState === 'count') {
      var n = Math.ceil(runT);
      txt(String(n), W / 2, H / 2 + 30, 160, '#f2c94c', 'center', true);
    } else if (runState === 'go' && runTime < 0.8) {
      ctx.globalAlpha = 1 - runTime / 0.8; txt(T('run.go'), W / 2, H / 2 + 30, 160, '#4fd18b', 'center', true); ctx.globalAlpha = 1;
    }
    if (runState === 'end') txt(T('run.roundOver'), W / 2, H / 2, 64, '#fff', 'center', true);
  }

  function drawScore() {
    ctx.fillStyle = 'rgba(8,10,24,.85)'; ctx.fillRect(0, 0, W, H);
    txt(T('score.title', { n: round }), W / 2, 62, 40, '#fff', 'center', true);
    var rows = players.filter(function (p) { return p.delta; }).sort(function (a, b) { return b.score - a.score; });
    var rh = Math.min(48, (H - 190) / Math.max(1, rows.length)), y0 = 100;
    rows.forEach(function (p, i) {
      var y = y0 + i * rh, d = p.delta;
      ctx.fillStyle = 'rgba(255,255,255,.07)'; R.rr(ctx, 140, y, W - 280, rh - 6, 10); ctx.fill();
      if (!R.drawFace(ctx, p.skin, 164, y + rh / 2 + 2, Math.min(44, rh))) { ctx.fillStyle = p.color; R.rr(ctx, 156, y + 6, 16, rh - 18, 4); ctx.fill(); }
      txt(String(i + 1) + '.', 200, y + rh / 2 + 4, 18, '#9fb0ea', 'right');
      txt(p.name, 212, y + rh / 2 + 4, 20, '#fff', 'left');
      var parts = [];
      if (d.finish) parts.push(T('score.finish', { n: d.finish }));
      if (d.speed) parts.push(T('score.speed', { n: d.speed }));
      if (d.solo) parts.push(T('score.solo', { n: d.solo }));
      if (d.trap) parts.push(T('score.trap', { n: d.trap }));
      if (d.gem) parts.push(T('score.gem', { n: d.gem }));
      var line = parts.length ? parts.join('   ') : T(d.finished ? 'score.finishedNoPts' : 'score.noPts');
      txt(line, 480, y + rh / 2 + 4, 15, d.total ? '#8ef0b8' : '#7b84a8', 'left');
      // progress bar
      var bx = 820, bw = 330, frac = Math.min(1, p.score / target);
      ctx.fillStyle = 'rgba(255,255,255,.12)'; R.rr(ctx, bx, y + rh / 2 - 8, bw, 14, 7); ctx.fill();
      ctx.fillStyle = p.color; if (frac > 0) { R.rr(ctx, bx, y + rh / 2 - 8, Math.max(14, bw * frac), 14, 7); ctx.fill(); }
      txt(String(p.score), bx + bw + 40, y + rh / 2 + 6, 22, '#f2c94c', 'right');
    });
  }

  function drawGameOver() {
    ctx.fillStyle = 'rgba(8,10,24,.8)'; ctx.fillRect(0, 0, W, H);
    txt(T('over.winner'), W / 2, 200, 56, '#f2c94c', 'center', true);
    if (winner) {
      if (!R.drawFace(ctx, winner.skin, W / 2, 312, 170)) { ctx.fillStyle = winner.color; R.rr(ctx, W / 2 - 40, 240, 80, 110, 16); ctx.fill(); }
      txt(winner.name, W / 2, 410, 54, winner.color, 'center', true);
      txt(T('over.points', { n: winner.score }), W / 2, 450, 24, '#c9d3ff');
    }
    var sorted = players.slice().sort(function (a, b) { return b.score - a.score; }).slice(0, 8);
    sorted.forEach(function (p, i) { txt((i + 1) + '. ' + p.name + '  ' + p.score, W / 2, 500 + i * 22, 16, '#9fb0ea'); });
    button(W / 2 - 110, H - 80, 220, 52, T('over.back'), backToLobby, '#2fb36e');
  }

  /* ---------------- debug controller overlay (press C) ----------------
   * The phone controller page embedded in this tab. It talks to the game with postMessage instead of PeerJS,
   * so it needs no phone, no wifi and no internet, but it runs the exact same controller code and message protocol. */
  var dbg = { box: null, frame: null, conn: null, pl: null, open: false };
  function toggleDbg(force) {
    if (!dbg.box) {
      var box = document.createElement('div'); box.id = 'dbgbox';
      box.innerHTML = '<div class="dbghead"><span>Debug controller &middot; C hides &middot; Esc gives the keys back to the game</span><button type="button" id="dbgx">&times;</button></div>';
      var fr = document.createElement('iframe'); fr.id = 'dbgframe';
      fr.src = location.pathname + '?join=' + hostId + '&local=1&dbg=1';
      box.appendChild(fr); document.body.appendChild(box);
      dbg.box = box; dbg.frame = fr;
      dbg.conn = { open: true, close: function () {}, send: function (m) { try { fr.contentWindow.postMessage({ uch: 'toCtrl', m: m }, '*'); } catch (e) { /* ignore */ } } };
      document.getElementById('dbgx').onclick = function () { toggleDbg(false); };
    }
    dbg.open = force == null ? !dbg.open : force;
    dbg.box.style.display = dbg.open ? 'block' : 'none';
    if (dbg.open) setTimeout(function () { try { dbg.frame.contentWindow.focus(); } catch (e) { /* ignore */ } }, 60);
    else { try { dbg.frame.blur(); } catch (e) { /* ignore */ } window.focus(); }
  }
  window.addEventListener('message', function (e) {
    if (!dbg.frame || e.source !== dbg.frame.contentWindow || !e.data) return;
    if (e.data.uch === 'toHost') dbg.pl = onMsg(dbg.conn, dbg.pl, e.data.m) || dbg.pl;
    else if (e.data.uch === 'hide') toggleDbg(false);
    else if (e.data.uch === 'escape') { try { dbg.frame.blur(); } catch (x) { /* ignore */ } window.focus(); }
  });

  /* ---------------- input & loop ---------------- */
  // canvas is letterboxed (object-fit: contain); convert a mouse event to game coordinates
  // size the canvas to the *visible* window: on phones 100vh includes the address bar, which cut the bottom off
  function fit() { var vv = window.visualViewport; canvas.style.width = Math.round(vv ? vv.width : window.innerWidth) + 'px'; canvas.style.height = Math.round(vv ? vv.height : window.innerHeight) + 'px'; }
  fit(); window.addEventListener('resize', fit); window.addEventListener('orientationchange', function () { setTimeout(fit, 250); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);

  // full screen (Android/desktop browsers; iPhone Safari can't, so it gets a hint about Add to Home Screen)
  var docEl = document.documentElement;
  var fsCan = !!(docEl.requestFullscreen || docEl.webkitRequestFullscreen);
  function isFs() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function toggleFs() {
    try {
      if (isFs()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      var p = (docEl.requestFullscreen || docEl.webkitRequestFullscreen).call(docEl, { navigationUI: 'hide' });
      var lock = function () { try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(function () { /* not allowed here */ }); } catch (e) { /* ignore */ } };
      if (p && p.then) p.then(lock, function () { /* refused */ }); else lock();
    } catch (e) { /* ignore */ }
  }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(fit, 100); }); });
  function drawFsButton() {
    var touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    if (!fsCan) { if (touch) txt(T('fs.iosHint'), W - 14, 24, 12, '#9fb0ea', 'right'); return; }
    var on = isFs(), label = T(on ? 'fs.exit' : 'fs.enter'), w = 56 + label.length * 7.5, x = W - w - 14, y = 12;
    button(x, y, w, 36, '', toggleFs, on ? '#39406a' : '#2d3668');
    ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    var ix = x + 22, iy = y + 18, a = 8, c = on ? 3 : 7;                      // corner brackets: pointing out = enter, pointing in = exit
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (d) {
      var cx = ix + d[0] * c, cy = iy + d[1] * c, o = on ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(cx - d[0] * 5 * o, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - d[1] * 5 * o); ctx.stroke();
    });
    ctx.restore();
    txt(label, x + 40, y + 24, 14, '#fff', 'left');
  }

  var mouse = { x: -1, y: -1 };
  function toGame(e) {
    var r = canvas.getBoundingClientRect();
    var scale = Math.min(r.width / W, r.height / H), ox = (r.width - W * scale) / 2, oy = (r.height - H * scale) / 2;
    return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
  }
  function mousePlayer() { return players.filter(function (p) { return p.kbd; })[0]; }
  function placing(p) { return p && phase === 'place' && p.active && p.piece && !p.placed; }

  canvas.addEventListener('mousemove', function (e) {
    var g = toGame(e); mouse.x = g.x; mouse.y = g.y;
    var p = mousePlayer();
    if (placing(p)) { p.cx = U.clamp(g.x, 0, W); p.cy = U.clamp(g.y, 0, H); }
  });
  canvas.addEventListener('mouseleave', function () { mouse.x = -1; mouse.y = -1; });

  canvas.addEventListener('click', function (e) {
    var g = toGame(e), x = g.x, y = g.y;
    mouse.x = x; mouse.y = y;
    for (var i = buttons.length - 1; i >= 0; i--) {
      var b = buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.fn(); return; }
    }
    var p = mousePlayer();
    if (placing(p)) { p.cx = U.clamp(x, 0, W); p.cy = U.clamp(y, 0, H); doPlace(p); }   // click = place where the ghost is
  });
  // right-click or scroll wheel rotates the keyboard player's piece
  canvas.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    var p = mousePlayer(); if (placing(p)) doRotate(p);
  });
  canvas.addEventListener('wheel', function (e) {
    var p = mousePlayer();
    if (placing(p)) { e.preventDefault(); doRotate(p); }
  }, { passive: false });

  window.addEventListener('keydown', function (e) {
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === ' ' || k.indexOf('Arrow') === 0) e.preventDefault();
    if (k === 'c' && !e.ctrlKey && !e.metaKey) { if (!e.repeat) toggleDbg(); return; }   // (keyup lands in the iframe, so don't track this key)
    if (!keys[k]) {
      keys[k] = true;
      var kb = players.filter(function (p) { return p.kbd; })[0];
      if (k === 't' && phase === 'lobby' && !kb) { addPlayer('kbd-local', savedName('uch_nm_kbd') || T('name.kbd'), null, true); }
      else if (k === 'Enter' && phase === 'lobby' && players.some(function (p) { return p.connected; })) startGame();
      else if ((k === ' ' || k === 'Enter') && phase === 'score') afterScore();
      else if (kb && (phase === 'run' || phase === 'lobby') && (k === 'x' || k === 'Shift')) kb.pushPulse = true;
      else if (kb && phase === 'place') { if (k === 'r') doRotate(kb); if (k === 'Enter') doPlace(kb); }
      else if (kb && phase === 'pick' && /^[1-9]$/.test(k)) {
        var rem = pool.filter(function (o) { return !o.by; }), o = rem[+k - 1];
        if (o) doPick(kb, o.oid);
      }
    }
  });
  window.addEventListener('blur', function () { Object.keys(keys).forEach(function (k) { keys[k] = false; }); });   // focus moved (e.g. into the debug controller)
  window.addEventListener('keyup', function (e) { var k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = false; });

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt); draw();
    canvas.style.cursor = placing(mousePlayer()) ? 'none' : '';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // test hooks (used by the automated browser test)
  function dbgSetPieces(arr) {
    pieces.length = 0; arr.forEach(function (p) { pieces.push(p); });
    occ = U.makeOcc(pieces); layout = U.buildLayout(pieces);
    uid = Math.max.apply(null, [uid].concat(pieces.map(function (p) { return p.id; })));
  }
  window.__uchHost = { get lobbySim() { return lobbySim; }, dbgOffers: function () { return remainingOffers(); }, dbgSetPhaseT: function (v) { phaseT = v; }, dbgPeerReady: function () { peerState = 'ready'; }, get hostId() { return hostId; }, dbgSetPieces: dbgSetPieces, dbgStartRun: function () { startRun(); }, dbgForceRunGo: function () { runT = 0; }, dbgBuildPool: function (n, g) { return buildPool(n, g).map(function (o) { return o.type; }); }, get giveUps() { return giveUps; }, dbgMsg: function (id, m) { var r = onMsg(null, id ? byId[id] : null, m); return r ? r.id : null; }, dbgPlace: function (type, gx, gy, r) { var k = players.filter(function (q) { return q.kbd; })[0]; k.piece = { type: type }; k.placed = false; k.r = r || 0; var d = U.dims(PIECES[type], k.r); k.cx = (gx + d.w / 2) * TILE; k.cy = (gy + d.h / 2) * TILE; doPlace(k); return k.placed; }, players: players, get phase() { return phase; }, get pieces() { return pieces; }, get pool() { return pool; }, get sim() { return sim; }, get layout() { return layout; } }; // handy for debugging in the console
})();
