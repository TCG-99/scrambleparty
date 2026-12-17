/* Scramble Party - short game codes. The code people type/scan (4 letters+digits, no look-alikes) maps to a PeerJS id by adding a prefix. */
(function () {
  'use strict';
  var UCH = window.UCH = window.UCH || {};
  var PREFIX = 'scramble-', ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', LEN = 4;
  UCH.room = {
    LEN: LEN,
    newCode: function () { var s = ''; for (var i = 0; i < LEN; i++) s += ALPHABET.charAt(Math.floor(Math.random() * ALPHABET.length)); return s; },
    // what a person typed -> a clean code (uppercase, only valid characters; O/0 and I/1 are never used so they are mapped to what they look like)
    clean: function (s) {
      return String(s || '').toUpperCase().replace(/O/g, '0').replace(/I/g, '1').replace(/[^A-Z0-9]/g, '').replace(/0/g, '').replace(/1/g, '').slice(0, LEN);
    },
    peerId: function (code) { code = String(code || ''); return /^uchlan-|^scramble-/.test(code) ? code : PREFIX + String(code).toUpperCase(); }
  };
})();
