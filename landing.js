/* Scramble Party - landing page: host a game (the big screen) or join one (a phone). Shown when the URL has neither ?host nor ?join. */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search);
  if (qs.get('join') || qs.get('host')) return;
  var U = window.UCH, T = U.T, room = U.room;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function go(params) { var p = new URLSearchParams(location.search); p.delete('host'); p.delete('join'); Object.keys(params).forEach(function (k) { p.set(k, params[k]); }); location.search = p.toString(); }

  var ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var standalone = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches);
  var el = document.createElement('div'); el.id = 'landing'; document.body.appendChild(el); document.body.classList.add('landing');

  function home() {
    el.innerHTML = '<div class="lbox"><img class="logo" src="assets/logo.svg" alt="' + esc(T('app.title')) + '"><p class="tag">' + esc(T('lobby.tagline')) + '</p>' +
      '<button id="lhost" class="lbtn primary"><b>' + esc(T('landing.host')) + '</b><small>' + esc(T('landing.hostSub')) + '</small></button>' +
      '<button id="ljoin" class="lbtn"><b>' + esc(T('landing.join')) + '</b><small>' + esc(T('landing.joinSub')) + '</small></button>' +
      (ios && !standalone ? '<p class="tip">' + esc(T('landing.iosTip')) + '</p>' : '') + '</div>';
    document.getElementById('lhost').onclick = function () { go({ host: '1' }); };
    document.getElementById('ljoin').onclick = joinForm;
  }
  function joinForm() {
    el.innerHTML = '<div class="lbox"><h1>' + esc(T('landing.join')) + '</h1><p class="tag">' + esc(T('landing.codeHelp', { n: room.LEN })) + '</p>' +
      '<input id="lcode" class="lcode" maxlength="' + room.LEN + '" placeholder="' + esc('ABCD'.slice(0, room.LEN)) + '" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" inputmode="text" aria-label="' + esc(T('landing.codeLabel')) + '">' +
      '<p id="lerr" class="err"></p>' +
      '<button id="lgo" class="lbtn primary center1"><b>' + esc(T('ctrl.join')) + '</b></button>' +
      '<button id="lback" class="lbtn ghost center1"><b>' + esc(T('landing.back')) + '</b></button></div>';
    var inp = document.getElementById('lcode'), err = document.getElementById('lerr');
    inp.oninput = function () { var c = room.clean(inp.value); if (inp.value !== c) inp.value = c; err.textContent = ''; };
    function submit() { var c = room.clean(inp.value); if (c.length !== room.LEN) { err.textContent = T('landing.badCode', { n: room.LEN }); return; } go({ join: c }); }
    document.getElementById('lgo').onclick = submit;
    inp.onkeydown = function (e) { if (e.key === 'Enter') submit(); };
    document.getElementById('lback').onclick = home;
    setTimeout(function () { inp.focus(); }, 50);
  }
  home();
})();
