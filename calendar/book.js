(function () {
  'use strict';
  var API = window.CAL_API;
  var app = document.getElementById('app');
  var DAY = 86400000;

  var ICON = {
    back: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
    left: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Not offered in this visitor's country: show nothing that says whose page it is.
  function blocked() {
    document.title = 'Page not available';
    app.className = 'card narrow';
    app.innerHTML = '<div class="msg"><h1>Page not available</h1></div>';
  }

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: {} };
    if (opts.body) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    return fetch(API + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 451) { blocked(); return new Promise(function () {}); }
        if (!r.ok) { var e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
        return j;
      });
    }, function () { throw new Error('Could not reach the booking service. Check your connection and try again.'); });
  }

  // ---------- time zone + formatting ----------
  var store = {};
  try { store = window.localStorage; } catch (e) { store = {}; }
  var tz = (store.calTz) || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  var hc = Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hourCycle;
  var h24 = store.calH24 ? store.calH24 === '1' : !(hc === 'h12' || hc === 'h11');
  var fcache = {};

  function f(opts) {
    var k = JSON.stringify(opts) + tz;
    if (!fcache[k]) fcache[k] = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz }, opts));
    return fcache[k];
  }
  function ymd(ms) {
    var o = {};
    f({ year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    return o.year + '-' + o.month + '-' + o.day;
  }
  function fmtTime(ms) {
    if (h24) return f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
    var o = {};
    f({ hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    return o.hour + ':' + o.minute + (o.dayPeriod || '').toLowerCase();
  }
  function fmtDay(ms) { return f({ weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(ms)); }
  function fmtFull(ms) { return f({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(ms)); }
  function tzLabel(z) { return z.replace(/_/g, ' ').replace(/\//g, ' / '); }
  function nowParts() { var k = ymd(Date.now()).split('-'); return { y: +k[0], m: +k[1], key: k.join('-') }; }

  function locIcon(kind) { return kind === 'phone' ? ICON.phone : kind === 'meet' ? ICON.video : ICON.pin; }
  function locText(t) {
    if (t.location_kind === 'meet') return 'Google Meet';
    if (t.location_kind === 'phone') return 'Phone call, I will call you';
    if (t.location_kind === 'in_person') return t.location_detail || 'In person';
    return 'Details in the invite';
  }

  // ---------- state ----------
  var params = new URLSearchParams(location.search);
  var S = {
    type: null, profile: null, view: null, cache: {}, selDay: null, picked: null,
    reschedule: params.get('reschedule'), former: null, loadingMonth: false, autoAdvanced: 0, error: ''
  };

  var keep = (function () {
    var k = new URLSearchParams(location.search), o = [];
    ['name', 'email'].forEach(function (n) { if (k.get(n)) o.push(n + '=' + encodeURIComponent(k.get(n))); });
    return o.join('&');
  })();
  function setUrl(q, replace) {
    var u = location.pathname + ((q || keep) ? '?' + [q, keep].filter(Boolean).join('&') : '');
    if (replace) history.replaceState(null, '', u); else history.pushState(null, '', u);
  }

  window.addEventListener('popstate', function () {
    params = new URLSearchParams(location.search);
    S.reschedule = params.get('reschedule');
    start();
  });

  function start() {
    var slug = params.get('t');
    if (slug) loadType(slug); else loadList();
  }

  function fail(title, text) {
    app.className = 'card narrow';
    app.innerHTML = '<div class="msg"><h1>' + esc(title) + '</h1><p>' + esc(text) + '</p></div>';
  }

  // ---------- branding ----------
  function safeUrl(u) { return typeof u === 'string' && /^(https:\/\/|http:\/\/localhost[:/])[^\s"'()]+$/.test(u) ? u : ''; }
  function applyBrand(b) {
    if (!b) return;
    var root = document.documentElement.style;
    if (/^#[0-9A-Fa-f]{6}$/.test(b.color || '')) root.setProperty('--brand', b.color);
    if (safeUrl(b.photo)) root.setProperty('--photo', 'url("' + b.photo + '")');
  }
  function logoHtml(b) { return b && safeUrl(b.logo) ? '<img class="logo" src="' + esc(b.logo) + '" alt="">' : ''; }
  function linksHtml(b) {
    if (!b) return '';
    var out = '';
    var li = /^https?:\/\/[^\s"'<>]+$/.test(b.linkedin || '') ? b.linkedin : '';
    var web = /^https?:\/\/[^\s"'<>]+$/.test(b.website || '') ? b.website : '';
    if (li) out += '<a class="plink" href="' + esc(li) + '" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9 9h3.8v1.7h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.4c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9V21H9z"/></svg>LinkedIn</a>';
    if (web) out += '<a class="plink" href="' + esc(web) + '" target="_blank" rel="noopener">' + ICON.globe + esc(web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) + '</a>';
    return out ? '<div class="plinks">' + out + '</div>' : '';
  }
  function topBanner() {
    var b = S.type && S.type.brand;
    var u = b && safeUrl(b.banner);
    return u ? '<img class="banner top" src="' + esc(u) + '" alt="Banner">' : '';
  }
  function videoHtml(b, title) {
    return b && safeUrl(b.video) ? '<div class="video' + (/linkedin\.com/.test(b.video) ? ' li' : '') + '"><iframe src="' + esc(b.video) + '" title="' + esc(title || 'Welcome video') + '" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>' : '';
  }

  // ---------- list of meeting types ----------
  function loadList() {
    api('/api/profile').then(function (p) {
      S.profile = p;
      applyBrand(p.brand);
      var banner = p.brand && safeUrl(p.brand.banner);
      app.className = 'card narrow' + (banner ? ' has-banner' : '');
      var items = p.types.map(function (t) {
        return '<li><button type="button" class="type" data-slug="' + esc(t.slug) + '"><span class="dot" aria-hidden="true"></span>' +
          '<span class="tt"><b>' + esc(t.title) + '</b><span>' + t.duration + ' min, ' + esc(locText(t)) + '</span></span>' + ICON.chev + '</button></li>';
      }).join('');
      app.innerHTML = '<div style="flex:1;min-width:0">' + (banner ? '<img class="banner" src="' + esc(banner) + '" alt="Banner">' : '') +
        '<div class="intro"><div class="head"><div class="avatar lg" role="img" aria-label="' + esc(p.name) + '"></div>' + logoHtml(p.brand) +
        '<h1>' + esc(p.name) + '</h1>' + (p.headline ? '<p class="hl">' + esc(p.headline) + '</p>' : '') + linksHtml(p.brand) +
        (p.welcome ? '<p class="w">' + esc(p.welcome) + '</p>' : '') + videoHtml(p.brand, 'Welcome from ' + p.name) + '</div>' +
        (p.types.length ? '<ul class="types" style="list-style:none">' + items + '</ul>' : '<p class="empty" style="text-align:center;padding:30px">No meeting types are open right now.</p>') +
        '</div></div>';
      app.querySelectorAll('.type').forEach(function (b) {
        b.addEventListener('click', function () { setUrl('t=' + encodeURIComponent(b.dataset.slug)); params = new URLSearchParams(location.search); start(); });
      });
      document.title = 'Book a time with ' + p.name;
    }).catch(function (e) { fail('Booking is not available', e.message); });
  }

  // ---------- booking a type ----------
  function loadType(slug) {
    var jobs = [api('/api/types/' + encodeURIComponent(slug))];
    if (S.reschedule) jobs.push(api('/api/booking/' + encodeURIComponent(S.reschedule)));
    Promise.all(jobs).then(function (r) {
      S.type = r[0];
      applyBrand(S.type.brand);
      S.former = r[1] || null;
      if (S.former && !S.former.can_change) {
        fail('This booking can no longer be changed', 'It was cancelled or the time has passed.');
        return;
      }
      document.title = S.type.title + ' with ' + S.type.host.name;
      var np = nowParts();
      S.view = { y: np.y, m: np.m };
      S.selDay = null; S.picked = null; S.autoAdvanced = 0;
      renderCalendarStep();
    }).catch(function (e) { fail('This link is not available', e.message); });
  }

  function sideHtml(extra) {
    var t = S.type;
    var canBack = !S.reschedule;
    return '<aside class="side' + (extra ? '' : ' full') + '">' +
      (canBack ? '<button type="button" class="back" id="back" aria-label="Back">' + ICON.back + '</button>' : '') +
      logoHtml(t.brand) +
      '<div class="who"><div class="avatar" role="img" aria-label="' + esc(t.host.name) + '"></div><span class="host">' + esc(t.host.name) + '</span></div>' +
      (extra ? '' : linksHtml(t.brand)) +
      '<h1>' + esc(t.title) + '</h1><ul class="meta">' +
      '<li>' + ICON.clock + '<span>' + t.duration + ' min</span></li>' +
      '<li>' + locIcon(t.location_kind) + '<span>' + esc(locText(t)) + '</span></li>' +
      (extra || '') + '</ul>' +
      (t.description ? '<p class="desc">' + esc(t.description) + '</p>' : '') +
      (extra ? '' : videoHtml(t.brand, 'Welcome from ' + t.host.name)) +
      (S.former ? '<div class="formerly"><b>Current time</b>' + esc(fmtFull(Date.parse(S.former.start))) + ', ' + esc(fmtTime(Date.parse(S.former.start))) + '</div>' : '') +
      '</aside>';
  }

  function bindBack(fn) {
    var b = document.getElementById('back');
    if (b) b.addEventListener('click', fn);
  }

  function monthWindow(y, m) {
    var from = Date.UTC(y, m - 1, 1) - 15 * 3600000;
    var to = Date.UTC(y, m, 1) + 15 * 3600000;
    return { from: Math.max(from, Date.now()), to: to };
  }

  function fetchMonth(y, m) {
    var key = y + '-' + m;
    if (S.cache[key]) return Promise.resolve(S.cache[key]);
    var w = monthWindow(y, m);
    if (w.to <= w.from) return Promise.resolve((S.cache[key] = []));
    var q = '/api/slots?type=' + encodeURIComponent(S.type.slug) + '&from=' + new Date(w.from).toISOString() + '&to=' + new Date(w.to).toISOString() +
      (S.reschedule ? '&reschedule=' + encodeURIComponent(S.reschedule) : '');
    return api(q).then(function (j) {
      S.cache[key] = j.slots.map(function (s) { return Date.parse(s); });
      return S.cache[key];
    });
  }

  function byDay(list) {
    var out = {};
    list.forEach(function (ms) { var k = ymd(ms); (out[k] = out[k] || []).push(ms); });
    return out;
  }

  function renderCalendarStep() {
    app.className = 'card' + (topBanner() ? ' with-top' : '');
    app.innerHTML = topBanner() + sideHtml('') +
      '<section class="main"><div class="calwrap"><h2>Select a date and time</h2>' +
      '<div class="monthbar"><button type="button" class="nav" id="prev" aria-label="Previous month">' + ICON.left + '</button>' +
      '<span class="m" id="mlabel"></span><button type="button" class="nav" id="next" aria-label="Next month">' + ICON.right + '</button></div>' +
      '<div class="dow" aria-hidden="true"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>' +
      '<div class="days" id="days" role="grid"></div>' +
      '<div class="note" id="note"></div>' +
      '<div class="tzrow"><label for="tz">Time zone</label><div class="tzsel">' + ICON.globe + '<select id="tz"></select></div></div>' +
      '</div><div class="times" id="times" hidden></div></section>';
    bindBack(function () { setUrl('', false); params = new URLSearchParams(''); start(); });
    document.getElementById('prev').addEventListener('click', function () { shiftMonth(-1); });
    document.getElementById('next').addEventListener('click', function () { shiftMonth(1); });
    fillTz();
    drawMonth();
  }

  // UTC offset of a zone right now, in minutes, plus a label like UTC+7 or UTC+5:30
  function utcOff(z, now) {
    var v = 'GMT';
    try { v = new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'shortOffset' }).formatToParts(now).filter(function (p) { return p.type === 'timeZoneName'; })[0].value; } catch (e) {}
    var m = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(v);
    if (!m) return { min: 0, label: 'UTC+0' };
    var min = (+m[2] * 60 + (+m[3] || 0)) * (m[1] === '-' ? -1 : 1);
    return { min: min, label: 'UTC' + m[1] + (+m[2]) + (m[3] && m[3] !== '00' ? ':' + m[3] : '') };
  }
  function sortedZones(current, now) {
    var zones = [];
    try { zones = Intl.supportedValuesOf('timeZone').slice(); } catch (e) {}
    if (zones.indexOf('UTC') < 0) zones.push('UTC');
    if (zones.indexOf(current) < 0) zones.push(current);
    return zones.map(function (z) { var o = utcOff(z, now); return { z: z, min: o.min, label: o.label }; })
      .sort(function (a, b) { return a.min - b.min || (a.z < b.z ? -1 : 1); });
  }

  function fillTz() {
    var sel = document.getElementById('tz');
    var now = new Date();
    var html = sortedZones(tz, now).map(function (o) {
      var t;
      try { t = new Intl.DateTimeFormat('en-US', { timeZone: o.z, hour: 'numeric', minute: '2-digit', hourCycle: h24 ? 'h23' : 'h12' }).format(now); } catch (e) { t = ''; }
      return '<option value="' + esc(o.z) + '"' + (o.z === tz ? ' selected' : '') + '>(' + o.label + ') ' + esc(tzLabel(o.z)) + (t ? ', ' + esc(t.toLowerCase().replace(' ', '')) : '') + '</option>';
    }).join('');
    sel.innerHTML = html;
    sel.addEventListener('change', function () {
      tz = sel.value; try { store.calTz = tz; } catch (e) {}
      fcache = {};
      drawMonth();
    });
  }

  function shiftMonth(d) {
    var m = S.view.m + d, y = S.view.y;
    if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
    S.view = { y: y, m: m };
    S.selDay = null; S.picked = null;
    document.getElementById('times').hidden = true;
    drawMonth();
  }

  function drawMonth() {
    var y = S.view.y, m = S.view.m;
    var np = nowParts();
    var label = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 15)));
    document.getElementById('mlabel').textContent = label;
    document.getElementById('prev').disabled = (y < np.y || (y === np.y && m <= np.m));
    var nextLimit = (y - np.y) * 12 + (m - np.m) >= 12;
    document.getElementById('next').disabled = nextLimit;
    var daysEl = document.getElementById('days');
    var note = document.getElementById('note');
    note.innerHTML = '';
    paintDays({}, true);
    // Neighbouring months cover days that cross midnight in far away time zones.
    Promise.all([fetchMonth(y, m)]).then(function (r) {
      if (S.view.y !== y || S.view.m !== m) return;
      var groups = byDay(r[0]);
      var prefix = y + '-' + String(m).padStart(2, '0');
      var any = Object.keys(groups).some(function (k) { return k.indexOf(prefix) === 0; });
      if (!any && S.autoAdvanced < 2 && !nextLimit) { S.autoAdvanced++; shiftMonth(1); return; }
      S.autoAdvanced = 2;
      paintDays(groups, false);
      if (!any) {
        note.innerHTML = 'No open times in ' + esc(label.split(' ')[0]) + '. <button type="button" id="jump">View next month</button>';
        var j = document.getElementById('jump');
        if (j) j.addEventListener('click', function () { shiftMonth(1); });
      }
      if (S.selDay && groups[S.selDay]) drawTimes(groups[S.selDay]);
    }).catch(function (e) {
      if (S.view.y !== y || S.view.m !== m) return;
      paintDays({}, false);
      note.innerHTML = '<span class="err" style="display:block;margin:0">' + esc(e.message) + '</span>';
    });

    function paintDays(groups, loading) {
      daysEl.classList.toggle('loading', loading);
      var first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
      var count = new Date(Date.UTC(y, m, 0)).getUTCDate();
      var html = '';
      for (var i = 0; i < first; i++) html += '<span></span>';
      for (var d = 1; d <= count; d++) {
        var key = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
        var n = (groups[key] || []).length;
        var cls = 'day' + (n ? ' on' : '') + (key === S.selDay ? ' sel' : '') + (key === np.key ? ' today' : '');
        var nice = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
        html += '<button type="button" class="' + cls + '" data-key="' + key + '"' + (n ? '' : ' disabled') +
          ' aria-label="' + nice + (n ? ', ' + n + ' times open' : ', no times') + '"' + (key === S.selDay ? ' aria-pressed="true"' : '') + '>' + d + '</button>';
      }
      daysEl.innerHTML = html;
      daysEl.querySelectorAll('.day.on').forEach(function (b) {
        b.addEventListener('click', function () {
          S.selDay = b.dataset.key; S.picked = null;
          daysEl.querySelectorAll('.day.sel').forEach(function (x) { x.classList.remove('sel'); x.removeAttribute('aria-pressed'); });
          b.classList.add('sel'); b.setAttribute('aria-pressed', 'true');
          drawTimes(groups[S.selDay]);
        });
      });
    }
  }

  function drawTimes(list) {
    var box = document.getElementById('times');
    box.hidden = false;
    box.innerHTML = '<p class="dlabel">' + esc(fmtDay(list[0])) + '</p>' +
      '<div class="fmt" role="group" aria-label="Time format"><button type="button" data-h="0" aria-pressed="' + !h24 + '">am/pm</button><button type="button" data-h="1" aria-pressed="' + h24 + '">24h</button></div>' +
      '<div class="tlist" id="tlist">' + list.map(function (ms) {
        var picked = S.picked === ms;
        return '<div class="slot' + (picked ? ' picked' : '') + '" data-ms="' + ms + '"><button type="button" class="t">' + esc(fmtTime(ms)) + '</button>' +
          '<button type="button" class="next">' + (S.reschedule ? 'Confirm' : 'Next') + '</button></div>';
      }).join('') + '</div>';
    box.querySelectorAll('.fmt button').forEach(function (b) {
      b.addEventListener('click', function () {
        h24 = b.dataset.h === '1'; try { store.calH24 = h24 ? '1' : '0'; } catch (e) {}
        drawTimes(list);
      });
    });
    box.querySelectorAll('.slot').forEach(function (row) {
      var ms = +row.dataset.ms;
      row.querySelector('.t').addEventListener('click', function () {
        S.picked = ms;
        box.querySelectorAll('.slot.picked').forEach(function (x) { x.classList.remove('picked'); });
        row.classList.add('picked');
        row.querySelector('.next').focus({ preventScroll: true });
      });
      row.querySelector('.next').addEventListener('click', function () {
        if (S.reschedule) confirmReschedule(this, ms); else renderForm(ms);
      });
    });
    if (window.matchMedia('(max-width:900px)').matches) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function whenLine(ms) {
    var end = ms + S.type.duration * 60000;
    return '<li class="hi">' + ICON.cal + '<span>' + esc(fmtTime(ms)) + ' to ' + esc(fmtTime(end)) + ', ' + esc(fmtFull(ms)) + '</span></li>' +
      '<li>' + ICON.globe + '<span>' + esc(tzLabel(tz)) + '</span></li>';
  }

  // ---------- details form ----------
  function renderForm(ms) {
    var t = S.type;
    var qs = '';
    if (t.location_kind === 'phone') {
      qs += '<div class="field"><label for="q___phone">Phone number <span class="req">(required)</span></label><input id="q___phone" name="__phone" type="tel" autocomplete="tel" required maxlength="40" placeholder="+66 81 234 5678"><p class="hint">Include your country code.</p></div>';
    }
    t.questions.forEach(function (q) {
      var id = 'q_' + esc(q.id);
      var lab = '<label for="' + id + '">' + esc(q.label) + (q.required ? ' <span class="req">(required)</span>' : '') + '</label>';
      var input = q.type === 'textarea'
        ? '<textarea id="' + id + '" name="' + esc(q.id) + '" maxlength="2000"' + (q.required ? ' required' : '') + '></textarea>'
        : '<input id="' + id + '" name="' + esc(q.id) + '" type="' + (q.type === 'phone' ? 'tel' : 'text') + '" maxlength="300"' + (q.required ? ' required' : '') + '>';
      qs += '<div class="field">' + lab + input + '</div>';
    });
    app.className = 'card' + (topBanner() ? ' with-top' : '');
    app.innerHTML = topBanner() + sideHtml(whenLine(ms)) +
      '<section class="main"><form class="form" id="f" novalidate><h2>Enter details</h2>' +
      '<div class="field"><label for="name">Name <span class="req">(required)</span></label><input id="name" name="name" autocomplete="name" required maxlength="100"></div>' +
      '<div class="field"><label for="email">Email <span class="req">(required)</span></label><input id="email" name="email" type="email" autocomplete="email" required maxlength="254" inputmode="email"></div>' +
      '<button type="button" class="addg" id="addg">Add guests</button>' +
      '<div class="field" id="gfield" hidden><label for="guests">Guest emails</label><textarea id="guests" name="guests" maxlength="2600" placeholder="One per line or separated by commas"></textarea><p class="hint">Up to 10. They get the invite too.</p></div>' +
      qs +
      '<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<p class="err" id="err" role="alert"></p>' +
      '<button class="btn" type="submit" id="go">Schedule event</button></form></section>';
    var pre = new URLSearchParams(location.search);
    if (pre.get('name')) document.getElementById('name').value = pre.get('name').slice(0, 100);
    if (pre.get('email')) document.getElementById('email').value = pre.get('email').slice(0, 254);
    bindBack(function () { renderCalendarStep(); });
    document.getElementById('addg').addEventListener('click', function () {
      this.hidden = true; var gf = document.getElementById('gfield'); gf.hidden = false; gf.querySelector('textarea').focus();
    });
    var form = document.getElementById('f');
    form.querySelector('#name').focus({ preventScroll: true });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var err = document.getElementById('err');
      err.textContent = '';
      var fd = new FormData(form);
      var name = (fd.get('name') || '').trim(), email = (fd.get('email') || '').trim();
      if (!name) { err.textContent = 'Please add your name.'; document.getElementById('name').focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'Please add a valid email.'; document.getElementById('email').focus(); return; }
      var answers = {};
      var missing = null;
      if (t.location_kind === 'phone') { answers.__phone = (fd.get('__phone') || '').trim(); if (!answers.__phone) missing = 'q___phone'; }
      t.questions.forEach(function (q) {
        var v = (fd.get(q.id) || '').trim(); answers[q.id] = v;
        if (q.required && !v && !missing) missing = 'q_' + q.id;
      });
      if (missing) { err.textContent = 'Please fill in the required fields.'; document.getElementById(missing).focus(); return; }
      var guests = (fd.get('guests') || '').split(/[\s,;]+/).map(function (x) { return x.trim(); }).filter(Boolean);
      var btn = document.getElementById('go');
      btn.disabled = true; btn.textContent = 'Scheduling...';
      api('/api/book', { method: 'POST', body: {
        type: t.slug, start: new Date(ms).toISOString(), name: name, email: email, guests: guests,
        answers: answers, tz: tz, website: fd.get('website') || ''
      } }).then(function (res) {
        renderDone(res, email);
      }).catch(function (e) {
        btn.disabled = false; btn.textContent = 'Schedule event';
        err.textContent = e.message;
        if (e.status === 409) {
          S.cache = {}; S.picked = null;
          err.innerHTML = esc(e.message) + ' <button type="button" class="addg" style="margin:10px 0 0" id="repick">Pick another time</button>';
          document.getElementById('repick').addEventListener('click', function () { renderCalendarStep(); });
        }
      });
    });
  }

  function confirmReschedule(btn, ms) {
    btn.disabled = true; btn.textContent = 'Saving...';
    api('/api/booking/' + encodeURIComponent(S.reschedule) + '/reschedule', { method: 'POST', body: { start: new Date(ms).toISOString(), tz: tz } })
      .then(function (res) { renderDone(res, null, true); })
      .catch(function (e) {
        btn.disabled = false; btn.textContent = 'Confirm';
        S.cache = {};
        var note = document.getElementById('note');
        note.innerHTML = '<span class="err" style="display:block;margin:0">' + esc(e.message) + '</span>';
        if (e.status === 409) drawMonth();
      });
  }

  // ---------- confirmation ----------
  function renderDone(res, email, moved) {
    var s = Date.parse(res.start), e = Date.parse(res.end);
    var where = res.meet_url
      ? '<li>' + ICON.video + '<span>Google Meet: <a href="' + esc(res.meet_url) + '" target="_blank" rel="noopener">' + esc(res.meet_url.replace('https://', '')) + '</a></span></li>'
      : (res.location ? '<li>' + locIcon(S.type.location_kind) + '<span>' + esc(res.location) + '</span></li>' : '');
    app.className = 'card narrow' + (topBanner() ? ' with-top' : '');
    app.innerHTML = topBanner() + '<div class="done"><div class="ck">' + ICON.check + '</div>' +
      '<h1>' + (moved ? 'Your meeting has moved' : 'You are scheduled') + '</h1>' +
      '<p class="s">' + (moved ? 'An updated calendar invite is on its way.' : 'A calendar invitation is on its way to ' + (email ? '<b>' + esc(email) + '</b>' : 'your email') + '.') + '</p>' +
      '<div class="summary"><div class="who"><div class="avatar" role="img" aria-label="' + esc(S.type.host.name) + '"></div><span class="host">' + esc(S.type.host.name) + '</span></div>' +
      '<h3>' + esc(res.title) + '</h3><ul class="meta">' +
      '<li class="hi">' + ICON.cal + '<span>' + esc(fmtTime(s)) + ' to ' + esc(fmtTime(e)) + ', ' + esc(fmtFull(s)) + '</span></li>' +
      '<li>' + ICON.globe + '<span>' + esc(tzLabel(tz)) + '</span></li>' + where + '</ul></div>' +
      '<div class="links"><a class="btn ghost" href="' + esc(res.manage_url) + '" target="_blank" rel="noopener">Reschedule or cancel</a></div></div>';
    document.title = (moved ? 'Moved: ' : 'Scheduled: ') + res.title;
  }

  start();
})();
