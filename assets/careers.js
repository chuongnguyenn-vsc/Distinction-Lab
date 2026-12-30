/* Careers widget: lists open roles and handles the sign-up form. Used on the home page and /careers/. */
(function () {
  'use strict';
  var CONTACT = 'contact@distinctionlab.info';

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'class') el.className = attrs[k];
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  // POST/GET helper: works whether or not the host adds a trailing slash to /api paths
  function api(name, query, opts) {
    return fetch('/api/' + name + '/' + (query || ''), opts).then(function (r) {
      if (r.status === 404) return fetch('/api/' + name + (query || ''), opts);
      return r;
    });
  }

  function loadJobs() {
    return api('jobs').then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.configured !== false) return d.jobs || [];
      throw new Error('not configured');
    }).catch(function () {
      return fetch('/jobs.json').then(function (r) { return r.json(); }).then(function (d) { return Array.isArray(d) ? d : (d.jobs || []); }).catch(function () { return []; });
    });
  }

  // Plain text -> safe DOM. Lines starting with "- " become bullets.
  function rich(text) {
    var box = h('div', { class: 'cr-body' }), ul = null;
    String(text || '').split(/\n/).forEach(function (line) {
      var t = line.trim();
      if (/^[-•*]\s+/.test(t)) {
        if (!ul) { ul = h('ul'); box.appendChild(ul); }
        ul.appendChild(h('li', { text: t.replace(/^[-•*]\s+/, '') }));
      } else { ul = null; if (t) box.appendChild(h('p', { text: t })); }
    });
    return box;
  }

  function fmtDate(d) {
    if (!d) return '';
    var x = new Date(d + 'T00:00:00');
    return isNaN(x) ? d : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  var dlg, form, titleEl, forEl, msgEl, jobIdEl, submitBtn;
  function buildModal() {
    if (dlg) return;
    msgEl = h('div', { class: 'cr-msg', hidden: 'hidden', role: 'status' });
    titleEl = h('h3', { text: 'Sign up' });
    forEl = h('p', { class: 'cr-for' });
    jobIdEl = h('input', { type: 'hidden', name: 'jobId' });
    submitBtn = h('button', { type: 'submit', class: 'cr-btn', text: 'Submit sign-up' });
    function f(label, name, type, extra) {
      var el = type === 'textarea' ? h('textarea', Object.assign({ name: name }, extra || {})) : h('input', Object.assign({ name: name, type: type || 'text' }, extra || {}));
      return h('label', null, [label, el]);
    }
    form = h('form', { class: 'cr-form', method: 'dialog', novalidate: 'novalidate', onsubmit: onSubmit }, [
      titleEl, forEl, jobIdEl,
      f('Full name *', 'name', 'text', { required: 'required', autocomplete: 'name', maxlength: '120' }),
      h('div', { class: 'cr-row' }, [
        f('Email *', 'email', 'email', { required: 'required', autocomplete: 'email', maxlength: '160' }),
        f('Phone / WhatsApp', 'phone', 'tel', { autocomplete: 'tel', maxlength: '40' })
      ]),
      h('div', { class: 'cr-row' }, [
        f('Country / city', 'country', 'text', { maxlength: '80' }),
        f('Languages & skills', 'languages', 'text', { maxlength: '200', placeholder: 'e.g. Vietnamese (native), English' })
      ]),
      f('Anything we should know?', 'message', 'textarea', { maxlength: '2000', placeholder: 'Availability, experience, questions' }),
      h('div', { class: 'cr-hp', 'aria-hidden': 'true' }, [h('label', null, ['Website', h('input', { name: 'website', tabindex: '-1', autocomplete: 'off' })])]),
      h('label', { class: 'cr-check' }, [h('input', { type: 'checkbox', name: 'consent' }), 'I agree that Distinction Lab may store my details and contact me about this role or event.']),
      msgEl,
      h('div', { class: 'cr-actions' }, [h('button', { type: 'button', class: 'cr-btn ghost', text: 'Cancel', onclick: function () { dlg.close(); } }), submitBtn])
    ]);
    dlg = h('dialog', { class: 'cr-modal', 'aria-label': 'Sign up' }, [form]);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    document.body.appendChild(dlg);
  }

  function say(kind, nodeOrText) {
    msgEl.className = 'cr-msg ' + kind; msgEl.hidden = false; msgEl.textContent = '';
    msgEl.appendChild(typeof nodeOrText === 'string' ? document.createTextNode(nodeOrText) : nodeOrText);
  }

  function openApply(job) {
    buildModal();
    form.reset(); msgEl.hidden = true; submitBtn.disabled = false; submitBtn.textContent = 'Submit sign-up';
    jobIdEl.value = job ? job.id : 'general';
    titleEl.textContent = job ? 'Sign up' : 'Join our talent list';
    forEl.textContent = job ? job.title : "We'll contact you when a new event or role opens.";
    form.dataset.title = job ? job.title : 'General sign-up';
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }

  function mailFallback() {
    var title = form.dataset.title || 'Sign-up';
    return h('span', null, ['We could not send this automatically. ', h('a', { href: 'mailto:' + CONTACT + '?subject=' + encodeURIComponent('Sign-up: ' + title) }, ['Email us instead']), '.']);
  }

  function onSubmit(e) {
    e.preventDefault();
    var fd = new FormData(form);
    var body = {};
    fd.forEach(function (v, k) { body[k] = v; });
    body.consent = form.elements.consent.checked;
    if (!body.name || !body.name.trim()) return say('err', 'Please enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email || '')) return say('err', 'Please enter a valid email address.');
    if (!body.consent) return say('err', 'Please tick the consent box so we can contact you.');
    submitBtn.disabled = true; submitBtn.textContent = 'Sending...';
    api('apply', '', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (x) {
        if (x.ok) { say('ok', 'Thank you. You are signed up, and we will email you with the next steps.'); submitBtn.textContent = 'Sent'; setTimeout(function () { if (dlg.open) dlg.close(); }, 2600); return; }
        submitBtn.disabled = false; submitBtn.textContent = 'Submit sign-up';
        if (x.status === 503 || x.status >= 500) say('err', mailFallback()); else say('err', (x.d && x.d.error) || 'Something went wrong.');
      })
      .catch(function () { submitBtn.disabled = false; submitBtn.textContent = 'Submit sign-up'; say('err', mailFallback()); });
  }

  function card(job) {
    var meta = [job.location, job.compensation, job.eventDate && ('Event: ' + job.eventDate), job.spots && (job.spots + ' spots'), job.deadline && ('Apply by ' + fmtDate(job.deadline))].filter(Boolean);
    var more = null;
    if (job.description || job.requirements) {
      var inner = h('div');
      if (job.description) inner.appendChild(rich(job.description));
      if (job.requirements) { var r = rich(job.requirements); r.insertBefore(h('h4', { text: 'Requirements' }), r.firstChild); inner.appendChild(r); }
      more = h('details', { class: 'cr-more' }, [h('summary', { text: 'Details' }), inner]);
    }
    return h('article', { class: 'cr-job' }, [
      h('div', { class: 'cr-top' }, [
        h('div', null, [h('span', { class: 'cr-pill', text: job.type || 'Project' }), h('h3', { text: job.title }), h('p', { class: 'cr-meta' }, meta.map(function (m) { return h('span', { text: m }); }))]),
        h('button', { type: 'button', class: 'cr-btn', text: 'Sign up', onclick: function () { openApply(job); } })
      ]),
      job.summary ? h('p', { class: 'cr-sum', text: job.summary }) : null,
      more
    ]);
  }

  function render(host, jobs) {
    var limit = parseInt(host.getAttribute('data-limit') || '0', 10);
    host.textContent = '';
    if (!jobs.length) {
      host.appendChild(h('div', { class: 'cr-empty' }, [
        h('h3', { text: 'No open roles right now' }),
        h('p', { text: "Join our talent list and we'll contact you when the next data collection event or project opens." }),
        h('button', { type: 'button', class: 'cr-btn', text: 'Join the talent list', onclick: function () { openApply(null); } })
      ]));
      return;
    }
    var list = h('div', { class: 'cr-list' }, (limit ? jobs.slice(0, limit) : jobs).map(card));
    host.appendChild(list);
    var foot = h('div', { class: 'cr-foot' });
    if (limit && jobs.length > limit) foot.appendChild(h('a', { class: 'cr-btn ghost', href: '/careers/', text: 'See all ' + jobs.length + ' roles' }));
    foot.appendChild(h('button', { type: 'button', class: 'cr-btn ghost', text: 'Join the talent list', onclick: function () { openApply(null); } }));
    host.appendChild(foot);
  }

  function init() {
    var host = document.getElementById('careers-list');
    if (!host) return;
    host.appendChild(h('p', { class: 'cr-meta', text: 'Loading roles...' }));
    loadJobs().then(function (jobs) { render(host, jobs); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
