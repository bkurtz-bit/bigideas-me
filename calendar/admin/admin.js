(function () {
  'use strict';
  var API = window.CAL_API;
  var app = document.getElementById('app');
  var tabs = document.getElementById('tabs');
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var ORDER = [1, 2, 3, 4, 5, 6, 0];
  var SITE = location.origin + location.pathname.replace(/admin\/?.*$/, '');
  var token = '';
  try { token = localStorage.calAdmin || ''; } catch (e) {}
  var settings = null, me = null, scope = 'upcoming';

  // token or error from the Google sign in redirect
  var h = new URLSearchParams(location.hash.slice(1));
  var hashErr = h.get('error');
  var added = h.get('added'), addErr = h.get('adderror');
  if (h.get('token')) { token = h.get('token'); try { localStorage.calAdmin = token; } catch (e) {} }
  if (location.hash) history.replaceState(null, '', location.pathname);

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function api(path, opts) {
    opts = opts || {};
    var hd = { authorization: 'Bearer ' + token };
    if (opts.body) hd['content-type'] = 'application/json';
    return fetch(API + path, { method: opts.method || 'GET', headers: hd, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.status === 401) { signOut(true); throw new Error('Please sign in again'); }
          if (!r.ok) throw new Error(j.error || 'Something went wrong');
          return j;
        });
      }, function () { throw new Error('Could not reach the booking service'); });
  }

  var tt;
  function toast(text, bad) {
    var t = document.getElementById('toast');
    t.textContent = text; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
    clearTimeout(tt); tt = setTimeout(function () { t.hidden = true; }, bad ? 5000 : 2400);
  }

  function signOut(quiet) {
    token = ''; try { delete localStorage.calAdmin; } catch (e) {}
    tabs.hidden = true;
    loginView(quiet ? 'Your session ended. Please sign in again.' : '');
  }

  function loginView(note) {
    var errs = { not_allowed: 'That Google account is not allowed here.', expired: 'The sign in took too long. Please try again.', calendar_scope: 'Please allow calendar access on the Google screen.', access_denied: 'Google sign in was cancelled.', token: 'Google sign in failed. Please try again.', setup: 'The Google keys are not saved on the server yet. Save GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, then try again.' };
    app.innerHTML = '<div class="panel login"><h2>Sign in</h2><p>Use your bigideas.me Google account.</p>' +
      (note || hashErr ? '<p class="err">' + esc(note || errs[hashErr] || hashErr) + '</p>' : '') +
      '<a class="btn" href="' + esc(API) + '/auth/google/start">Sign in with Google</a></div>';
  }

  function fmt(ms, o) { return new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: settings.timezone }, o)).format(new Date(ms)); }
  function hm(ms) { return fmt(ms, { hour: 'numeric', minute: '2-digit' }).toLowerCase().replace(' ', ''); }

  // ---------- tabs ----------
  tabs.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tab]');
    if (!b) return;
    show(b.dataset.tab);
  });

  function show(tab) {
    tabs.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.tab === tab)); });
    app.innerHTML = '<div class="spin" aria-hidden="true" style="margin-top:60px"></div>';
    ({ bookings: bookingsView, types: typesView, hours: hoursView, settings: settingsView })[tab]();
  }

  // ---------- bookings ----------
  function bookingsView() {
    api('/api/admin/bookings?scope=' + scope).then(function (j) {
      var html = '<div class="seg" role="group" aria-label="Which bookings">' +
        ['upcoming', 'past', 'cancelled'].map(function (s) { return '<button type="button" data-s="' + s + '" aria-pressed="' + (s === scope) + '">' + s[0].toUpperCase() + s.slice(1) + '</button>'; }).join('') + '</div>';
      if (!me.google.connected && !me.google.fake) html += '<div class="panel"><h2>Google is not connected</h2><p class="sub">Bookings are closed until you connect. Go to Settings.</p></div>';
      html += '<div class="panel">';
      if (!j.bookings.length) html += '<p class="empty">No ' + scope + ' bookings.</p>';
      var last = '';
      j.bookings.forEach(function (b) {
        var s = Date.parse(b.start), e = Date.parse(b.end);
        var day = fmt(s, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
        if (day !== last) { html += '<p class="dayhead">' + esc(day) + '</p>'; last = day; }
        var det = b.answers.filter(function (a) { return a.value; }).map(function (a) { return '<dt>' + esc(a.label) + '</dt><dd>' + esc(a.value) + '</dd>'; }).join('');
        if (b.guests.length) det += '<dt>Guests</dt><dd>' + esc(b.guests.join(', ')) + '</dd>';
        if (b.guest_tz) det += '<dt>Their zone</dt><dd>' + esc(b.guest_tz) + '</dd>';
        det += '<dt>Booked</dt><dd>' + esc(fmt(Date.parse(b.created_at), { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</dd>';
        if (b.status === 'cancelled') det += '<dt>Cancelled by</dt><dd>' + esc(b.cancelled_by === 'host' ? 'you' : 'guest') + (b.cancel_reason ? ': ' + esc(b.cancel_reason) : '') + '</dd>';
        html += '<div class="bk"><div class="tm">' + esc(hm(s)) + ' to ' + esc(hm(e)) + '</div><div>' +
          '<div class="nm">' + esc(b.name) + (b.reschedule_count ? '<span class="tag">moved</span>' : '') + '</div>' +
          '<div class="em"><a href="mailto:' + esc(b.email) + '">' + esc(b.email) + '</a></div>' +
          '<div class="ty">' + esc(b.title) + (b.meet_url ? ', <a href="' + esc(b.meet_url) + '" target="_blank" rel="noopener">Meet link</a>' : (b.location ? ', ' + esc(b.location) : '')) + '</div>' +
          '<details><summary>Details</summary><dl>' + det + '</dl></details></div>' +
          (scope === 'upcoming' ? '<div><button type="button" class="btn ghost sm" data-cancel="' + esc(b.uid) + '" data-name="' + esc(b.name) + '">Cancel</button></div>' : '<div></div>') +
          '</div>';
      });
      html += '</div>';
      app.innerHTML = html;
      app.querySelectorAll('.seg button').forEach(function (b) { b.addEventListener('click', function () { scope = b.dataset.s; bookingsView(); }); });
      app.querySelectorAll('[data-cancel]').forEach(function (b) {
        b.addEventListener('click', function () {
          var reason = window.prompt('Cancel the meeting with ' + b.dataset.name + '? They get an email. Add a note for them (optional):', '');
          if (reason === null) return;
          b.disabled = true;
          api('/api/admin/bookings/' + b.dataset.cancel + '/cancel', { method: 'POST', body: { reason: reason } })
            .then(function () { toast('Cancelled'); bookingsView(); })
            .catch(function (e) { b.disabled = false; toast(e.message, true); });
        });
      });
    }).catch(function (e) { app.innerHTML = '<div class="panel"><p class="err">' + esc(e.message) + '</p></div>'; });
  }

  // ---------- weekly hours editor ----------
  function hoursEditor(el, hours) {
    var state = {};
    for (var d = 0; d < 7; d++) state[d] = (hours && hours[d] ? hours[d] : []).map(function (r) { return r.slice(); });
    function draw() {
      el.innerHTML = '<div class="wk">' + ORDER.map(function (d) {
        var rs = state[d];
        return '<div class="wd"><label class="chk"><input type="checkbox" data-day="' + d + '"' + (rs.length ? ' checked' : '') + '>' + DAYS[d] + '</label><div class="rs">' +
          (rs.length ? rs.map(function (r, i) {
            return '<div class="rg"><input type="time" step="900" value="' + esc(r[0]) + '" data-d="' + d + '" data-i="' + i + '" data-k="0" aria-label="' + DAYS[d] + ' start">' +
              '<span>to</span><input type="time" step="900" value="' + esc(r[1] === '24:00' ? '23:59' : r[1]) + '" data-d="' + d + '" data-i="' + i + '" data-k="1" aria-label="' + DAYS[d] + ' end">' +
              '<button type="button" class="ib" data-rm="' + d + ':' + i + '" aria-label="Remove time range">&times;</button>' +
              (i === rs.length - 1 ? '<button type="button" class="ib" data-add="' + d + '" aria-label="Add another range">+</button>' : '') + '</div>';
          }).join('') : '<span class="off">Unavailable</span>') + '</div></div>';
      }).join('') + '</div>';
    }
    el.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset.day) { var d = +t.dataset.day; state[d] = t.checked ? [['09:00', '17:00']] : []; draw(); }
      else if (t.dataset.d) state[+t.dataset.d][+t.dataset.i][+t.dataset.k] = t.value;
    });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.rm) { var p = b.dataset.rm.split(':'); state[+p[0]].splice(+p[1], 1); draw(); }
      if (b.dataset.add) { var dd = +b.dataset.add, last = state[dd][state[dd].length - 1]; state[dd].push([last ? last[1] : '13:00', '18:00']); draw(); }
    });
    draw();
    return function () { return state; };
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

  function tzOptions(sel) {
    return sortedZones(sel, new Date()).map(function (o) {
      return '<option value="' + esc(o.z) + '"' + (o.z === sel ? ' selected' : '') + '>(' + o.label + ') ' + esc(o.z.replace(/_/g, ' ')) + '</option>';
    }).join('');
  }

  // ---------- availability ----------
  function hoursView() {
    api('/api/admin/settings').then(function (r) {
      settings = r.settings;
      var ov = Object.keys(settings.overrides || {}).sort();
      app.innerHTML =
        '<div class="panel"><h2>Weekly hours</h2><p class="sub">When people can book you, in your own time zone.</p>' +
        '<div class="field" style="max-width:360px"><label for="tz">Your time zone</label><select id="tz">' + tzOptions(settings.timezone) + '</select></div>' +
        '<div id="wk"></div><div class="bar"><button type="button" class="btn" id="saveH">Save hours</button></div></div>' +
        '<div class="panel"><h2>Date overrides</h2><p class="sub">Days off, or different hours on one date. These win over the weekly hours.</p>' +
        '<div id="ovl">' + (ov.length ? '' : '<p class="empty">None yet.</p>') + ov.map(function (k) {
          var rs = settings.overrides[k];
          return '<div class="ov"><b>' + esc(new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(k + 'T12:00:00Z'))) + '</b><span>' +
            (rs.length ? rs.map(function (x) { return esc(x[0]) + ' to ' + esc(x[1]); }).join(', ') : 'Unavailable all day') + '</span><button type="button" class="ib" data-delov="' + esc(k) + '" aria-label="Remove override">&times;</button></div>';
        }).join('') + '</div>' +
        '<div class="row" style="margin-top:14px"><input type="date" id="ovd" style="border:1px solid #C9D0DD;border-radius:8px;padding:8px 10px;min-height:44px">' +
        '<label class="chk"><input type="checkbox" id="ovoff" checked>Unavailable all day</label>' +
        '<span id="ovr" hidden class="rg"><input type="time" id="ova" value="09:00" step="900" aria-label="Start"> to <input type="time" id="ovb" value="12:00" step="900" aria-label="End"></span>' +
        '<button type="button" class="btn sm" id="addov">Add</button></div></div>' +
        '<div class="panel"><h2>Calendars</h2><p class="sub">Which Google calendars block times is now under Settings, Connected calendars.</p></div>';
      var getH = hoursEditor(document.getElementById('wk'), settings.hours);
      document.getElementById('saveH').addEventListener('click', function () {
        save({ hours: getH(), timezone: document.getElementById('tz').value }, 'Hours saved');
      });
      document.getElementById('ovoff').addEventListener('change', function () { document.getElementById('ovr').hidden = this.checked; });
      document.getElementById('addov').addEventListener('click', function () {
        var d = document.getElementById('ovd').value;
        if (!d) { toast('Pick a date first', true); return; }
        var o = Object.assign({}, settings.overrides);
        o[d] = document.getElementById('ovoff').checked ? [] : [[document.getElementById('ova').value, document.getElementById('ovb').value]];
        save({ overrides: o }, 'Override added', hoursView);
      });
      app.querySelectorAll('[data-delov]').forEach(function (b) {
        b.addEventListener('click', function () {
          var o = Object.assign({}, settings.overrides); delete o[b.dataset.delov];
          save({ overrides: o }, 'Override removed', hoursView);
        });
      });
    }).catch(function (e) { app.innerHTML = '<div class="panel"><p class="err">' + esc(e.message) + '</p></div>'; });
  }

  function save(patch, okText, then) {
    return api('/api/admin/settings', { method: 'PUT', body: patch }).then(function (j) {
      settings = j.settings; toast(okText); if (then) then();
    }).catch(function (e) { toast(e.message, true); });
  }

  // ---------- meeting types ----------
  var LOC = { meet: 'Google Meet', phone: 'Phone call (you call them)', in_person: 'In person', custom: 'Custom (Zoom link or other)' };

  function typesView() {
    api('/api/admin/types').then(function (j) {
      app.innerHTML = '<div class="panel"><div class="row" style="justify-content:space-between;margin-bottom:6px"><h2>Meeting types</h2><button type="button" class="btn sm" id="new">New meeting type</button></div>' +
        '<p class="sub">Your public page: <a href="' + esc(SITE) + '" target="_blank" rel="noopener">' + esc(SITE.replace(/^https?:\/\//, '')) + '</a></p>' +
        j.types.map(function (t) {
          var link = SITE + '?t=' + t.slug;
          return '<div class="typ' + (t.active ? '' : ' off') + '"><div class="tt"><b>' + esc(t.title) + '</b>' + (t.secret ? '<span class="tag">secret</span>' : '') + (t.active ? '' : '<span class="tag">off</span>') +
            '<span>' + t.duration + ' min, ' + esc(LOC[t.location_kind]) + '</span><span class="linkbox">' + esc(link.replace(/^https?:\/\//, '')) + '</span></div>' +
            '<button type="button" class="btn ghost sm" data-copy="' + esc(link) + '">Copy link</button>' +
            '<button type="button" class="btn ghost sm" data-edit="' + t.id + '">Edit</button></div>';
        }).join('') + '</div>';
      document.getElementById('new').addEventListener('click', function () { editType(null); });
      app.querySelectorAll('[data-copy]').forEach(function (b) {
        b.addEventListener('click', function () {
          (navigator.clipboard ? navigator.clipboard.writeText(b.dataset.copy) : Promise.reject()).then(function () { toast('Link copied'); }, function () { window.prompt('Copy this link', b.dataset.copy); });
        });
      });
      app.querySelectorAll('[data-edit]').forEach(function (b) {
        b.addEventListener('click', function () { editType(j.types.filter(function (t) { return t.id === +b.dataset.edit; })[0]); });
      });
    }).catch(function (e) { app.innerHTML = '<div class="panel"><p class="err">' + esc(e.message) + '</p></div>'; });
  }

  function num(id, v, min, max, label, hint) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="number" inputmode="numeric" min="' + min + '" max="' + max + '" value="' + v + '">' + (hint ? '<p class="hint">' + hint + '</p>' : '') + '</div>';
  }

  function editType(t) {
    var isNew = !t;
    t = t || { title: '', slug: '', description: '', duration: 30, interval_min: 30, buffer_before: 0, buffer_after: 0, min_notice: 240, max_per_day: 0, horizon_days: 60, location_kind: 'meet', location_detail: '', questions: [{ id: 'notes', label: 'Please share anything that will help prepare for our meeting.', type: 'textarea', required: false }], hours: null, secret: false, active: true, sort: 10 };
    var qs = t.questions.map(function (q) { return Object.assign({}, q); });
    app.innerHTML = '<div class="panel"><h2>' + (isNew ? 'New meeting type' : 'Edit meeting type') + '</h2><p class="sub">Changes apply to new bookings only.</p>' +
      '<div class="grid2"><div class="field"><label for="title">Name</label><input id="title" maxlength="100" value="' + esc(t.title) + '"></div>' +
      '<div class="field"><label for="slug">Link name</label><input id="slug" maxlength="40" value="' + esc(t.slug) + '"><p class="hint">' + esc(SITE.replace(/^https?:\/\//, '')) + '?t=<b id="slugv">' + esc(t.slug) + '</b></p></div></div>' +
      '<div class="field"><label for="desc">Description</label><textarea id="desc" maxlength="2000">' + esc(t.description) + '</textarea></div>' +
      '<div class="grid2"><div class="field"><label for="loc">Where</label><select id="loc">' + Object.keys(LOC).map(function (k) { return '<option value="' + k + '"' + (k === t.location_kind ? ' selected' : '') + '>' + LOC[k] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field" id="ldw"><label for="ld">Address or link</label><input id="ld" maxlength="300" value="' + esc(t.location_detail) + '"></div></div>' +
      '<div class="grid2">' + num('dur', t.duration, 5, 480, 'Length (minutes)') + num('int', t.interval_min, 5, 480, 'Start times every (minutes)', 'Use 15 or 30 for more options') + '</div>' +
      '<div class="grid2">' + num('bb', t.buffer_before, 0, 240, 'Buffer before (minutes)') + num('ba', t.buffer_after, 0, 240, 'Buffer after (minutes)') + '</div>' +
      '<div class="grid2">' + num('mn', Math.round(t.min_notice / 60 * 10) / 10, 0, 720, 'Minimum notice (hours)', 'No bookings closer to now than this') + num('hz', t.horizon_days, 1, 365, 'Book up to (days ahead)') + '</div>' +
      '<div class="grid2">' + num('mpd', t.max_per_day, 0, 50, 'Max of this type per day', '0 means no limit') + num('srt', t.sort, 0, 999, 'Order on your page', 'Lower shows first') + '</div>' +
      '<h2 style="margin-top:10px">Questions for the guest</h2><p class="sub">Name and email are always asked.</p><div id="qs"></div>' +
      '<button type="button" class="btn ghost sm" id="addq">Add question</button>' +
      '<h2 style="margin-top:26px">Hours</h2><label class="chk"><input type="checkbox" id="own"' + (t.hours ? ' checked' : '') + '>Use different hours for this type</label><div id="ownh"' + (t.hours ? '' : ' hidden') + '></div>' +
      '<h2 style="margin-top:26px">Visibility</h2><label class="chk"><input type="checkbox" id="act"' + (t.active ? ' checked' : '') + '>Open for booking</label>' +
      '<label class="chk"><input type="checkbox" id="sec"' + (t.secret ? ' checked' : '') + '>Secret: only people with the link can book, not listed on your page</label>' +
      '<p class="err" id="err" role="alert" style="margin-top:16px"></p>' +
      '<div class="bar"><button type="button" class="btn" id="save">Save</button><button type="button" class="btn ghost" id="cancel">Back</button>' +
      (isNew ? '' : '<button type="button" class="btn ghost" id="del" style="margin-left:auto;color:var(--bad)">Delete</button>') + '</div></div>';

    var $ = function (id) { return document.getElementById(id); };
    function ldShow() { $('ldw').hidden = !($('loc').value === 'in_person' || $('loc').value === 'custom'); }
    $('loc').addEventListener('change', ldShow); ldShow();
    var slugTouched = !isNew;
    $('title').addEventListener('input', function () {
      if (slugTouched) return;
      $('slug').value = this.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
      $('slugv').textContent = $('slug').value;
    });
    $('slug').addEventListener('input', function () { slugTouched = true; $('slugv').textContent = this.value; });

    function drawQ() {
      $('qs').innerHTML = qs.map(function (q, i) {
        return '<div class="q"><input type="text" value="' + esc(q.label) + '" data-qi="' + i + '" placeholder="Question" aria-label="Question ' + (i + 1) + '" maxlength="200">' +
          '<select data-qt="' + i + '" aria-label="Answer type"><option value="text"' + (q.type === 'text' ? ' selected' : '') + '>One line</option><option value="textarea"' + (q.type === 'textarea' ? ' selected' : '') + '>Paragraph</option><option value="phone"' + (q.type === 'phone' ? ' selected' : '') + '>Phone</option></select>' +
          '<label class="chk"><input type="checkbox" data-qr="' + i + '"' + (q.required ? ' checked' : '') + '>Required</label>' +
          '<button type="button" class="ib" data-qd="' + i + '" aria-label="Remove question">&times;</button></div>';
      }).join('');
    }
    $('qs').addEventListener('input', function (e) { if (e.target.dataset.qi) qs[+e.target.dataset.qi].label = e.target.value; });
    $('qs').addEventListener('change', function (e) {
      if (e.target.dataset.qt) qs[+e.target.dataset.qt].type = e.target.value;
      if (e.target.dataset.qr) qs[+e.target.dataset.qr].required = e.target.checked;
    });
    $('qs').addEventListener('click', function (e) { var b = e.target.closest('[data-qd]'); if (b) { qs.splice(+b.dataset.qd, 1); drawQ(); } });
    $('addq').addEventListener('click', function () {
      if (qs.length >= 10) { toast('Up to 10 questions', true); return; }
      var n = 1; while (qs.some(function (q) { return q.id === 'q' + n; })) n++;
      qs.push({ id: 'q' + n, label: '', type: 'text', required: false }); drawQ();
      var inputs = $('qs').querySelectorAll('input[type=text]'); inputs[inputs.length - 1].focus();
    });
    drawQ();

    var getH = null;
    function ensureH() { if (!getH) getH = hoursEditor($('ownh'), t.hours || (settings && settings.hours) || null); }
    if (t.hours) ensureH();
    $('own').addEventListener('change', function () {
      $('ownh').hidden = !this.checked;
      if (this.checked && !getH) {
        if (settings) ensureH();
        else api('/api/admin/settings').then(function (j) { settings = j.settings; ensureH(); });
      }
    });

    $('cancel').addEventListener('click', typesView);
    if ($('del')) $('del').addEventListener('click', function () {
      if (!window.confirm('Delete "' + t.title + '"? If it has bookings it is switched off instead, so past bookings keep their history.')) return;
      api('/api/admin/types/' + t.id, { method: 'DELETE' }).then(function () { toast('Deleted'); typesView(); }).catch(function (e) { toast(e.message, true); });
    });
    $('save').addEventListener('click', function () {
      var body = {
        title: $('title').value, slug: $('slug').value, description: $('desc').value,
        location_kind: $('loc').value, location_detail: $('ld').value,
        duration: +$('dur').value, interval_min: +$('int').value, buffer_before: +$('bb').value, buffer_after: +$('ba').value,
        min_notice: Math.round(+$('mn').value * 60), horizon_days: +$('hz').value, max_per_day: +$('mpd').value, sort: +$('srt').value,
        questions: qs.filter(function (q) { return q.label.trim(); }),
        hours: $('own').checked && getH ? getH() : null,
        active: $('act').checked, secret: $('sec').checked
      };
      var btn = this; btn.disabled = true; $('err').textContent = '';
      api('/api/admin/types' + (isNew ? '' : '/' + t.id), { method: isNew ? 'POST' : 'PUT', body: body })
        .then(function () { toast('Saved'); typesView(); })
        .catch(function (e) { btn.disabled = false; $('err').textContent = e.message; });
    });
  }

  // ---------- branding ----------
  var SLOTS = [
    { k: 'banner', label: 'Header banner', hint: 'Wide image across the top of your page, shown in full. A LinkedIn banner shape (about 2000 x 500) works best.', max: 2000 },
    { k: 'photo', label: 'Headshot', hint: 'Square photo of your face. Shown in a circle.', max: 600 },
    { k: 'logo', label: 'Logo', hint: 'Optional. PNG with a clear background looks best.', max: 800 }
  ];

  var REM = [[10080, '1 week before'], [2880, '2 days before'], [1440, '24 hours before'], [720, '12 hours before'], [240, '4 hours before'], [120, '2 hours before'], [60, '1 hour before'], [30, '30 minutes before'], [15, '15 minutes before']];
  function remindersPanel() {
    var on = settings.reminders || [];
    return '<div class="panel"><h2>Reminder emails</h2><p class="sub">Sent to the guest from your Gmail, with the Meet link and a reschedule or cancel link. Pick up to 3, or none to turn them off.</p>' +
      '<div class="grid2">' + REM.map(function (r) {
        return '<label class="chk"><input type="checkbox" data-rem="' + r[0] + '"' + (on.indexOf(r[0]) >= 0 ? ' checked' : '') + '>' + r[1] + '</label>';
      }).join('') + '</div><div class="bar"><button type="button" class="btn" id="saveR">Save reminders</button></div></div>';
  }

  function brandingPanel(b) {
    return '<div class="panel"><h2>Branding</h2><p class="sub">How your booking page looks to guests.</p>' +
      SLOTS.map(function (x) {
        var url = b[x.k];
        return '<div class="slot-img"><div class="pv pv-' + x.k + '"' + (url ? ' style="background-image:url(&quot;' + esc(url) + '&quot;)"' : '') + '>' + (url ? '' : '<span>None yet</span>') + '</div>' +
          '<div class="si"><b>' + x.label + '</b><p class="hint">' + x.hint + '</p><div class="bar">' +
          '<label class="btn ghost sm upl">Upload<input type="file" accept="image/jpeg,image/png,image/webp" data-up="' + x.k + '" hidden></label>' +
          (url ? '<button type="button" class="btn ghost sm" data-rmimg="' + x.k + '">Remove</button>' : '') + '</div></div></div>';
      }).join('') +
      '<div class="grid2" style="margin-top:18px"><div class="field"><label for="lin">LinkedIn profile</label><input id="lin" maxlength="300" placeholder="linkedin.com/in/yourname" value="' + esc(settings.linkedin_url || '') + '"></div>' +
      '<div class="field"><label for="web">Website <span class="req">(optional)</span></label><input id="web" maxlength="300" placeholder="yoursite.com" value="' + esc(settings.website_url || '') + '"></div></div>' +
      '<div class="grid2"><div class="field"><label for="vid">Welcome video link</label><input id="vid" maxlength="300" placeholder="YouTube, Vimeo, Loom or LinkedIn post link" value="' + esc(settings.video_url || '') + '">' +
      '<p class="hint">Shows under your welcome message. Leave empty for no video.</p></div>' +
      '<div class="field"><label for="bc">Brand colour</label><div class="row"><input type="color" id="bcp" value="' + esc(settings.brand_color || '#2A66E0') + '" aria-label="Pick colour" style="width:52px;height:48px;border:1px solid #C9D0DD;border-radius:8px;padding:2px;background:#fff">' +
      '<input id="bc" maxlength="7" value="' + esc(settings.brand_color || '#2A66E0') + '" style="max-width:140px"></div><p class="hint">Buttons and highlighted days. Pick a darker colour so white text stays readable.</p></div></div>' +
      '<div class="bar"><button type="button" class="btn" id="saveB">Save branding</button></div></div>';
  }

  function resizeImage(file, max, keepPng) {
    return new Promise(function (resolve, reject) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { reject(new Error('Please choose a JPG, PNG or WebP image')); return; }
      var img = new Image();
      var u = URL.createObjectURL(file);
      img.onload = function () {
        var sc = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        var ctx = c.getContext('2d');
        var png = keepPng && file.type === 'image/png';
        if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        var out = png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
        if (out.length > 1950000) out = c.toDataURL('image/jpeg', 0.7);
        if (out.length > 1950000) { reject(new Error('Image is too large, please try a smaller one')); return; }
        resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(u); reject(new Error('Could not read that image')); };
      img.src = u;
    });
  }

  function bindBranding() {
    app.querySelectorAll('[data-up]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        var slot = SLOTS.filter(function (x) { return x.k === inp.dataset.up; })[0];
        toast('Uploading...');
        resizeImage(f, slot.max, slot.k === 'logo')
          .then(function (dataUrl) { return api('/api/admin/image/' + slot.k, { method: 'PUT', body: { dataUrl: dataUrl } }); })
          .then(function () { toast(slot.label + ' saved'); settingsView(); })
          .catch(function (e) { toast(e.message, true); inp.value = ''; });
      });
    });
    app.querySelectorAll('[data-rmimg]').forEach(function (b) {
      b.addEventListener('click', function () {
        api('/api/admin/image/' + b.dataset.rmimg, { method: 'DELETE' }).then(function () { toast('Removed'); settingsView(); }).catch(function (e) { toast(e.message, true); });
      });
    });
    var bcp = document.getElementById('bcp'), bc = document.getElementById('bc');
    bcp.addEventListener('input', function () { bc.value = bcp.value.toUpperCase(); });
    bc.addEventListener('input', function () { if (/^#[0-9a-fA-F]{6}$/.test(bc.value)) bcp.value = bc.value; });
    document.getElementById('saveB').addEventListener('click', function () {
      save({ video_url: document.getElementById('vid').value, brand_color: bc.value, linkedin_url: document.getElementById('lin').value, website_url: document.getElementById('web').value }, 'Branding saved').then(function () { settingsView(); });
    });
  }

  // ---------- connected calendars ----------
  function connectAccount() {
    api('/api/admin/accounts/connect', { method: 'POST' }).then(function (j) { location.href = j.url; }).catch(function (e) { toast(e.message, true); });
  }

  function loadAccounts() {
    var box = document.getElementById('accts');
    api('/api/admin/accounts').then(function (j) {
      box.innerHTML = j.accounts.map(function (a, i) {
        return '<div class="acct" data-i="' + i + '"><div class="acct-h"><b>' + esc(a.email) + '</b>' + (a.main ? '<span class="tag">main, new bookings go here</span>' : '') +
          (a.main ? '' : '<span class="acct-b">' + (a.status === 'expired' ? '<button type="button" class="btn sm" data-recon>Reconnect</button>' : '') +
            '<button type="button" class="btn ghost sm" data-drop>Disconnect</button></span>') + '</div>' +
          (a.status === 'expired' ? '<p class="err">Google access has ended, so this account is not blocking any times.</p>' : a.status === 'error' ? '<p class="err">Could not load these calendars. Refresh to try again.</p>' : '') +
          a.calendars.map(function (c) {
            return '<label class="chk"><input type="checkbox" value="' + esc(c.id) + '"' + (c.on ? ' checked' : '') + '><span>' + esc(c.name) + '</span></label>';
          }).join('') + '</div>';
      }).join('');
      box.querySelectorAll('.acct').forEach(function (el) {
        var a = j.accounts[+el.dataset.i];
        el.addEventListener('change', function (ev) {
          var list = [].map.call(el.querySelectorAll('input:checked'), function (x) { return x.value; });
          if (a.main && !list.length) { ev.target.checked = true; toast('Keep at least one calendar ticked on your main account', true); return; }
          if (a.main) { save({ busy_calendars: list }, 'Calendars saved'); return; }
          api('/api/admin/accounts', { method: 'PUT', body: { email: a.email, calendars: list } }).then(function () { toast('Calendars saved'); })
            .catch(function (e) { ev.target.checked = !ev.target.checked; toast(e.message, true); });
        });
        var rc = el.querySelector('[data-recon]'), dr = el.querySelector('[data-drop]');
        if (rc) rc.addEventListener('click', connectAccount);
        if (dr) dr.addEventListener('click', function () {
          if (!window.confirm('Disconnect ' + a.email + '? Its events will stop blocking times.')) return;
          api('/api/admin/accounts', { method: 'DELETE', body: { email: a.email } }).then(function () { toast('Disconnected'); loadAccounts(); }).catch(function (e) { toast(e.message, true); });
        });
      });
    }).catch(function (e) { box.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
  }

  // ---------- settings ----------
  function settingsView() {
    Promise.all([api('/api/admin/settings'), api('/api/admin/me')]).then(function (r) {
      settings = r[0].settings; me = r[1];
      var brand = r[0].brand || {};
      var g = me.google;
      var ok = g.connected && g.status !== 'expired';
      app.innerHTML = '<div class="panel"><h2>Google Calendar</h2><p class="sub">Reads your busy times, adds bookings with a Meet link, and sends alerts from your Gmail.</p>' +
        '<p class="status' + (ok || g.fake ? '' : ' bad') + '"><i></i>' + (g.fake ? 'Test mode (fake Google)' : ok ? 'Connected as ' + esc(me.email) : g.status === 'expired' ? 'Connection expired, please reconnect' : 'Not connected') + '</p>' +
        '<div class="bar"><a class="btn sm" href="' + esc(API) + '/auth/google/start?connect=1">' + (ok ? 'Reconnect' : 'Connect Google') + '</a>' +
        (g.connected ? '<button type="button" class="btn ghost sm" id="disc">Disconnect</button>' : '') + '</div></div>' +
        '<div class="panel"><h2>Connected calendars</h2><p class="sub">If any ticked calendar is busy, that time is closed to guests. Guests never see these accounts or events.</p><div id="accts"><p class="empty">Loading...</p></div>' +
        '<div class="bar"><button type="button" class="btn" id="addAcct">Connect another Google account</button></div></div>' +
        brandingPanel(brand) + remindersPanel() +
        '<div class="panel"><h2>Your booking page</h2><p class="sub">Shown at the top of <a href="' + esc(SITE) + '" target="_blank" rel="noopener">' + esc(SITE.replace(/^https?:\/\//, '')) + '</a></p>' +
        '<div class="grid2"><div class="field"><label for="nm">Name</label><input id="nm" maxlength="100" value="' + esc(settings.name) + '"></div>' +
        '<div class="field"><label for="hl">Headline</label><input id="hl" maxlength="160" value="' + esc(settings.headline) + '"></div></div>' +
        '<div class="field"><label for="wl">Welcome message</label><textarea id="wl" maxlength="600">' + esc(settings.welcome) + '</textarea></div>' +
        '<div class="field" style="max-width:420px"><label for="ae">Send booking alerts to</label><input id="ae" type="email" maxlength="254" value="' + esc(settings.alert_email) + '"></div>' +
        '<div class="bar"><button type="button" class="btn" id="saveS">Save</button></div></div>' +
        '<div class="panel"><h2>Session</h2><p class="sub">Signed in as ' + esc(me.email) + ' on this browser.</p><button type="button" class="btn ghost sm" id="out">Sign out</button></div>';
      document.getElementById('saveS').addEventListener('click', function () {
        save({ name: document.getElementById('nm').value, headline: document.getElementById('hl').value, welcome: document.getElementById('wl').value, alert_email: document.getElementById('ae').value }, 'Saved');
      });
      document.getElementById('out').addEventListener('click', function () { signOut(false); });
      bindBranding();
      loadAccounts();
      document.getElementById('addAcct').addEventListener('click', connectAccount);
      document.getElementById('saveR').addEventListener('click', function () {
        var v = [].map.call(app.querySelectorAll('[data-rem]:checked'), function (c) { return +c.dataset.rem; });
        if (v.length > 3) { toast('Pick up to 3 reminders', true); return; }
        save({ reminders: v }, v.length ? 'Reminders saved' : 'Reminders turned off');
      });
      var dc = document.getElementById('disc');
      if (dc) dc.addEventListener('click', function () {
        if (!window.confirm('Disconnect Google? Booking stops until you connect again.')) return;
        api('/api/admin/disconnect', { method: 'POST' }).then(function () { toast('Disconnected'); boot(); }).catch(function (e) { toast(e.message, true); });
      });
    }).catch(function (e) { app.innerHTML = '<div class="panel"><p class="err">' + esc(e.message) + '</p></div>'; });
  }

  function boot() {
    if (!token) { loginView(''); return; }
    Promise.all([api('/api/admin/me'), api('/api/admin/settings')]).then(function (r) {
      me = r[0]; settings = r[1].settings;
      tabs.hidden = false;
      show((me.google.connected || me.google.fake) && !added && !addErr ? 'bookings' : 'settings');
      if (added) toast('Google account connected');
      else if (addErr) toast({ main: 'That is already your main account. Pick a different one.', calendar_scope: 'Please tick both calendar boxes on the Google screen.', access_denied: 'Google sign in was cancelled.' }[addErr] || 'Could not connect that account. Please try again.', true);
      added = addErr = null;
    }).catch(function (e) { if (token) app.innerHTML = '<div class="panel"><p class="err">' + esc(e.message) + '</p></div>'; });
  }
  boot();
})();
