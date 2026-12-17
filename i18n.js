/* Scramble Party - translations. Strings live in lang/<code>.json (en, es). Add a language by dropping in another file and adding its code to LANGS.
 * Language is picked per device: ?lang=xx in the URL, else the saved choice, else the browser language (Spanish browsers get Spanish). */
(function () {
  'use strict';
  var UCH = window.UCH = window.UCH || {};
  var LANGS = ['en', 'es'], DEFAULT = 'en';

  function detect() {
    var q = null;
    try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { /* ignore */ }
    if (q && LANGS.indexOf(q.slice(0, 2).toLowerCase()) >= 0) { try { localStorage.setItem('uch_lang', q.slice(0, 2).toLowerCase()); } catch (e) { /* ignore */ } return q.slice(0, 2).toLowerCase(); }
    try { var s = localStorage.getItem('uch_lang'); if (s && LANGS.indexOf(s) >= 0) return s; } catch (e) { /* ignore */ }
    var prefs = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || DEFAULT];
    for (var i = 0; i < prefs.length; i++) { var c = String(prefs[i]).slice(0, 2).toLowerCase(); if (LANGS.indexOf(c) >= 0) return c; }
    return DEFAULT;
  }
  // tiny blocking load: the files are a few KB, and everything else needs the strings straight away
  function load(code) {
    try {
      var x = new XMLHttpRequest(); x.open('GET', 'lang/' + code + '.json', false); x.send(null);
      if (x.status === 200 || (x.status === 0 && x.responseText)) return JSON.parse(x.responseText);
    } catch (e) { /* ignore */ }
    return {};
  }

  var lang = detect(), en = lang === DEFAULT ? null : load(DEFAULT), dict = lang === DEFAULT ? load(DEFAULT) : load(lang);
  if (!en) en = dict;

  function T(key, params) {
    var s = dict[key]; if (s == null) s = en[key]; if (s == null) s = key;
    if (params) s = s.replace(/\{(\w+)\}/g, function (m, k) { return params[k] != null ? params[k] : m; });
    return s;
  }
  function has(key) { return dict[key] != null || en[key] != null; }

  UCH.lang = lang; UCH.T = T;
  UCH.pieceName = function (type) { var d = UCH.PIECES && UCH.PIECES[type]; return has('piece.' + type + '.name') ? T('piece.' + type + '.name') : (d ? d.name : type); };
  UCH.pieceTip = function (type) { var d = UCH.PIECES && UCH.PIECES[type]; return has('piece.' + type + '.tip') ? T('piece.' + type + '.tip') : ((d && d.tip) || ''); };
  try { document.documentElement.lang = lang; document.title = T('app.title'); } catch (e) { /* ignore */ }
})();
