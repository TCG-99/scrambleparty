/* Scramble Party - shared drawing code (placeholder art: flat shapes) */
(function () {
  'use strict';
  var U = window.UCH, TILE = U.TILE, PIECES = U.PIECES, W = U.W, H = U.H, T = U.T;

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // everything glued to a motor is drawn in the group's moving frame
  function poseFor(o, pc, t) {
    var g = o && o.layout ? o.layout.groupOf[pc.id] : null;
    return g ? U.poseOf(g, o.poseT != null ? o.poseT : t) : null;
  }
  // the four plates of a Ferris wheel: each one has its own group, so it is posed (and may be glued) on its own
  function plateGroup(o, pc, k) { return o && o.layout && o.layout.plateGroups && o.layout.plateGroups[pc.id] ? o.layout.plateGroups[pc.id][k] : null; }
  function platePose(o, pc, k, t) { var g = plateGroup(o, pc, k); return g ? U.poseOf(g, o.poseT != null ? o.poseT : t) : null; }
  function applyCtx(ctx, pose) {
    if (!pose) return;
    ctx.translate(pose.tx, pose.ty);
    ctx.translate(pose.px, pose.py); ctx.rotate(pose.th); ctx.translate(-pose.px, -pose.py);
  }

  function sawShape(ctx, cx, cy, r, rot) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.beginPath();
    var n = 12;
    for (var i = 0; i < n * 2; i++) {
      var a = i * Math.PI / n, rad = (i % 2) ? r * 0.78 : r;
      ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fillStyle = '#d3d8e2'; ctx.fill();
    ctx.strokeStyle = '#7c8394'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e8505b'; ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, 7); ctx.fill();
    ctx.restore();
  }

  function spikeCell(ctx, x, y, dir) {
    ctx.save(); ctx.translate(x + 16, y + 16); ctx.rotate(dir * Math.PI / 2);
    ctx.fillStyle = '#e8505b';
    ctx.beginPath();
    ctx.moveTo(-15, 16); ctx.lineTo(-8, -10); ctx.lineTo(-1, 16);
    ctx.moveTo(1, 16); ctx.lineTo(8, -10); ctx.lineTo(15, 16);
    ctx.fill();
    ctx.fillStyle = '#8f2a33'; ctx.fillRect(-16, 12, 32, 4);
    ctx.restore();
  }

  function bounceCell(ctx, x, y, dir) {
    ctx.save(); ctx.translate(x + 16, y + 16); ctx.rotate(dir * Math.PI / 2);
    ctx.fillStyle = '#2e6f4e'; ctx.fillRect(-14, 10, 28, 6);
    ctx.strokeStyle = '#9be8bd'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(8, 6); ctx.lineTo(-8, 2); ctx.lineTo(8, -1); ctx.stroke();
    ctx.fillStyle = '#3ddc84'; rr(ctx, -14, -8, 28, 8, 3); ctx.fill();
    ctx.restore();
  }

  // the rocket itself, centred on (cx, cy), nose pointing in direction di (0 up, 1 right, 2 down, 3 left)
  function rocketShape(ctx, cx, cy, di, state, t, sp, age) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(di * Math.PI / 2);
    var arming = state === 'wait' && age > 0.8;
    if (arming) ctx.translate(Math.sin(t * 90) * 0.8, 0);                                                    // shudders before lift-off
    if (state === 'fly' || arming) {                                                                          // exhaust
      var fl = state === 'fly' ? 12 + Math.min(sp, 300) / 14 + Math.sin(t * 60) * 3 : 6 + Math.random() * 4;
      var gr = ctx.createLinearGradient(0, 16, 0, 16 + fl); gr.addColorStop(0, '#fff6c8'); gr.addColorStop(0.4, '#ffb347'); gr.addColorStop(1, 'rgba(255,90,60,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(-7, 15); ctx.lineTo(0, 16 + fl); ctx.lineTo(7, 15); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#d8403a';                                                                                // fins
    ctx.beginPath(); ctx.moveTo(-9, 4); ctx.lineTo(-15, 17); ctx.lineTo(-9, 15); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(9, 4); ctx.lineTo(15, 17); ctx.lineTo(9, 15); ctx.closePath(); ctx.fill();
    var g = ctx.createLinearGradient(-9, 0, 9, 0); g.addColorStop(0, '#dfe5f2'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#aab4cc');
    ctx.fillStyle = g; ctx.strokeStyle = '#2b3350'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.quadraticCurveTo(10, -9, 9, 2); ctx.lineTo(9, 15); ctx.lineTo(-9, 15); ctx.lineTo(-9, 2); ctx.quadraticCurveTo(-10, -9, 0, -17); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#d8403a'; ctx.beginPath(); ctx.moveTo(0, -17); ctx.quadraticCurveTo(6, -12, 7, -7); ctx.lineTo(-7, -7); ctx.quadraticCurveTo(-6, -12, 0, -17); ctx.fill();   // nose cone
    ctx.fillStyle = '#5fb6ff'; ctx.beginPath(); ctx.arc(0, 2, 4, 0, 7); ctx.fill(); ctx.stroke();               // window
    ctx.restore();
  }
  function anvilShape(ctx, x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; rr(ctx, 4, 26, 24, 4, 2); ctx.fill();                       // base
    var g = ctx.createLinearGradient(0, 4, 0, 28); g.addColorStop(0, '#8d97ad'); g.addColorStop(0.5, '#4b5368'); g.addColorStop(1, '#2d3344');
    ctx.fillStyle = g; ctx.strokeStyle = '#1b2030'; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(2, 6); ctx.lineTo(26, 6); ctx.quadraticCurveTo(31, 6, 31, 11); ctx.lineTo(24, 14);                // horn + face
    ctx.lineTo(20, 14); ctx.lineTo(21, 21); ctx.lineTo(26, 23); ctx.lineTo(26, 28); ctx.lineTo(6, 28); ctx.lineTo(6, 23); ctx.lineTo(11, 21); ctx.lineTo(12, 14);
    ctx.lineTo(6, 14); ctx.quadraticCurveTo(2, 12, 2, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(5, 8, 18, 2);
    ctx.fillStyle = '#e8c85a'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('16t', 16, 26);   // the classic weight
    ctx.restore();
  }

  /* ---------- coats (slime / ice / spikes) ----------
   * Neighbouring cells of the same coat melt into one surface: `nb` says which sides (u, d, l, r) continue into another coat cell.
   * Only the free sides get an outline, rounded corners or drips/spikes. */
  function coatBlob(ctx, x, y, nb, pad, rad, fill, stroke, lw) {
    var x0 = nb.l ? x : x - pad, x1 = nb.r ? x + TILE : x + TILE + pad, y0 = nb.u ? y : y - pad, y1 = nb.d ? y + TILE : y + TILE + pad;
    var tl = nb.u || nb.l ? 0 : rad, tr = nb.u || nb.r ? 0 : rad, br = nb.d || nb.r ? 0 : rad, bl = nb.d || nb.l ? 0 : rad, H2 = Math.PI / 2;
    if (fill) {
      ctx.fillStyle = fill; ctx.beginPath();
      ctx.moveTo(x0 + tl, y0); ctx.lineTo(x1 - tr, y0); if (tr) ctx.arc(x1 - tr, y0 + tr, tr, -H2, 0);
      ctx.lineTo(x1, y1 - br); if (br) ctx.arc(x1 - br, y1 - br, br, 0, H2);
      ctx.lineTo(x0 + bl, y1); if (bl) ctx.arc(x0 + bl, y1 - bl, bl, H2, Math.PI);
      ctx.lineTo(x0, y0 + tl); if (tl) ctx.arc(x0 + tl, y0 + tl, tl, Math.PI, Math.PI + H2);
      ctx.closePath(); ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.lineCap = 'round'; ctx.beginPath();
      if (!nb.u) { ctx.moveTo(x0 + tl, y0); ctx.lineTo(x1 - tr, y0); }
      if (!nb.r) { ctx.moveTo(x1, y0 + tr); ctx.lineTo(x1, y1 - br); }
      if (!nb.d) { ctx.moveTo(x1 - br, y1); ctx.lineTo(x0 + bl, y1); }
      if (!nb.l) { ctx.moveTo(x0, y1 - bl); ctx.lineTo(x0, y0 + tl); }
      if (tl) { ctx.moveTo(x0, y0 + tl); ctx.arc(x0 + tl, y0 + tl, tl, Math.PI, Math.PI + H2); }
      if (tr) { ctx.moveTo(x1 - tr, y0); ctx.arc(x1 - tr, y0 + tr, tr, -H2, 0); }
      if (br) { ctx.moveTo(x1, y1 - br); ctx.arc(x1 - br, y1 - br, br, 0, H2); }
      if (bl) { ctx.moveTo(x0 + bl, y1); ctx.arc(x0 + bl, y1 - bl, bl, H2, Math.PI); }
      ctx.stroke();
    }
  }
  var NONE = {};
  function slimeCell(ctx, c, r, t, alpha, nb, frozen) {
    var x = c * TILE, y = r * TILE, seed = (c * 7 + r * 13) % 11; nb = nb || NONE;
    ctx.save();
    if (alpha != null) ctx.globalAlpha *= alpha;
    if (frozen) {                                                     // slime caught in ice: pale, hard, with glints and little icicles
      coatBlob(ctx, x, y, nb, 3, 11, 'rgba(120,225,205,.66)', 'rgba(235,255,252,.98)', 2);
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.5; ctx.beginPath();
      ctx.moveTo(x + 6 + seed % 4, y + 24); ctx.lineTo(x + 15, y + 9); ctx.lineTo(x + 24, y + 17); ctx.moveTo(x + 15, y + 9); ctx.lineTo(x + 17, y + 24); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(x + 8, y + 7, 2, 0, 7); ctx.fill();
      if (!nb.d) {
        ctx.fillStyle = 'rgba(205,250,245,.95)';
        for (var q = 0; q < 2; q++) { var ix = x + 9 + q * 14 + (seed % 3); ctx.beginPath(); ctx.moveTo(ix - 3, y + TILE + 1); ctx.lineTo(ix + 3, y + TILE + 1); ctx.lineTo(ix, y + TILE + 7 + (q + seed) % 3 * 2); ctx.closePath(); ctx.fill(); }
      }
      ctx.restore(); return;
    }
    coatBlob(ctx, x, y, nb, 3, 11, 'rgba(70,205,60,.62)', 'rgba(190,255,150,.95)', 2);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.arc(x + 9, y + 8, 3, 0, 7); ctx.arc(x + 22, y + 21, 2, 0, 7); ctx.fill();
    if (!nb.d) {
      ctx.fillStyle = 'rgba(70,205,60,.85)';
      for (var i = 0; i < 2; i++) {                      // slow drips (only off the free underside)
        var dx = x + 8 + i * 15 + (seed % 3), wob = Math.sin(t * 2.2 + seed + i * 2) * 2;
        ctx.beginPath(); ctx.arc(dx, y + TILE + 2 + wob, 3.2, 0, 7); ctx.fill();
        ctx.fillRect(dx - 1.5, y + TILE - 2, 3, 4 + wob);
      }
    }
    ctx.restore();
  }

  function iceCell(ctx, c, r, alpha, nb) {
    var x = c * TILE, y = r * TILE; nb = nb || NONE;
    ctx.save();
    if (alpha != null) ctx.globalAlpha *= alpha;
    coatBlob(ctx, x, y, nb, 3, 8, 'rgba(150,225,255,.62)', 'rgba(235,250,255,.95)', 2);
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 6, y + 12); ctx.lineTo(x + 14, y + 4); ctx.moveTo(x + 18, y + 28); ctx.lineTo(x + 28, y + 16); ctx.stroke();
    ctx.restore();
  }
  function spikeCoatCell(ctx, c, r, alpha, nb) {
    var x = c * TILE, y = r * TILE; nb = nb || NONE;
    ctx.save();
    if (alpha != null) ctx.globalAlpha *= alpha;
    ctx.fillStyle = '#e8505b';
    var sides = [nb.u, nb.r, nb.d, nb.l];
    for (var side = 0; side < 4; side++) {                        // little spikes poking out of every free side
      if (sides[side]) continue;
      ctx.save(); ctx.translate(x + 16, y + 16); ctx.rotate(side * Math.PI / 2);
      for (var k = -1; k <= 1; k++) {
        ctx.beginPath(); ctx.moveTo(k * 10 - 4, -16); ctx.lineTo(k * 10, -23); ctx.lineTo(k * 10 + 4, -16); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    coatBlob(ctx, x, y, nb, 1, 0, null, 'rgba(232,80,91,.85)', 2);
    ctx.restore();
  }
  // which cells carry which coat (per glued group, so coats that move apart never join up). Built once per layout.
  function coatSets(L) {
    if (L._coatSets) return L._coatSets;
    var sets = {};
    L.coats.forEach(function (cs) {
      cs.cells.forEach(function (cl) {
        var k = U.cellKey(cl[0], cl[1]), f = cs.frozen && cs.frozen[k] ? 'F' : '';
        (sets[cs.coat + f + '|' + cs.g.id] = sets[cs.coat + f + '|' + cs.g.id] || {})[k] = true;
      });
    });
    L._coatSets = sets; return sets;
  }
  function coatNb(set, c, r) {
    var K = U.cellKey;
    return { u: !!set[K(c, r - 1)], d: !!set[K(c, r + 1)], l: !!set[K(c - 1, r)], r: !!set[K(c + 1, r)] };
  }

  // blob of goo bridging two glued pieces
  function linkBlob(ctx, l, alpha) {
    var mx = ((l.c + l.nc) / 2 + 0.5) * TILE, my = ((l.r + l.nr) / 2 + 0.5) * TILE;
    ctx.save();
    if (alpha != null) ctx.globalAlpha *= alpha;
    ctx.fillStyle = '#58dc46'; ctx.strokeStyle = '#d7ffc2'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx, my, 9, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(mx - 3, my - 3, 2.4, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawLinks(ctx, layout, t, poseT) {
    if (!layout) return;
    layout.links.forEach(function (l) {
      ctx.save(); applyCtx(ctx, U.poseOf(l.g, poseT != null ? poseT : t)); linkBlob(ctx, l); ctx.restore();
    });
  }

  function lockGlyph(ctx, x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#2a2f45'; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
    rr(ctx, -9, -7, 18, 15, 3); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -7, 5, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, 1, 2, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawPiece(ctx, pc, t, o) {
    o = o || {}; t = t || 0;
    var def = PIECES[pc.type], d = U.dims(def, pc.r);
    var x = pc.gx * TILE, y = pc.gy * TILE, w = d.w * TILE, h = d.h * TILE, i;
    var dotX = x + 6, dotY = y + 6, lockX = x + w / 2, lockY = y + h / 2;
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;

    // fixed decoration that does NOT move with the piece: the mover's track / the spinner's sweep ring
    if (def.kind === 'mover') {
      var horiz = pc.r % 2 === 0;
      ctx.fillStyle = 'rgba(255,255,255,.1)'; rr(ctx, x, y, w, h, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.setLineDash([4, 5]); ctx.lineWidth = 2;
      ctx.beginPath();
      if (horiz) { ctx.moveTo(x + 16, y + 16); ctx.lineTo(x + w - 16, y + 16); } else { ctx.moveTo(x + 16, y + 16); ctx.lineTo(x + 16, y + h - 16); }
      ctx.stroke(); ctx.setLineDash([]);
    } else if (def.kind === 'spinner') {
      ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.setLineDash([5, 6]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, def.len * TILE / 2, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    } else if (def.kind === 'pendulum') {
      var pv = U.pendulumPivot(pc), bb0 = U.pendulumBob(pc), L2 = bb0.y + TILE / 2 - pv.y;
      ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.setLineDash([5, 6]); ctx.lineWidth = 2;               // path of the slab's centre
      ctx.beginPath(); ctx.arc(pv.x, pv.y, L2, Math.PI / 2 - def.amp, Math.PI / 2 + def.amp); ctx.stroke(); ctx.setLineDash([]);
    } else if (def.kind === 'piston') {
      var pg = U.pistonGeom(pc), pps = poseFor(o, pc, t), off = pps ? { x: pps.tx, y: pps.ty } : { x: 0, y: 0 };
      var hx = pg.head.x + 16 + off.x, hy = pg.head.y + 16 + off.y, ax = pg.housing.x + 16, ay = pg.housing.y + 16;
      ctx.fillStyle = 'rgba(255,255,255,.08)';                                           // travel slot
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(pc.r * Math.PI / 2); ctx.fillRect(-9, -4 * TILE - 16, 18, 4 * TILE); ctx.restore();
      ctx.strokeStyle = '#9aa3b8'; ctx.lineWidth = 8; ctx.lineCap = 'butt';             // rod
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.fillStyle = '#3b4258'; rr(ctx, pg.housing.x + 1, pg.housing.y + 1, TILE - 2, TILE - 2, 5); ctx.fill();
      ctx.fillStyle = '#e0a93b'; ctx.fillRect(pg.housing.x + 6, pg.housing.y + 6, TILE - 12, TILE - 12);
      lockX = hx; lockY = hy;
    } else if (def.kind === 'orbit') {
      var oc = U.orbitCentre(pc), px2 = oc.x, py2 = oc.y;
      ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.setLineDash([5, 6]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px2, py2, U.ORBIT_R * TILE, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#6d7a99'; ctx.lineWidth = 5;
      for (var sk = 0; sk < 4; sk++) {                                              // one spoke per plate
        var pk = U.orbitPlate(pc, sk);
        var pcn = U.applyPose(platePose(o, pc, sk, t), pk.x + pk.w / 2, pk.y + pk.h / 2);
        ctx.beginPath(); ctx.moveTo(px2, py2); ctx.lineTo(pcn.x, pcn.y); ctx.stroke();
      }
      ctx.fillStyle = '#3b4258'; ctx.beginPath(); ctx.arc(px2, py2, 13, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(px2, py2, 5, 0, 7); ctx.fill();
    } else if (def.kind === 'bomb' && !o.noRing) {
      var bcx = x + w / 2, bcy = y + h / 2, rad = def.radius * TILE;
      ctx.fillStyle = 'rgba(255,140,60,.07)'; ctx.beginPath(); ctx.arc(bcx, bcy, rad, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,80,.45)'; ctx.setLineDash([7, 7]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(bcx, bcy, rad, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    } else if (def.kind === 'blackhole' && !o.noRing) {
      ctx.strokeStyle = 'rgba(190,140,255,.22)'; ctx.setLineDash([4, 8]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, U.HOLE_R, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    } else if (def.kind === 'cannon' && !o.noRing && !o.sim) {
      var ka = (pc.r * 45 - 90) * Math.PI / 180, kx = x + w / 2, ky = y + h / 2;                 // aim preview while building
      ctx.strokeStyle = 'rgba(255,230,120,.55)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(kx + Math.cos(ka) * 36, ky + Math.sin(ka) * 36); ctx.lineTo(kx + Math.cos(ka) * 130, ky + Math.sin(ka) * 130); ctx.stroke(); ctx.setLineDash([]);
      var ax1 = Math.cos(ka), ay1 = Math.sin(ka), tipD = 142, baseD = 128;               // small arrowhead at the end of the aim line
      ctx.fillStyle = 'rgba(255,230,120,.6)'; ctx.beginPath();
      ctx.moveTo(kx + ax1 * tipD, ky + ay1 * tipD);
      ctx.lineTo(kx + ax1 * baseD - ay1 * 7, ky + ay1 * baseD + ax1 * 7); ctx.lineTo(kx + ax1 * baseD + ay1 * 7, ky + ay1 * baseD - ax1 * 7);
      ctx.closePath(); ctx.fill();
    } else if (def.kind === 'tesla' && !o.sim && !o.noRing) {
      var ta = (pc.r * 90 - 90) * Math.PI / 180;                                         // bolt range preview
      ctx.strokeStyle = 'rgba(140,200,255,.55)'; ctx.setLineDash([3, 6]); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + 16 + Math.cos(ta) * 16, y + 16 + Math.sin(ta) * 16);
      ctx.lineTo(x + 16 + Math.cos(ta) * (16 + U.ZAP_LEN), y + 16 + Math.sin(ta) * (16 + U.ZAP_LEN)); ctx.stroke(); ctx.setLineDash([]);
    } else if (def.kind === 'flame' && !o.sim && !o.noRing) {
      var fa = (pc.r * 90 - 90) * Math.PI / 180;                                         // range preview while building
      ctx.strokeStyle = 'rgba(255,150,60,.5)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + 16 + Math.cos(fa) * 16, y + 16 + Math.sin(fa) * 16);
      ctx.lineTo(x + 16 + Math.cos(fa) * (16 + U.FLAME_LEN), y + 16 + Math.sin(fa) * (16 + U.FLAME_LEN)); ctx.stroke(); ctx.setLineDash([]);
    }

    ctx.save();
    if (def.kind !== 'orbit' && def.kind !== 'rocket') applyCtx(ctx, poseFor(o, pc, t));      // a wheel poses each plate separately; a rocket flies free of its scaffold
    switch (def.kind) {
      case 'solid':
        if (def.cells) {                                   // multi-cell platform: draw cell by cell, edges only where there is no neighbour
          var sc = U.shapeCells(def, pc.r), has = {};
          sc.forEach(function (c) { has[c[0] + ',' + c[1]] = 1; });
          sc.forEach(function (c) {
            var cx = x + c[0] * TILE, cy = y + c[1] * TILE, nu = has[c[0] + ',' + (c[1] - 1)], nd = has[c[0] + ',' + (c[1] + 1)], nl = has[(c[0] - 1) + ',' + c[1]], nr = has[(c[0] + 1) + ',' + c[1]];
            ctx.fillStyle = '#566383'; ctx.fillRect(cx - (nl ? 0.5 : 0), cy - (nu ? 0.5 : 0), TILE + (nl ? 0.5 : 0) + (nr ? 0.5 : 0), TILE + (nu ? 0.5 : 0) + (nd ? 0.5 : 0));
            if (!nu) { ctx.fillStyle = '#7587ad'; ctx.fillRect(cx + (nl ? 0 : 2), cy + 2, TILE - (nl ? 0 : 2) - (nr ? 0 : 2), 5); }
            ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.beginPath();
            if (!nu) { ctx.moveTo(cx, cy + 1); ctx.lineTo(cx + TILE, cy + 1); }
            if (!nd) { ctx.moveTo(cx, cy + TILE - 1); ctx.lineTo(cx + TILE, cy + TILE - 1); }
            if (!nl) { ctx.moveTo(cx + 1, cy); ctx.lineTo(cx + 1, cy + TILE); }
            if (!nr) { ctx.moveTo(cx + TILE - 1, cy); ctx.lineTo(cx + TILE - 1, cy + TILE); }
            ctx.stroke();
            ctx.strokeStyle = 'rgba(0,0,0,.14)'; ctx.lineWidth = 1; ctx.beginPath();
            if (nr) { ctx.moveTo(cx + TILE, cy + 6); ctx.lineTo(cx + TILE, cy + TILE - 2); }
            if (nd) { ctx.moveTo(cx + 2, cy + TILE); ctx.lineTo(cx + TILE - 2, cy + TILE); }
            ctx.stroke();
          });
          break;
        }
        ctx.fillStyle = '#566383'; rr(ctx, x, y, w, h, 4); ctx.fill();
        ctx.fillStyle = '#7587ad'; ctx.fillRect(x + 2, y + 2, w - 4, 5);
        ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1;
        for (i = 1; i < d.w; i++) { ctx.beginPath(); ctx.moveTo(x + i * TILE, y + 6); ctx.lineTo(x + i * TILE, y + h - 2); ctx.stroke(); }
        for (i = 1; i < d.h; i++) { ctx.beginPath(); ctx.moveTo(x + 2, y + i * TILE); ctx.lineTo(x + w - 2, y + i * TILE); ctx.stroke(); }
        break;
      case 'oneway':
        ctx.fillStyle = '#8aa0c8'; rr(ctx, x, y, w, 10, 3); ctx.fill();
        ctx.fillStyle = '#5d6f96';
        for (i = 0; i < d.w; i++) ctx.fillRect(x + i * TILE + 12, y + 10, 8, 6);
        break;
      case 'ice':
        ctx.fillStyle = '#9fe3ff'; rr(ctx, x, y, w, h, 5); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(x + 4, y + 3, w - 8, 4);
        ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2;
        for (i = 0; i < d.w; i++) { ctx.beginPath(); ctx.moveTo(x + i * TILE + 8, y + 26); ctx.lineTo(x + i * TILE + 20, y + 14); ctx.stroke(); }
        break;
      case 'conveyor':                                                     // belt with tread slats, moving chevrons and turning end rollers
        var dir = (pc.r === 2 || pc.r === 3) ? -1 : 1, ph = t * dir, cvert = pc.r % 2 === 1, sx0 = x, sy0 = y, sw0 = w, sh0 = h, sd0 = d;
        if (cvert) {                                                       // standing up: draw it lying down and turn the canvas, so the left and right faces run opposite ways
          ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(Math.PI / 2);
          x = -h / 2; y = -w / 2; w = h; h = sw0; d = { w: sh0 / TILE, h: 1 };
        }
        ctx.fillStyle = '#2a2f3f'; rr(ctx, x, y + 2, w, h - 4, 9); ctx.fill();            // frame
        ctx.fillStyle = '#3c4259'; rr(ctx, x + 6, y + 4, w - 12, h - 8, 5); ctx.fill();   // belt
        ctx.save(); ctx.beginPath(); rr(ctx, x + 6, y + 4, w - 12, h - 8, 5); ctx.clip();
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;                           // tread slats
        var so = ((ph * 44) % 10 + 10) % 10;
        for (i = -1; i <= (w / 10 | 0) + 1; i++) { var sx = x + i * 10 + so; ctx.beginPath(); ctx.moveTo(sx, y + 4); ctx.lineTo(sx, y + h - 4); ctx.stroke(); }
        ctx.fillStyle = '#ffd23f';                                                         // chevrons show the direction
        var co = ((ph * 50) % 32 + 32) % 32;
        for (i = -1; i <= d.w; i++) {
          var cx2 = x + i * TILE + co + 16;
          ctx.beginPath(); ctx.moveTo(cx2 + 6 * dir, y + 16); ctx.lineTo(cx2 - 3 * dir, y + 9); ctx.lineTo(cx2 - 3 * dir, y + 13); ctx.lineTo(cx2 + 1 * dir, y + 16);
          ctx.lineTo(cx2 - 3 * dir, y + 19); ctx.lineTo(cx2 - 3 * dir, y + 23); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x + 8, y + 4, w - 16, 2);   // top-edge highlight
        [x + 14, x + w - 14].forEach(function (rx) {                                       // end rollers
          ctx.fillStyle = '#596080'; ctx.beginPath(); ctx.arc(rx, y + 16, 11, 0, 7); ctx.fill();
          ctx.strokeStyle = '#1e2230'; ctx.lineWidth = 2; ctx.stroke();
          ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2.5;
          for (var sp = 0; sp < 3; sp++) { var an = ph * 5 + sp * Math.PI * 2 / 3; ctx.beginPath(); ctx.moveTo(rx, y + 16); ctx.lineTo(rx + Math.cos(an) * 8, y + 16 + Math.sin(an) * 8); ctx.stroke(); }
          ctx.fillStyle = '#1e2230'; ctx.beginPath(); ctx.arc(rx, y + 16, 2.5, 0, 7); ctx.fill();
        });
        if (cvert) { ctx.restore(); x = sx0; y = sy0; w = sw0; h = sh0; d = sd0; }
        break;
      case 'ladder':                                                       // wooden ladder: two rails and rungs, with a darker back so it reads as "not solid"
        ctx.fillStyle = 'rgba(40,28,14,.45)'; ctx.fillRect(x + 7, y, w - 14, h);
        ctx.fillStyle = '#b07a3e'; ctx.fillRect(x + 6, y, 5, h); ctx.fillRect(x + w - 11, y, 5, h);
        ctx.fillStyle = '#d9a35f'; ctx.fillRect(x + 6, y, 2, h); ctx.fillRect(x + w - 11, y, 2, h);
        ctx.fillStyle = '#8a5a28';
        for (i = 0; i < d.h * 2; i++) { var ry2 = y + 8 + i * 16; ctx.fillRect(x + 8, ry2, w - 16, 5); ctx.fillStyle = '#c28c4a'; ctx.fillRect(x + 8, ry2, w - 16, 2); ctx.fillStyle = '#8a5a28'; }
        break;
      case 'mover':
        var horiz2 = pc.r % 2 === 0, q = U.dynamicPos(pc, 0);          // rest pose; the group pose slides it
        ctx.fillStyle = '#8a63c9'; rr(ctx, q.x, q.y, q.w, q.h, 5); ctx.fill();
        ctx.fillStyle = '#b693ee'; ctx.fillRect(q.x + 2, q.y + 2, q.w - 4, 5);
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        ctx.beginPath();
        if (horiz2) { ctx.moveTo(q.x + 14, q.y + 18); ctx.lineTo(q.x + 24, q.y + 12); ctx.lineTo(q.x + 24, q.y + 24); ctx.moveTo(q.x + q.w - 14, q.y + 18); ctx.lineTo(q.x + q.w - 24, q.y + 12); ctx.lineTo(q.x + q.w - 24, q.y + 24); }
        else { ctx.moveTo(q.x + 16, q.y + 10); ctx.lineTo(q.x + 10, q.y + 20); ctx.lineTo(q.x + 22, q.y + 20); ctx.moveTo(q.x + 16, q.y + q.h - 10); ctx.lineTo(q.x + 10, q.y + q.h - 20); ctx.lineTo(q.x + 22, q.y + q.h - 20); }
        ctx.fill();
        dotX = q.x + 6; dotY = q.y + 6; lockX = q.x + q.w / 2; lockY = q.y + q.h / 2;
        break;
      case 'spinner':
        var bar = U.spinnerBar(pc), cxp = x + w / 2, cyp = y + h / 2;
        ctx.fillStyle = '#c0693a'; rr(ctx, bar.x, bar.y, bar.w, bar.h, 6); ctx.fill();
        ctx.fillStyle = '#e8945f'; ctx.fillRect(bar.x + 3, bar.y + 3, bar.w - 6, 5);
        ctx.fillStyle = 'rgba(255,255,255,.28)';
        var horizB = bar.w > bar.h, n2 = def.len;
        for (i = 0; i < n2; i++) { if (i === (n2 - 1) / 2) continue; ctx.fillRect(horizB ? bar.x + i * TILE + 12 : bar.x + 12, horizB ? bar.y + 12 : bar.y + i * TILE + 12, 8, 8); }
        ctx.fillStyle = '#3a2418'; ctx.beginPath(); ctx.arc(cxp, cyp, 10, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(cxp, cyp, 4, 0, 7); ctx.fill();
        dotX = bar.x + 6; dotY = bar.y + 6; lockX = cxp; lockY = cyp - 18;
        break;
      case 'spikes':
        var n = Math.max(d.w, d.h);
        for (i = 0; i < n; i++) spikeCell(ctx, d.w > d.h ? x + i * TILE : x, d.w > d.h ? y : y + i * TILE, pc.r);
        break;
      case 'sawblock':
        var bcx = x + w / 2, bcy = y + h / 2, ph = (pc.r % 2 ? 1 : -1) * Math.PI / 2 + (pc.r >= 2 ? -1 : 1) * 2 * Math.PI * t / U.SAWBLOCK_T;
        if (!o.noRing && !o.sim) { ctx.strokeStyle = 'rgba(255,120,120,.55)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bcx, bcy, U.SAWBLOCK_R, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); }
        var sx = bcx + U.SAWBLOCK_R * Math.cos(ph), sy = bcy + U.SAWBLOCK_R * Math.sin(ph);
        ctx.strokeStyle = 'rgba(190,195,210,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bcx, bcy); ctx.lineTo(sx, sy); ctx.stroke();
        ctx.fillStyle = '#6a6f7d'; rr(ctx, x, y, w, h, 5); ctx.fill();
        ctx.fillStyle = '#8a90a2'; ctx.fillRect(x + 2, y + 2, w - 4, 4);
        ctx.fillStyle = '#c33'; ctx.beginPath(); ctx.arc(bcx, bcy, 6, 0, 6.2832); ctx.fill();
        sawShape(ctx, sx, sy, 16, t * 12);
        break;
      case 'saw':
        sawShape(ctx, x + w / 2, y + h / 2, 28, t * 9);
        break;
      case 'railsaw':
        var hz = pc.r % 2 === 0;
        ctx.strokeStyle = '#4a4f5e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath();
        if (hz) { ctx.moveTo(x + 16, y + 16); ctx.lineTo(x + w - 16, y + 16); } else { ctx.moveTo(x + 16, y + 16); ctx.lineTo(x + 16, y + h - 16); }
        ctx.stroke(); ctx.lineCap = 'butt';
        var s = U.dynamicPos(pc, t);
        sawShape(ctx, s.cx, s.cy, 15, t * 12);
        break;
      case 'turret':                                                       // crossbow: wooden block, steel bow, string and a loaded bolt
        ctx.save(); ctx.translate(x + 16, y + 16); ctx.rotate(pc.r * Math.PI / 2);        // aims "up" in its own frame
        ctx.fillStyle = '#6a5436'; rr(ctx, -16, -16, 32, 32, 5); ctx.fill();               // plank block
        ctx.strokeStyle = '#4a3a24'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-16, 5); ctx.lineTo(16, 5); ctx.moveTo(-16, -6); ctx.lineTo(16, -6); ctx.stroke();
        ctx.fillStyle = '#3d3020'; [[-12, -12], [12, -12], [-12, 12], [12, 12]].forEach(function (n) { ctx.beginPath(); ctx.arc(n[0], n[1], 1.8, 0, 7); ctx.fill(); });
        ctx.fillStyle = '#a07a45'; ctx.fillRect(-3, -8, 6, 26);                            // stock
        ctx.strokeStyle = '#b8c2d6'; ctx.lineWidth = 4; ctx.lineCap = 'round';             // steel bow limbs curving forward
        ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(-13, -4, -14, -15); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(13, -4, 14, -15); ctx.stroke();
        ctx.strokeStyle = '#f2ead0'; ctx.lineWidth = 1.6;                                  // string, drawn back
        ctx.beginPath(); ctx.moveTo(-14, -15); ctx.lineTo(0, 4); ctx.lineTo(14, -15); ctx.stroke();
        ctx.strokeStyle = '#e0cc9a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -19); ctx.stroke();   // bolt
        ctx.fillStyle = '#e8eef9'; ctx.beginPath(); ctx.moveTo(0, -25); ctx.lineTo(-4, -17); ctx.lineTo(4, -17); ctx.closePath(); ctx.fill();   // steel head
        ctx.lineCap = 'butt';
        ctx.restore();
        break;
      case 'bounce':
        bounceCell(ctx, x, y, pc.r);
        break;
      case 'coat':
        var ccells = U.footprintCells(pc), own = {}, frz = o.frozen || null, lset = null, cst = o.layout && o.layout.coats ? o.layout.coats.filter(function (q) { return q.pc.id === pc.id; })[0] : null;
        if (cst) { frz = cst.frozen; lset = coatSets(o.layout); }
        ccells.forEach(function (cl) { own[U.cellKey(cl[0], cl[1])] = true; });
        ccells.forEach(function (cl) {
          var ck = U.cellKey(cl[0], cl[1]), fz = !!(frz && frz[ck]) && def.coat === 'slime', set = own;
          if (lset && cst) set = lset[def.coat + (fz ? 'F' : '') + '|' + cst.g.id] || own;
          var nb = coatNb(set, cl[0], cl[1]);
          var clv = o.layout && o.layout.lvl && o.layout.lvl[def.coat] ? o.layout.lvl[def.coat][ck] : 1;
          if (def.coat === 'slime') { slimeCell(ctx, cl[0], cl[1], t, o.ghost ? 0.9 : null, nb, fz); if (clv >= 2 && !fz) { slimeCell(ctx, cl[0], cl[1], t + 1.3, o.ghost ? 0.9 : null, nb, fz); ctx.fillStyle = 'rgba(8,70,20,.3)'; ctx.fillRect(cl[0] * TILE - 2, cl[1] * TILE - 2, TILE + 4, TILE + 4); } }
          else if (def.coat === 'ice') { iceCell(ctx, cl[0], cl[1], o.ghost ? 0.9 : null, nb); if (clv >= 2) { ctx.fillStyle = 'rgba(60,140,255,.28)'; ctx.fillRect(cl[0] * TILE - 2, cl[1] * TILE - 2, TILE + 4, TILE + 4); ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cl[0] * TILE + 6, cl[1] * TILE + 6); ctx.lineTo(cl[0] * TILE + 14, cl[1] * TILE + 3); ctx.moveTo(cl[0] * TILE + 20, cl[1] * TILE + 9); ctx.lineTo(cl[0] * TILE + 27, cl[1] * TILE + 6); ctx.stroke(); } }
          else spikeCoatCell(ctx, cl[0], cl[1], o.ghost ? 0.9 : null, nb);
        });
        break;
      case 'pendulum':
        var bob = U.pendulumBob(pc), pvt = U.pendulumPivot(pc);
        ctx.strokeStyle = '#8a93ad'; ctx.lineWidth = 3; ctx.lineCap = 'round';                              // rod: purely visual, you walk straight through it
        [-1, 1].forEach(function (sd) { ctx.beginPath(); ctx.moveTo(pvt.x + sd * 3, pvt.y); ctx.lineTo(bob.x + bob.w / 2 + sd * Math.min(bob.w / 2 - 8, 12), bob.y + 4); ctx.stroke(); });
        ctx.lineCap = 'butt';
        ctx.fillStyle = '#2f6f6b'; rr(ctx, bob.x, bob.y, bob.w, bob.h, 7); ctx.fill();                      // the heavy slab you can stand on
        ctx.fillStyle = '#5fc4bd'; rr(ctx, bob.x + 2, bob.y + 2, bob.w - 4, 8, 5); ctx.fill();
        ctx.fillStyle = '#245a57'; ctx.fillRect(bob.x + 5, bob.y + 22, bob.w - 10, 5);
        ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(bob.x + bob.w / 2, bob.y + 4, 3.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#3a2418'; ctx.beginPath(); ctx.arc(pvt.x, pvt.y, 9, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(pvt.x, pvt.y, 3.5, 0, 7); ctx.fill();
        dotX = bob.x + 6; dotY = bob.y + 6; lockX = bob.x + bob.w / 2; lockY = bob.y + bob.h / 2;
        break;
      case 'piston':
        var hd = U.pistonGeom(pc).head;
        ctx.fillStyle = '#d0902c'; rr(ctx, hd.x + 1, hd.y + 1, TILE - 2, TILE - 2, 5); ctx.fill();
        ctx.fillStyle = '#f2c46b'; ctx.save(); ctx.translate(hd.x + 16, hd.y + 16); ctx.rotate(pc.r * Math.PI / 2); ctx.fillRect(-13, -15, 26, 6); ctx.restore();
        dotX = hd.x + 6; dotY = hd.y + 6;
        break;
      case 'orbit':
        for (var pk2 = 0; pk2 < 4; pk2++) {
          var pl2 = U.orbitPlate(pc, pk2);
          ctx.save(); applyCtx(ctx, platePose(o, pc, pk2, t));
          ctx.fillStyle = '#4c7bd1'; rr(ctx, pl2.x, pl2.y, pl2.w, pl2.h, 5); ctx.fill();
          ctx.fillStyle = '#82a8f0'; ctx.fillRect(pl2.x + 2, pl2.y + 2, pl2.w - 4, 5);
          ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(pl2.x + 10, pl2.y + 20, 3, 0, 7); ctx.arc(pl2.x + pl2.w - 10, pl2.y + 20, 3, 0, 7); ctx.fill();
          ctx.restore();
        }
        applyCtx(ctx, platePose(o, pc, 0, t));
        pl2 = U.orbitPlate(pc, 0);
        dotX = pl2.x + 6; dotY = pl2.y + 6; lockX = pl2.x + pl2.w / 2; lockY = pl2.y + pl2.h / 2;
        break;
      case 'crumble':
        var cs = o.sim && o.sim.crumbleOf ? o.sim.crumbleOf[pc.id] : null, shx = 0, shy = 0;
        if (cs && cs.st === 2) {                                                         // gone: just a ghost outline
          ctx.strokeStyle = 'rgba(200,170,120,.35)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); ctx.setLineDash([]);
          if (cs.tm < 1) { ctx.globalAlpha *= 0.3 + 0.7 * (1 - cs.tm); }                 // fading back in
          else break;
        }
        if (cs && cs.st === 1) { shx = Math.sin(t * 90) * 2; shy = Math.cos(t * 70) * 1.5; }
        ctx.translate(shx, shy);
        ctx.fillStyle = '#8a6a44'; rr(ctx, x, y, w, h, 4); ctx.fill();
        ctx.fillStyle = '#b08a5a'; ctx.fillRect(x + 2, y + 2, w - 4, 5);
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
        ctx.beginPath();
        for (i = 0; i < d.w * d.h; i++) {
          var kx = x + (i % d.w) * TILE, ky = y + ((i / d.w) | 0) * TILE;
          ctx.moveTo(kx + 6, ky + 10); ctx.lineTo(kx + 15, ky + 18); ctx.lineTo(kx + 11, ky + 27);
          ctx.moveTo(kx + 15, ky + 18); ctx.lineTo(kx + 26, ky + 14);
        }
        ctx.stroke();
        break;
      case 'tesla':                                                       // a coil on a base; the sphere on the muzzle side crackles
        ctx.save(); ctx.translate(x + 16, y + 16); ctx.rotate(pc.r * Math.PI / 2);
        ctx.fillStyle = '#39445e'; rr(ctx, -14, -4, 28, 18, 5); ctx.fill();
        ctx.strokeStyle = '#8fa2cc'; ctx.lineWidth = 1.5; rr(ctx, -14, -4, 28, 18, 5); ctx.stroke();
        ctx.fillStyle = '#c98b52'; ctx.fillRect(-6, -11, 12, 8);                                      // copper winding
        ctx.strokeStyle = '#8a5a2c'; ctx.lineWidth = 1.5; ctx.beginPath(); for (i = 0; i < 3; i++) { ctx.moveTo(-6, -9.5 + i * 2.8); ctx.lineTo(6, -9.5 + i * 2.8); } ctx.stroke();
        var tg = ctx.createRadialGradient(0, -16, 1, 0, -16, 8); tg.addColorStop(0, '#fff'); tg.addColorStop(0.5, '#8fd4ff'); tg.addColorStop(1, 'rgba(80,140,255,0)');
        ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, -16, 8 + Math.sin(t * 9) * 0.8, 0, 7); ctx.fill();
        ctx.fillStyle = '#e9f6ff'; ctx.beginPath(); ctx.arc(0, -16, 3.2, 0, 7); ctx.fill();
        ctx.restore();
        break;
      case 'flame':
        var fang = pc.r * Math.PI / 2;
        ctx.save(); ctx.translate(x + 16, y + 16); ctx.rotate(fang);
        ctx.fillStyle = '#4b3a36'; rr(ctx, -14, -12, 28, 27, 5); ctx.fill();
        ctx.fillStyle = '#2f2523'; ctx.fillRect(-8, -18, 16, 9);
        ctx.fillStyle = '#e8803b'; ctx.fillRect(-5, -16, 10, 5);
        ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, 5, 4, 0, 7); ctx.fill();
        ctx.restore();
        break;
      case 'dash':
        ctx.save(); ctx.translate(x + 16, y + 16); ctx.rotate(pc.r * Math.PI / 4);        // arrow points "up" in its own frame
        ctx.fillStyle = '#17324a'; rr(ctx, -15, -15, 30, 30, 6); ctx.fill();
        ctx.strokeStyle = '#4fd1ff'; ctx.lineWidth = 2; rr(ctx, -15, -15, 30, 30, 6); ctx.stroke();
        ctx.save(); ctx.beginPath(); rr(ctx, -14, -14, 28, 28, 5); ctx.clip();
        for (i = 0; i < 3; i++) {                                                         // chevrons stream along the arrow
          var cy3 = ((i * 12 - t * 40) % 36 + 36) % 36 - 18;
          ctx.fillStyle = 'rgba(120,225,255,' + (0.35 + 0.5 * (1 - Math.abs(cy3) / 18)) + ')';
          ctx.beginPath(); ctx.moveTo(0, cy3 - 7); ctx.lineTo(10, cy3 + 3); ctx.lineTo(5, cy3 + 5); ctx.lineTo(0, cy3 - 1); ctx.lineTo(-5, cy3 + 5); ctx.lineTo(-10, cy3 + 3); ctx.closePath(); ctx.fill();
        }
        ctx.restore(); ctx.restore();
        dotX = x + 4; dotY = y + 4;
        break;
      case 'rocket':                                                      // scaffold at the back (rides with its group); the rocket is drawn where the sim has it
        var rcl = U.rocketCells(pc), rbd = o.sim && o.sim.bodyOf ? o.sim.bodyOf[pc.id] : null, rpose = poseFor(o, pc, t);
        ctx.save(); applyCtx(ctx, rpose);
        var sx = rcl.rear[0] * TILE, sy = rcl.rear[1] * TILE;
        ctx.fillStyle = '#3b4663'; rr(ctx, sx + 1, sy + 1, TILE - 2, TILE - 2, 4); ctx.fill();
        ctx.strokeStyle = '#8e9bbd'; ctx.lineWidth = 2; ctx.beginPath();                                    // lattice
        ctx.moveTo(sx + 4, sy + 4); ctx.lineTo(sx + TILE - 4, sy + TILE - 4); ctx.moveTo(sx + TILE - 4, sy + 4); ctx.lineTo(sx + 4, sy + TILE - 4);
        ctx.rect(sx + 4, sy + 4, TILE - 8, TILE - 8); ctx.stroke();
        ctx.fillStyle = '#e8c85a'; ctx.fillRect(sx + 2, sy + 2, 5, 5);
        dotX = sx + 4; dotY = sy + 4;
        if (!rbd && !o.sim) {                                             // while placing: show the rocket at rest and its path
          var rfx = rcl.front[0] * TILE + TILE / 2, rfy = rcl.front[1] * TILE + TILE / 2;
          rocketShape(ctx, rfx, rfy, pc.r & 3, 'wait', t, 0, 0);
          var dvp = [[0, -1], [1, 0], [0, 1], [-1, 0]][pc.r & 3];
          ctx.strokeStyle = 'rgba(255,180,120,.55)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.beginPath();
          ctx.moveTo(rfx + dvp[0] * 20, rfy + dvp[1] * 20); ctx.lineTo(rfx + dvp[0] * 110, rfy + dvp[1] * 110); ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.restore();
        if (rbd && rbd.alive) rocketShape(ctx, rbd.x + rbd.w / 2, rbd.y + rbd.h / 2, rbd.di, rbd.state, t, rbd.sp, rbd.t);
        break;
      case 'fan':                                                         // a 2x1 housing with two spinning rotors; the wind leaves the "up" side
        var spin = (o.sim ? t * 22 : t * 3), fcx = x + w / 2, fcy = y + h / 2;
        ctx.save(); ctx.translate(fcx, fcy); ctx.rotate(pc.r * Math.PI / 2);
        if (!o.sim && !o.noRing) {                                             // while placing: show how far the wind reaches (platforms in the way will shorten it)
          ctx.fillStyle = 'rgba(190,230,255,.10)'; ctx.fillRect(-32, -16 - 96, 64, 96);
          ctx.strokeStyle = 'rgba(190,230,255,.35)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5; ctx.strokeRect(-32, -16 - 96, 64, 96); ctx.setLineDash([]);
        }
        ctx.fillStyle = '#39465f'; rr(ctx, -32, -16, 64, 32, 6); ctx.fill();
        ctx.strokeStyle = '#7e90b8'; ctx.lineWidth = 2; rr(ctx, -31, -15, 62, 30, 6); ctx.stroke();
        [-16, 16].forEach(function (cxr, ri) {
          ctx.save(); ctx.translate(cxr, -1); ctx.fillStyle = '#1b2233'; ctx.beginPath(); ctx.arc(0, 0, 12.5, 0, 7); ctx.fill();
          ctx.rotate(spin * (ri ? -1 : 1) + ri);
          ctx.fillStyle = o.sim ? 'rgba(200,225,255,.85)' : '#c9d6f2';
          for (var bl = 0; bl < 3; bl++) { ctx.rotate(Math.PI * 2 / 3); ctx.beginPath(); ctx.ellipse(6, 0, 7, 3.2, 0, 0, 7); ctx.fill(); }
          ctx.fillStyle = '#e8c85a'; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, 7); ctx.fill();
          ctx.restore();
        });
        ctx.fillStyle = '#5b7bd1'; ctx.fillRect(-26, -16, 52, 3);                // lip on the wind side
        ctx.restore();
        dotX = x + 4; dotY = y + 4;
        break;
      case 'portal':                                                      // a sci-fi door frame; the linked pair glows
        var por = o.sim && o.sim.portalOf ? o.sim.portalOf[pc.id] : null, role = por ? por.role : null, closing = por ? por.closing : false;
        var pcol = role ? [80, 195, 255] : [150, 160, 190];                  // every open door glows the same blue
        var pal = role ? (closing ? 0.35 + 0.3 * Math.sin(t * 30) : 0.85) : 0.18;
        ctx.save(); ctx.translate(x + w / 2, y + h / 2); if (pc.r % 2) ctx.rotate(Math.PI / 2);
        ctx.fillStyle = 'rgba(8,12,24,.85)'; rr(ctx, -9, -28, 18, 56, 8); ctx.fill();                       // the doorway
        ctx.save(); ctx.beginPath(); rr(ctx, -9, -28, 18, 56, 8); ctx.clip();
        for (i = 0; i < 5; i++) {                                                                         // swirling rings
          var ph = ((t * (role ? 1.6 : 0.4) + i / 5) % 1), rad = 4 + ph * 22;
          ctx.strokeStyle = 'rgba(' + pcol.join(',') + ',' + (pal * (1 - ph)) + ')'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.ellipse(0, Math.sin(t * 3 + i) * 2, Math.min(rad, 9), rad * 1.3, 0, 0, 7); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(' + pcol.join(',') + ',' + (pal * 0.35) + ')'; ctx.fillRect(-9, -28, 18, 56);
        ctx.restore();
        ctx.strokeStyle = '#8795b8'; ctx.lineWidth = 3; rr(ctx, -10, -29, 20, 58, 9); ctx.stroke();           // frame
        ctx.fillStyle = '#4a5878'; rr(ctx, -13, -31, 26, 7, 3); ctx.fill(); rr(ctx, -13, 24, 26, 7, 3); ctx.fill();
        ctx.fillStyle = role ? 'rgb(' + pcol.join(',') + ')' : '#5d6a88';
        [[-6, -27.5], [6, -27.5], [-6, 27.5], [6, 27.5]].forEach(function (d) { ctx.beginPath(); ctx.arc(d[0], d[1], 1.8, 0, 7); ctx.fill(); });
        ctx.restore();
        dotX = x + 4; dotY = y + 4;
        break;
      case 'anvil':                                                       // a free anvil is drawn where the sim has it; a slimed one hangs in its cell
        var abd = o.sim && o.sim.bodyOf ? o.sim.bodyOf[pc.id] : null;
        if (abd && !abd.alive) break;
        ctx.save(); if (abd) ctx.translate(abd.x - abd.off0 - x, abd.y - abd.off0 - y);
        anvilShape(ctx, x, y, !abd && o.sim ? false : true);
        ctx.restore();
        dotX = x + 4; dotY = y + 4;
        break;
      case 'gem':                                                         // a faceted diamond that bobs and glints; gone once somebody has it
        var gmo = o.sim && o.sim.gems ? o.sim.gems.filter(function (q) { return q.pid === pc.id; })[0] : null;
        if (gmo && gmo.got) break;
        var gcx = x + 16, gcy = y + 16 + Math.sin(t * 3 + pc.id) * 2;
        drawGem(ctx, gcx, gcy, 12, t);
        dotX = x + 4; dotY = y + 4;
        break;
      case 'beachball':                                                   // drawn where the sim has it (and spinning); in placement it sits in the middle of its 2x2
        var bbd = o.sim && o.sim.bodyOf ? o.sim.bodyOf[pc.id] : null;
        if (bbd && !bbd.alive) break;
        var bcx2 = bbd ? bbd.x + bbd.w / 2 : x + 32, bcy2 = bbd ? bbd.y + bbd.h / 2 : y + 32, bra = bbd ? bbd.w / 2 : 22, bang = bbd ? (bbd.ang || 0) : 0;
        ctx.save(); ctx.translate(bcx2, bcy2); ctx.rotate(bang);
        var bcol = ['#ff5a5a', '#ffffff', '#ffd23c', '#ffffff', '#4aa8ff', '#ffffff'];
        for (i = 0; i < 6; i++) { ctx.fillStyle = bcol[i]; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, bra, i * Math.PI / 3, (i + 1) * Math.PI / 3); ctx.closePath(); ctx.fill(); }
        ctx.strokeStyle = 'rgba(40,40,70,.55)'; ctx.lineWidth = 1.5;
        for (i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(i * Math.PI / 3) * bra, Math.sin(i * Math.PI / 3) * bra); ctx.stroke(); }
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fill(); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = 'rgba(40,40,70,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bcx2, bcy2, bra, 0, 7); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(bcx2 - bra * 0.38, bcy2 - bra * 0.42, bra * 0.22, bra * 0.12, -0.7, 0, 7); ctx.fill();   // shine (doesn't spin)
        dotX = x + 4; dotY = y + 4;
        break;
      case 'goo':                                                         // a 2x2 lump drawn exactly like slime coat (cells melt into one blob)
        var gInfo = o.layout && o.layout.gooInfo ? o.layout.gooInfo[pc.id] : null;
        var gCells = gInfo || [{ c: pc.gx, r: pc.gy }, { c: pc.gx + 1, r: pc.gy }, { c: pc.gx, r: pc.gy + 1 }, { c: pc.gx + 1, r: pc.gy + 1 }];
        var gSet = {};
        gCells.forEach(function (gc) { if (!gc.frozen) gSet[U.cellKey(gc.c, gc.r)] = true; });
        gCells.forEach(function (gc) {
          if (gc.frozen) return;
          var gnb = coatNb(gSet, gc.c, gc.r);
          slimeCell(ctx, gc.c, gc.r, t, o.ghost ? 0.9 : null, gnb, false);
          slimeCell(ctx, gc.c, gc.r, t + 1.7, o.ghost ? 0.9 : null, gnb, false);                 // two layers: a block of slime is deeper than a coat
          if (gc.lvl >= 2) { ctx.fillStyle = 'rgba(8,70,20,.3)'; ctx.fillRect(gc.c * TILE - 2, gc.r * TILE - 2, TILE + 4, TILE + 4); }
        });
        if (gInfo) gInfo.forEach(function (gc) {
          var cx0 = gc.c * TILE, cy0 = gc.r * TILE;
          if (gc.frozen) {                                                // frozen goo: a glassy, hard block
            ctx.fillStyle = 'rgba(170,230,255,.9)'; rr(ctx, cx0 + 1, cy0 + 1, TILE - 2, TILE - 2, 5); ctx.fill();
            ctx.strokeStyle = 'rgba(70,140,190,.9)'; ctx.lineWidth = 2; ctx.stroke();
            ctx.fillStyle = 'rgba(70,220,90,.35)'; ctx.beginPath(); ctx.arc(cx0 + 11, cy0 + 20, 4, 0, 7); ctx.arc(cx0 + 22, cy0 + 12, 3, 0, 7); ctx.fill();   // frozen bubbles
            ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx0 + 6, cy0 + 8); ctx.lineTo(cx0 + 14, cy0 + 5); ctx.stroke();
          }
        });
        break;
      case 'blackhole':
        var bx = x + w / 2, by = y + h / 2;
        var gr = ctx.createRadialGradient(bx, by, 4, bx, by, 34);
        gr.addColorStop(0, '#000'); gr.addColorStop(0.55, '#150a2e'); gr.addColorStop(1, 'rgba(120,70,220,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(bx, by, 34, 0, 7); ctx.fill();
        ctx.lineWidth = 3; ctx.lineCap = 'round';
        for (i = 0; i < 3; i++) {
          ctx.strokeStyle = 'rgba(' + (170 + i * 25) + ',' + (120 + i * 20) + ',255,' + (0.75 - i * 0.18) + ')';
          ctx.beginPath(); ctx.arc(bx, by, 14 + i * 7, t * (3.2 - i * 0.7) + i * 2, t * (3.2 - i * 0.7) + i * 2 + 2.2); ctx.stroke();
        }
        ctx.lineCap = 'butt';
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(bx, by, 11, 0, 7); ctx.fill();
        dotX = x + 8; dotY = y + 8;
        break;
      case 'cannon':
        var ccx = x + w / 2, ccy = y + h / 2, cang = pc.r * Math.PI / 4;
        ctx.save(); ctx.translate(ccx, ccy); ctx.rotate(cang);
        ctx.fillStyle = '#5a5f75'; rr(ctx, -13, -34, 26, 40, 6); ctx.fill();            // barrel points "up" in its own frame
        ctx.fillStyle = '#2b2f3f'; rr(ctx, -16, -36, 32, 9, 4); ctx.fill();
        ctx.fillStyle = '#3a3f55'; ctx.beginPath(); ctx.arc(0, 8, 22, 0, 7); ctx.fill();
        ctx.fillStyle = '#7b84a8'; ctx.beginPath(); ctx.arc(0, 8, 9, 0, 7); ctx.fill();
        ctx.restore();
        var cc = o.sim && o.sim.cannons ? o.sim.cannons.filter(function (k) { return k.pid === pc.id; })[0] : null;
        if (cc && cc.held) { ctx.fillStyle = 'rgba(255,230,120,.5)'; ctx.beginPath(); ctx.arc(ccx, ccy, 22 + Math.sin(t * 40) * 3, 0, 7); ctx.fill(); }
        dotX = x + 6; dotY = y + 6;
        break;
      case 'bomb':
        var bb = x + w / 2, bcy2 = y + h / 2, br = Math.min(w, h) / 2 - 3, flick = false;
        ctx.fillStyle = flick ? '#d83a3a' : '#2c2f3a'; ctx.beginPath(); ctx.arc(bb, bcy2 + 2, br, 0, 7); ctx.fill();
        ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(bb - br * 0.35, bcy2 - br * 0.25, br * 0.22, 0, 7); ctx.fill();
        ctx.strokeStyle = '#c9a36b'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(bb + br * 0.3, bcy2 - br * 0.8); ctx.quadraticCurveTo(bb + br * 0.6, bcy2 - br * 1.3, bb + br * 0.9, bcy2 - br * 1.2); ctx.stroke();
        ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(bb + br * 0.9, bcy2 - br * 1.2, 3 + Math.sin(t * 25) * 1.2, 0, 7); ctx.fill();
        dotX = bb - br + 2; dotY = bcy2 - br + 2;
        break;
    }
    if (pc.slime && !o.noSlime) {                                       // a pre-slimed block: drawn as the real slime blob on that cell, so the preview matches what you get
      var sc = U.rotCell(def, pc.slime, pc.r);
      drawPiece(ctx, { type: 'slime', gx: pc.gx + sc[0], gy: pc.gy + sc[1], r: 0 }, t, { noRing: true, noDot: true, noSlime: true });
    }
    if (pc.color && !o.noDot && def.kind !== 'coat') {
      ctx.fillStyle = pc.color; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(dotX, dotY, 4, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (o.layout && o.layout.jammedSet[pc.id]) lockGlyph(ctx, lockX, lockY);
    ctx.restore();   // pose
    ctx.restore();
  }

  // draw a piece scaled to fit a box (cards, controller icons)
  function drawPieceFit(ctx, type, bx, by, bw, bh, color, slime) {
    var def = PIECES[type], pcs, pw, ph;
    if (def.kind === 'coat') {           // show a coat sitting on a plank so it reads as a coating
      pcs = [{ type: 'plank5', gx: 0, gy: 0, r: 0, dim: true }, { type: type, gx: def.w === 1 ? 2 : 1, gy: 0, r: 0, color: color }];
      pw = 5 * TILE; ph = TILE * 2.1;                                   // room above for the "drop ON the block" arrow
    } else {
      var d = U.dims(def, 0); pw = d.w * TILE; ph = d.h * TILE;
      pcs = [{ type: type, gx: 0, gy: 0, r: 0, color: color, slime: slime || null }];
    }
    var s = Math.min((bw - 12) / pw, (bh - 12) / ph, 1.6);
    ctx.save();
    ctx.translate(bx + bw / 2 - pw * s / 2, by + bh / 2 - ph * s / 2);
    ctx.scale(s, s);
    if (def.kind === 'coat') {
      var cc = { slime: '#58dc46', ice: '#9fe3ff', spike: '#ff6a74' }[def.coat] || '#fff', ax = (def.w === 1 ? 2.5 : 2.5) * TILE, bob = Math.sin(Date.now() / 260) * 4;
      ctx.save(); ctx.translate(0, TILE * 1.1);
      ctx.globalAlpha = 0.5; drawPiece(ctx, pcs[0], 0.4, { noRing: true, noDot: true }); ctx.globalAlpha = 1;   // the block it must land on, dimmed
      drawPiece(ctx, pcs[1], 0.4, { noRing: true });
      ctx.restore();
      ctx.fillStyle = cc; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 3; ctx.lineJoin = 'round';        // big arrow pointing down onto the block
      ctx.beginPath(); ctx.moveTo(ax - 7, 2 + bob); ctx.lineTo(ax + 7, 2 + bob); ctx.lineTo(ax + 7, 20 + bob); ctx.lineTo(ax + 16, 20 + bob); ctx.lineTo(ax, 40 + bob); ctx.lineTo(ax - 16, 20 + bob); ctx.lineTo(ax - 7, 20 + bob); ctx.closePath();
      ctx.stroke(); ctx.fill();
    } else pcs.forEach(function (pc) { drawPiece(ctx, pc, 0.4, { noRing: true }); });
    ctx.restore();
  }

  function drawBase(ctx, t) {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1b2547'); g.addColorStop(1, '#3a2f5c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (var gx = 0; gx <= U.COLS; gx++) for (var gy = 0; gy <= U.ROWS; gy++) ctx.fillRect(gx * TILE - 1, gy * TILE - 1, 2, 2);
    U.FIXED_SOLID.forEach(function (b, idx) {
      var x = b.c0 * TILE, y = b.r0 * TILE, w = (b.c1 - b.c0 + 1) * TILE, h = (b.r1 - b.r0 + 1) * TILE;
      ctx.fillStyle = '#3d4663'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = idx === 0 ? '#4fd18b' : '#f2c94c'; ctx.fillRect(x, y, w, 8);
      ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x, y + 8, w, 4);
    });
    // start label
    ctx.fillStyle = 'rgba(79,209,139,.6)'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(T('world.start'), 3.5 * TILE, 19 * TILE + 28);
    // flag
    var fx = 37.5 * TILE, fy = 19 * TILE;
    ctx.fillStyle = '#e9eefc'; ctx.fillRect(fx - 2, fy - 3 * TILE, 4, 3 * TILE);
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath();
    var wv = Math.sin(t * 4) * 3;
    ctx.moveTo(fx + 2, fy - 3 * TILE); ctx.lineTo(fx + 40, fy - 3 * TILE + 14 + wv); ctx.lineTo(fx + 2, fy - 3 * TILE + 28);
    ctx.fill();
    ctx.fillStyle = 'rgba(242,201,76,.8)'; ctx.fillText(T('world.goal'), 36 * TILE, 19 * TILE + 28);
  }


  /* ---------- character skins (Kenney "New Platformer Pack" astronauts, CC0) ----------
   * 5 base characters; with more players the next ones reuse them with a hue shift (pixel-recoloured once, then cached). */
  var BASES = ['beige', 'green', 'pink', 'purple', 'yellow'];
  var BASE_UI = ['#e2c3ab', '#5dd4aa', '#ff8aae', '#9b86ec', '#faba2d'];
  var POSES = ['idle', 'front', 'walk_a', 'walk_b', 'jump', 'climb_a', 'climb_b', 'duck', 'hit', 'shove'];
  var CUSTOM_POSES = { shove: true };                    // project-made sprites (assets/characters-custom), not part of the Kenney pack
  var SPR = 0.42, SPR_FEET = 127, SPR_MID = 64;            // draw scale; where the feet / centre line sit inside the 128px art
  var skinImgs = {}, skinCache = {}, skinWaiters = [];

  function skinFor(i) { i = Math.max(0, i | 0); return { base: i % BASES.length, v: Math.floor(i / BASES.length) }; }
  function hueShiftFor(skin) { return skin.v ? (skin.v * 70 + (skin.base === 0 ? 120 : 0)) % 360 : 0; }

  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
    }
    return [h, s, l];
  }
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    function f(t) { t = (t + 1) % 1; return t < 1 / 6 ? 6 * t : t < 1 / 2 ? 1 : t < 2 / 3 ? 4 - 6 * t : 0; }
    if (!s) return [l * 255, l * 255, l * 255];
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [255 * (p + (q - p) * f(h + 1 / 3)), 255 * (p + (q - p) * f(h)), 255 * (p + (q - p) * f(h - 1 / 3))];
  }
  function isBody(h, s, l) { return s > 0.12 && !(h > 175 && h < 215 && l > 0.7); }      // not the glass helmet, eyes, or white bits
  function recolor(cv, skin) {
    var shift = hueShiftFor(skin); if (!shift) return;
    var x = cv.getContext('2d'), im = x.getImageData(0, 0, cv.width, cv.height), d = im.data;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 8) continue;
      var c = rgb2hsl(d[i], d[i + 1], d[i + 2]);
      if (!isBody(c[0], c[1], c[2])) continue;
      var s = skin.base === 0 ? Math.min(1, c[1] * 1.6 + 0.2) : c[1];                  // the beige one needs some colour before a hue shift shows
      var o = hsl2rgb(c[0] + shift, s, c[2]); d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2];
    }
    x.putImageData(im, 0, 0);
  }
  function skinColor(skin) {
    var base = BASE_UI[skin.base], r = parseInt(base.slice(1, 3), 16), g = parseInt(base.slice(3, 5), 16), b = parseInt(base.slice(5, 7), 16);
    if (!skin.v) return base;
    var c = rgb2hsl(r, g, b), s = skin.base === 0 ? Math.min(1, c[1] * 1.6 + 0.2) : c[1], o = hsl2rgb(c[0] + hueShiftFor(skin), s, c[2]);
    return 'rgb(' + Math.round(o[0]) + ',' + Math.round(o[1]) + ',' + Math.round(o[2]) + ')';
  }
  function skinImg(base, pose) {
    var k = base + '_' + pose, im = skinImgs[k];
    if (!im) {
      im = skinImgs[k] = new Image(); im.onload = function () { var w = skinWaiters.slice(); skinWaiters = []; w.forEach(function (f) { f(); }); };
      im.src = 'assets/' + (CUSTOM_POSES[pose] ? 'characters-custom' : 'characters') + '/character_' + BASES[base] + '_' + pose + '.svg';
    }
    return im.complete && im.naturalWidth ? im : null;
  }
  function preloadSkins() { for (var b = 0; b < BASES.length; b++) POSES.forEach(function (p) { skinImg(b, p); }); }
  function getSprite(skin, pose, tint) {
    var key = skin.base + '_' + skin.v + '_' + pose + (tint ? '_t' : ''), c = skinCache[key];
    if (c) return c;
    var im = skinImg(skin.base, pose); if (!im) return null;
    c = document.createElement('canvas'); c.width = c.height = 128;
    var x = c.getContext('2d'); x.drawImage(im, 0, 0, 128, 128);
    recolor(c, skin);
    if (tint) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(80,215,60,.55)'; x.fillRect(0, 0, 128, 128); }
    return (skinCache[key] = c);
  }
  function posePick(p, t) {
    if (p.pushAnim > 0) return 'shove';                                                  // mid-shove
    if (p.climbing) return (Math.abs(p.vy) > 20 && Math.floor(t * 6) % 2) ? 'climb_b' : 'climb_a';   // on a ladder: arms alternate while moving
    if (!p.onGround && (p.wall || p.clingN)) return (Math.floor(t * 5) % 2 && Math.abs(p.vy) > 20) ? 'climb_b' : 'climb_a';
    if (!p.onGround) return 'jump';
    if (Math.abs(p.vx) > 25) return Math.floor(t * (5 + Math.abs(p.vx) / 40)) % 2 ? 'walk_b' : 'walk_a';
    return 'idle';
  }
  function drawSprite(ctx, p, skin) {
    var t = performance.now() / 1000, sp = getSprite(skin, posePick(p, t), !!p.slimed);
    if (!sp) return false;
    var s = SPR * 128, cx = p.x + p.w / 2, fy = p.y + p.h;
    ctx.save(); ctx.translate(cx, fy); if (p.face < 0) ctx.scale(-1, 1);
    ctx.drawImage(sp, -SPR_MID * SPR, -SPR_FEET * SPR, s, s);
    ctx.restore(); return true;
  }
  // a little portrait (front pose); returns false if the art has not loaded yet
  function drawFace(ctx, skin, cx, cy, size) {
    var sp = getSprite(skin, 'front'); if (!sp) return false;
    var k = size / 128 * 1.25;
    ctx.drawImage(sp, cx - 64 * k, cy - 80 * k, 128 * k, 128 * k); return true;
  }
  function faceCanvas(skin, px) {
    var c = document.createElement('canvas'); c.width = c.height = px;
    function go() { var x = c.getContext('2d'); x.clearRect(0, 0, px, px); if (!drawFace(x, skin, px / 2, px / 2, px * 0.8)) { skinImg(skin.base, 'front'); skinWaiters.push(go); } }
    go(); return c;
  }

  // tiny "what are they playing on" icons: phone, keyboard, gamepad (centred on cx,cy, about `s` px wide)
  function deviceIcon(ctx, kind, cx, cy, s, col) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(s / 20, s / 20);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (kind === 'kbd') {
      rr(ctx, -9, -5.5, 18, 11, 2.2); ctx.stroke();
      for (var i = 0; i < 4; i++) { ctx.fillRect(-6.5 + i * 3.6, -3.2, 2, 2); ctx.fillRect(-5 + i * 3.6, 0.4, 2, 2); }
      ctx.fillRect(-4.5, 3.1, 9, 1.6);
    } else if (kind === 'pad') {
      ctx.beginPath(); ctx.moveTo(-5, -4.5); ctx.lineTo(5, -4.5);
      ctx.bezierCurveTo(9, -4.5, 11, 4, 8, 6); ctx.bezierCurveTo(6, 7, 4.8, 3, 3, 3);
      ctx.lineTo(-3, 3); ctx.bezierCurveTo(-4.8, 3, -6, 7, -8, 6); ctx.bezierCurveTo(-11, 4, -9, -4.5, -5, -4.5); ctx.closePath(); ctx.stroke();
      ctx.fillRect(-6.4, -2.2, 3.6, 1.2); ctx.fillRect(-5.2, -3.4, 1.2, 3.6);            // d-pad
      ctx.beginPath(); ctx.arc(4.2, -2.4, 0.9, 0, 7); ctx.arc(6.2, -0.6, 0.9, 0, 7); ctx.fill();
    } else {
      rr(ctx, -4.6, -8.5, 9.2, 17, 2.2); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 6, 0.9, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function drawPencil(ctx, cx, cy, s, col) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-Math.PI / 4); ctx.scale(s / 20, s / 20);
    ctx.fillStyle = col; ctx.fillRect(-2.2, -9, 4.4, 13); ctx.beginPath(); ctx.moveTo(-2.2, 4.5); ctx.lineTo(2.2, 4.5); ctx.lineTo(0, 9); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // a cut diamond: crown (table + facets) over a pavilion, with a glint
  function drawGem(ctx, cx, cy, r, t) {
    var top = cy - r * 0.75, mid = cy - r * 0.2, bot = cy + r, w = r;
    ctx.save(); ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(120,230,255,.9)'; ctx.shadowBlur = 8;
    ctx.fillStyle = '#3ab8ff'; ctx.beginPath(); ctx.moveTo(cx - w, mid); ctx.lineTo(cx - w * 0.55, top); ctx.lineTo(cx + w * 0.55, top); ctx.lineTo(cx + w, mid); ctx.lineTo(cx, bot); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#9af2ff'; ctx.beginPath(); ctx.moveTo(cx - w * 0.55, top); ctx.lineTo(cx + w * 0.55, top); ctx.lineTo(cx + w * 0.3, mid); ctx.lineTo(cx - w * 0.3, mid); ctx.closePath(); ctx.fill();   // table
    ctx.fillStyle = '#6fd6ff'; ctx.beginPath(); ctx.moveTo(cx - w, mid); ctx.lineTo(cx - w * 0.55, top); ctx.lineTo(cx - w * 0.3, mid); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b48cff'; ctx.beginPath(); ctx.moveTo(cx + w, mid); ctx.lineTo(cx + w * 0.55, top); ctx.lineTo(cx + w * 0.3, mid); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a8fe0'; ctx.beginPath(); ctx.moveTo(cx - w, mid); ctx.lineTo(cx, bot); ctx.lineTo(cx - w * 0.3, mid); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7d5cd6'; ctx.beginPath(); ctx.moveTo(cx + w, mid); ctx.lineTo(cx, bot); ctx.lineTo(cx + w * 0.3, mid); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,90,.8)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(cx - w, mid); ctx.lineTo(cx - w * 0.55, top); ctx.lineTo(cx + w * 0.55, top); ctx.lineTo(cx + w, mid); ctx.lineTo(cx, bot); ctx.closePath(); ctx.moveTo(cx - w, mid); ctx.lineTo(cx + w, mid); ctx.stroke();
    var gl = (Math.sin(t * 4) + 1) / 2;                                                     // glint
    ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + gl * 0.6) + ')'; ctx.beginPath(); ctx.moveTo(cx - w * 0.3, top + 1); ctx.lineTo(cx - w * 0.1, top + 1); ctx.lineTo(cx - w * 0.35, mid - 1); ctx.lineTo(cx - w * 0.5, mid - 1); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function drawPlayer(ctx, p, color, name, o) {
    o = o || {};
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    var x = p.x, y = p.y;
    for (var gi = 0; gi < Math.min(p.gems || 0, 3); gi++) drawGem(ctx, x + p.w + 10 + gi * 2, y + 4 + gi * 9 + Math.sin(performance.now() / 300 + gi) * 1.5, 6, performance.now() / 1000 + gi);   // gems you are carrying
    if (!(o.skin && drawSprite(ctx, p, o.skin))) {      // fallback while the art loads (or if it is missing)
    ctx.fillStyle = color; rr(ctx, x, y, p.w, p.h, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 2; ctx.stroke();
    if (p.slimed) {                                   // covered in goo
      ctx.fillStyle = 'rgba(80,215,60,.55)'; rr(ctx, x - 1, y - 1, p.w + 2, p.h + 2, 7); ctx.fill();
    }
    var e = p.face >= 0 ? 1 : -1, ex = x + p.w / 2 + e * 2;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(ex - 4, y + 9, 3.6, 0, 7); ctx.arc(ex + 4, y + 9, 3.6, 0, 7); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(ex - 4 + e * 1.4, y + 9, 1.7, 0, 7); ctx.arc(ex + 4 + e * 1.4, y + 9, 1.7, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + 2, y + p.h - 5, p.w - 4, 5);
    }
    if (p.slimed) {                                   // goo drips
      ctx.fillStyle = 'rgba(80,215,60,.9)'; ctx.beginPath(); ctx.arc(x + 5, y + p.h + 2, 2.6, 0, 7); ctx.arc(x + p.w - 5, y + p.h + 4, 2.2, 0, 7); ctx.fill();
    }
    if (p.pushAnim > 0) {                                // shove: two arcs sweeping out in front
      var pf = p.face >= 0 ? 1 : -1, pk = 1 - p.pushAnim / 0.28, px0 = x + p.w / 2 + pf * (p.w / 2 + 2);
      ctx.strokeStyle = 'rgba(255,224,138,' + (0.9 * (1 - pk)).toFixed(2) + ')'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var pa = 0; pa < 2; pa++) { ctx.beginPath(); ctx.arc(px0 - pf * 6, y + p.h / 2, 8 + pk * 14 + pa * 7, pf > 0 ? -0.9 : Math.PI - 0.9 + 0.0, pf > 0 ? 0.9 : Math.PI + 0.9); ctx.stroke(); }
    }
    if (name && o.label !== false) {
      ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
      var ny = y - (o.skin ? 16 : 5);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(name, x + p.w / 2, ny);
      ctx.fillStyle = '#fff'; ctx.fillText(name, x + p.w / 2, ny);
    }
    ctx.restore();
  }

  // arrows can fly at any angle now (a.ang = direction of travel in radians)
  function drawArrow(ctx, a) {                                    // the crossbow's own bolt, bigger: wooden shaft, steel head, red fletching, dark outline so it shows on any background
    ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.ang); ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.beginPath(); ctx.ellipse(-6, 0, 22, 7, 0, 0, 7); ctx.fill();           // soft glow
    ctx.strokeStyle = '#2a1f10'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(8, 0); ctx.stroke();
    ctx.strokeStyle = '#e0cc9a'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(8, 0); ctx.stroke(); ctx.lineCap = 'butt';
    ctx.fillStyle = '#e8505b'; ctx.strokeStyle = '#2a1f10'; ctx.lineWidth = 1.5;                                    // fletching
    [[-1], [1]].forEach(function (sg) { ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-22, sg[0] * 7); ctx.lineTo(-24, sg[0] * 7); ctx.lineTo(-20, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); });
    ctx.fillStyle = '#e8eef9'; ctx.strokeStyle = '#2a1f10'; ctx.lineWidth = 2;                                      // steel head
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(6, -7); ctx.lineTo(6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // live flame jets (world coordinates straight from the sim: they follow rotating groups and stop at walls)
  function drawFlames(ctx, sim, t) {
    (sim.flameNow || []).forEach(function (f) {
      if (!f.on && !f.warn) return;
      var len = f.on ? f.len : Math.min(f.len, 16 + Math.sin(t * 40) * 4), n = 7, i;
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ang);
      ctx.globalAlpha = f.on ? 1 : 0.75;
      [['#ff5a1f', 1, 13], ['#ff9d2e', 0.8, 9], ['#ffe27a', 0.55, 5]].forEach(function (L) {
        ctx.fillStyle = L[0]; ctx.beginPath(); ctx.moveTo(14, -L[2] * 0.55);
        for (i = 0; i <= n; i++) {
          var u = i / n, wob = Math.sin(t * 30 + i * 1.7 + L[1] * 3) * 3.5;
          ctx.lineTo(14 + u * len * L[1], -L[2] * (1 - u * 0.85) + wob * (1 - u * 0.5));
        }
        for (i = n; i >= 0; i--) {
          var v = i / n, wob2 = Math.sin(t * 27 + i * 2.1 + L[1] * 5) * 3.5;
          ctx.lineTo(14 + v * len * L[1], L[2] * (1 - v * 0.85) + wob2 * (1 - v * 0.5));
        }
        ctx.closePath(); ctx.fill();
      });
      ctx.restore();
    });
  }

  // wind: faint streaks drifting along each lane, as far as it reaches
  // lightning: a jagged polyline between two points (seeded by time so it flickers ~25 times a second)
  function bolt(ctx, x0, y0, x1, y1, amp, seg, seed) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, i;
    ctx.beginPath(); ctx.moveTo(x0, y0);
    for (i = 1; i < seg; i++) {
      var u = i / seg, j = (Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453) % 1, off = (j - 0.5) * 2 * amp * (1 - Math.abs(u - 0.5) * 0.6);
      ctx.lineTo(x0 + dx * u + nx * off, y0 + dy * u + ny * off);
    }
    ctx.lineTo(x1, y1); ctx.stroke();
  }
  function drawZaps(ctx, sim, t) {
    var fl = Math.floor(t * 25), i, k;
    (sim.zapNow || []).forEach(function (z) {
      if (!z.on && !z.warn) return;
      ctx.save(); ctx.translate(z.x, z.y); ctx.rotate(z.ang); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (z.warn) {                                                    // charging: little arcs hopping around the muzzle
        ctx.strokeStyle = 'rgba(170,220,255,.85)'; ctx.lineWidth = 1.6;
        for (i = 0; i < 3; i++) bolt(ctx, 14, 0, 14 + 10 + ((fl + i) % 3) * 6, ((fl * 7 + i * 5) % 11) - 5, 5, 4, fl + i * 3.1);
      } else {
        var len = z.len, x0 = 14;
        ctx.shadowColor = '#7cc4ff'; ctx.shadowBlur = 16;
        ctx.strokeStyle = 'rgba(90,160,255,.9)'; ctx.lineWidth = 7; bolt(ctx, x0, 0, 16 + len, 0, 6, Math.max(4, Math.round(len / 12)), fl);
        ctx.shadowBlur = 0; ctx.strokeStyle = '#d8f0ff'; ctx.lineWidth = 3.2; bolt(ctx, x0, 0, 16 + len, 0, 6, Math.max(4, Math.round(len / 12)), fl);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; bolt(ctx, x0, 0, 16 + len, 0, 9, Math.max(4, Math.round(len / 10)), fl + 7.7);
        if (z.hitC) { ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(16 + len, 0, 6 + (fl % 3), 0, 7); ctx.fill(); }
      }
      ctx.restore();
    });
    if (!(sim.zapCells || []).length) return;
    // electrified metal: glow and arcs are painted on a scratch layer, then cut to the silhouette of the pieces themselves, so they follow the shapes instead of showing a grid of cells
    var cv = ctx.canvas, tr = ctx.getTransform(), E = scratch('E', cv), M = scratch('M', cv), pids = {}, cells = sim.zapCells, n;
    cells.forEach(function (c) { pids[c.pid] = true; });
    // only the box around the electric cells is touched (clear / mask / composite), never the whole canvas
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    cells.forEach(function (c) { x0 = Math.min(x0, c.o.cx - 26); y0 = Math.min(y0, c.o.cy - 26); x1 = Math.max(x1, c.o.cx + 26); y1 = Math.max(y1, c.o.cy + 26); });
    var px0 = Math.max(0, Math.floor(Math.min(tr.a * x0 + tr.e, tr.a * x1 + tr.e))), px1 = Math.min(cv.width, Math.ceil(Math.max(tr.a * x0 + tr.e, tr.a * x1 + tr.e)));
    var py0 = Math.max(0, Math.floor(Math.min(tr.d * y0 + tr.f, tr.d * y1 + tr.f))), py1 = Math.min(cv.height, Math.ceil(Math.max(tr.d * y0 + tr.f, tr.d * y1 + tr.f)));
    var rw = px1 - px0, rh = py1 - py0;
    if (rw <= 0 || rh <= 0) return;
    M.setTransform(1, 0, 0, 1, 0, 0); M.clearRect(px0, py0, rw, rh);
    M.save(); M.setTransform(tr); M.beginPath(); M.rect(x0, y0, x1 - x0, y1 - y0); M.clip();
    (sim.pieces || []).forEach(function (pc) { if (pids[pc.id]) drawPiece(M, pc, sim.t, { layout: sim.layout, sim: sim, noDot: true, noRing: true, noSlime: true }); });
    M.restore();
    function pass(alpha, paint) {
      E.setTransform(1, 0, 0, 1, 0, 0); E.globalCompositeOperation = 'source-over'; E.clearRect(px0, py0, rw, rh);
      E.save(); E.setTransform(tr); E.beginPath(); E.rect(x0, y0, x1 - x0, y1 - y0); E.clip(); paint(E); E.restore();
      E.setTransform(1, 0, 0, 1, 0, 0); E.globalCompositeOperation = 'destination-in'; E.drawImage(M.canvas, px0, py0, rw, rh, px0, py0, rw, rh); E.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha; ctx.drawImage(E.canvas, px0, py0, rw, rh, px0, py0, rw, rh); ctx.restore();
    }
    pass(1, function (g) {                                               // one layer: a single union-path glow (no stacked alpha at cell borders) plus the arcs
      g.fillStyle = 'rgba(130,200,255,.3)'; g.beginPath();
      cells.forEach(function (c) { var o = c.o, cs = o.c, sn = o.s, ax = 17 * cs, ay = 17 * sn, bx = -17 * sn, by = 17 * cs; g.moveTo(o.cx - ax + bx, o.cy - ay + by); g.lineTo(o.cx + ax + bx, o.cy + ay + by); g.lineTo(o.cx + ax - bx, o.cy + ay - by); g.lineTo(o.cx - ax - bx, o.cy - ay - by); g.closePath(); });
      g.fill('nonzero');
      g.lineCap = 'round'; g.shadowColor = '#7cc4ff'; g.shadowBlur = 8; g.strokeStyle = 'rgba(235,248,255,.95)'; g.lineWidth = 2;
      cells.forEach(function (c) {
        var o = c.o;
        g.save(); g.translate(o.cx, o.cy); g.rotate(Math.atan2(o.s, o.c));
        for (k = 0; k < 2; k++) {
          var sd = fl + (o.cx * 0.37 + o.cy * 0.11) + k * 5.3;
          bolt(g, -17, ((sd * 7) % 5 - 2) * 6, 17, ((sd * 11) % 5 - 2) * 6, 7, 5, sd);
        }
        g.restore();
      });
      g.shadowBlur = 0;
    });
  }
  var scratchCv = {};
  function scratch(name, cv) {
    var c = scratchCv[name];
    if (!c) c = scratchCv[name] = document.createElement('canvas');
    if (c.width !== cv.width || c.height !== cv.height) { c.width = cv.width; c.height = cv.height; }
    return c.getContext('2d');
  }
  function drawFans(ctx, sim, t) {
    (sim.fanNow || []).forEach(function (l, li) {
      if (l.len < 4) return;
      ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.ang);
      for (var i = 0; i < 6; i++) {
        var u = ((t * 1.3 + i / 6 + li * 0.37) % 1), lat = Math.sin(i * 12.9 + li * 3.1) * 11, px = u * l.len, a = 0.5 * (1 - u);
        ctx.strokeStyle = 'rgba(215,238,255,' + a + ')'; ctx.lineWidth = 2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(px, lat); ctx.lineTo(Math.min(l.len, px + 11), lat); ctx.stroke();
      }
      ctx.restore();
    });
  }

  // radial "giving up" progress, drawn beside the character while its player holds the button
  function drawGiveUp(ctx, x, y, f, color) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(10,14,30,.8)'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.stroke();
    ctx.strokeStyle = f > 0.8 ? '#ff6b6b' : '#ffd166'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 9, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('x', 0, 3);
    ctx.restore();
  }

  // small icon for phone pick buttons
  function pieceIcon(canvas, type, slime) {
    var c = canvas.getContext('2d');
    c.clearRect(0, 0, canvas.width, canvas.height);
    drawPieceFit(c, type, 0, 0, canvas.width, canvas.height, null, slime);
  }

  window.UCH.R = {
    rr: rr, drawPiece: drawPiece, drawPieceFit: drawPieceFit, drawBase: drawBase, drawPlayer: drawPlayer, deviceIcon: deviceIcon, drawPencil: drawPencil, skinFor: skinFor, skinColor: skinColor, drawFace: drawFace, faceCanvas: faceCanvas, preloadSkins: preloadSkins,
    drawArrow: drawArrow, pieceIcon: pieceIcon, drawLinks: drawLinks, linkBlob: linkBlob, drawFlames: drawFlames, drawGem: drawGem, drawZaps: drawZaps, drawFans: drawFans, drawGiveUp: drawGiveUp
  };
})();
