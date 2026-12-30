(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var key = '', jobs = [], apps = [];
  try { key = sessionStorage.getItem('dl_admin') || ''; } catch (e) {}

  function call(name, query, opts) {
    opts = opts || {}; opts.headers = Object.assign({ 'x-admin-key': key, 'Content-Type': 'application/json' }, opts.headers || {});
    return fetch('/api/' + name + '/' + (query || ''), opts).then(function (r) {
      return r.status === 404 ? fetch('/api/' + name + (query || ''), opts) : r;
    });
  }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function show(id, kind, text) { var m = $(id); m.hidden = false; m.className = 'cr-msg ' + kind; m.textContent = text; }

  function login(k, silent) {
    key = k;
    return call('jobs', '?all=1').then(function (r) {
      if (r.status === 401) throw new Error('Wrong password.');
      if (r.status === 503) return r.json().then(function (d) { throw new Error(d.error || 'Server is not set up yet (ADMIN_PASSWORD / storage).'); });
      if (!r.ok) throw new Error('Could not reach the server.');
      return r.json();
    }).then(function (d) {
      try { sessionStorage.setItem('dl_admin', key); } catch (e) {}
      $('login').hidden = true; $('panel').hidden = false; $('logout').hidden = false;
      jobs = d.jobs || []; renderJobs(); loadApps();
    }).catch(function (e) { key = ''; if (!silent) show('login-err', 'err', e.message); });
  }

  function reload() { return call('jobs', '?all=1').then(function (r) { return r.json(); }).then(function (d) { jobs = d.jobs || []; renderJobs(); renderFilter(); }); }

  function renderJobs() {
    var box = $('jobs'); box.textContent = '';
    if (!jobs.length) { box.appendChild(el('p', 'No jobs yet. Post your first one above.')); return; }
    jobs.forEach(function (j) {
      var row = el('div', null, 'ad-row');
      var left = el('div');
      var b = el('b', j.title); left.appendChild(b); left.appendChild(document.createTextNode(' '));
      left.appendChild(el('span', j.status === 'open' ? 'Open' : 'Closed', 'ad-tag' + (j.status === 'open' ? '' : ' closed')));
      left.appendChild(el('small', [j.type, j.location, j.deadline && ('deadline ' + j.deadline)].filter(Boolean).join(' · ')));
      var btns = el('div', null, 'ad-btns');
      function btn(t, cls, fn) { var x = el('button', t, 'cr-btn sm ' + cls); x.type = 'button'; x.onclick = fn; btns.appendChild(x); }
      btn('Edit', 'ghost', function () { edit(j); });
      btn(j.status === 'open' ? 'Close' : 'Reopen', 'ghost', function () { save(Object.assign({}, j, { status: j.status === 'open' ? 'closed' : 'open' })); });
      btn('Delete', 'danger', function () {
        if (!confirm('Delete "' + j.title + '"? This cannot be undone.')) return;
        call('jobs', '?id=' + encodeURIComponent(j.id), { method: 'DELETE' }).then(reload);
      });
      row.appendChild(left); row.appendChild(btns); box.appendChild(row);
    });
  }

  function edit(j) {
    var f = $('job-form');
    ['id', 'title', 'type', 'status', 'location', 'compensation', 'eventDate', 'deadline', 'spots', 'summary', 'description', 'requirements'].forEach(function (k) { f.elements[k].value = j[k] == null ? '' : j[k]; });
    $('form-title').textContent = 'Edit job'; $('save').textContent = 'Save changes';
    f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function clearForm() { var f = $('job-form'); f.reset(); f.elements.id.value = ''; $('form-title').textContent = 'Post a job or event'; $('save').textContent = 'Publish'; $('job-msg').hidden = true; }

  function save(job) {
    return call('jobs', '', { method: 'POST', body: JSON.stringify(job) }).then(function (r) {
      return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || 'Save failed.'); return d; });
    }).then(function () { return reload(); });
  }

  $('login-form').addEventListener('submit', function (e) { e.preventDefault(); login($('pw').value); });
  $('logout').addEventListener('click', function () { try { sessionStorage.removeItem('dl_admin'); } catch (e) {} location.reload(); });
  $('reset').addEventListener('click', clearForm);
  $('job-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target, job = {};
    Array.prototype.forEach.call(f.elements, function (x) { if (x.name) job[x.name] = x.value; });
    if (!job.id) delete job.id;
    $('save').disabled = true;
    save(job).then(function () { show('job-msg', 'ok', 'Saved. It is live on your website.'); setTimeout(clearForm, 1200); })
      .catch(function (err) { show('job-msg', 'err', err.message); })
      .then(function () { $('save').disabled = false; });
  });

  function renderFilter() {
    var s = $('filter'), cur = s.value; s.textContent = '';
    var all = el('option', 'All sign-ups'); all.value = ''; s.appendChild(all);
    var g = el('option', 'Talent list (general)'); g.value = 'general'; s.appendChild(g);
    jobs.forEach(function (j) { var o = el('option', j.title); o.value = j.id; s.appendChild(o); });
    s.value = cur;
  }
  function loadApps() {
    renderFilter();
    call('applications').then(function (r) { return r.json(); }).then(function (d) { apps = d.applications || []; renderApps(); });
  }
  function renderApps() {
    var f = $('filter').value, body = $('apps'); body.textContent = '';
    var list = apps.filter(function (a) { return !f || a.jobId === f; });
    if (!list.length) { var tr = el('tr'), td = el('td', 'No sign-ups yet.'); td.colSpan = 8; tr.appendChild(td); body.appendChild(tr); return; }
    list.forEach(function (a) {
      var tr = el('tr');
      [(a.createdAt || '').slice(0, 10), a.jobTitle, a.name, a.email, a.phone, a.country, a.languages, a.message].forEach(function (v) { tr.appendChild(el('td', v || '')); });
      body.appendChild(tr);
    });
  }
  $('filter').addEventListener('change', renderApps);
  $('csv').addEventListener('click', function () {
    var f = $('filter').value;
    var rows = [['Date', 'Job', 'Name', 'Email', 'Phone', 'Country', 'Languages', 'Message']].concat(apps.filter(function (a) { return !f || a.jobId === f; }).map(function (a) { return [a.createdAt, a.jobTitle, a.name, a.email, a.phone, a.country, a.languages, a.message]; }));
    var csv = rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'signups.csv'; a.click();
  });

  if (key) login(key, true);
})();
