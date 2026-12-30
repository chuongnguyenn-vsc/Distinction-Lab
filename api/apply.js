// POST /api/apply  public: a participant signs up for a job/event (or the general talent list)
const { configured, cmd, send, readBody, clean } = require('./_lib');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function notify(app) {
  const key = process.env.RESEND_API_KEY, to = process.env.NOTIFY_EMAIL;
  if (!key || !to) return;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || 'Distinction Lab <onboarding@resend.dev>',
        to: [to],
        reply_to: app.email,
        subject: 'New sign-up: ' + app.jobTitle,
        html: '<p><b>' + esc(app.name) + '</b> (' + esc(app.email) + ') signed up for <b>' + esc(app.jobTitle) + '</b>.</p>' +
          '<p>Phone: ' + esc(app.phone || '-') + '<br>Country: ' + esc(app.country || '-') + '<br>Languages/skills: ' + esc(app.languages || '-') + '</p>' +
          '<p>' + esc(app.message || '').replace(/\n/g, '<br>') + '</p>',
      }),
    });
  } catch (e) {}
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { error: 'Method not allowed' }, true); }
  try {
    if (!configured()) return send(res, 503, { error: 'Sign-ups are not connected yet.' }, true);
    const b = await readBody(req);
    if (b.website) return send(res, 200, { ok: true }, true); // honeypot: bots fill this in
    const name = clean(b.name, 120), email = clean(b.email, 160);
    if (!name) return send(res, 400, { error: 'Please enter your name.' }, true);
    if (!EMAIL.test(email)) return send(res, 400, { error: 'Please enter a valid email address.' }, true);
    if (b.consent !== true) return send(res, 400, { error: 'Please tick the consent box so we can contact you.' }, true);

    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    const rl = 'rl:apply:' + ip + ':' + new Date().toISOString().slice(0, 13);
    const n = await cmd('INCR', rl);
    if (n === 1) await cmd('EXPIRE', rl, 3700);
    if (n > 8) return send(res, 429, { error: 'Too many sign-ups from this connection. Please try again later.' }, true);

    let jobId = clean(b.jobId, 80) || 'general', jobTitle = 'General sign-up';
    if (jobId !== 'general') {
      const raw = await cmd('HGET', 'jobs', jobId);
      if (!raw) return send(res, 404, { error: 'This role is no longer available.' }, true);
      jobTitle = JSON.parse(raw).title;
    }
    const app = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      jobId, jobTitle, name, email,
      phone: clean(b.phone, 40), country: clean(b.country, 80),
      languages: clean(b.languages, 200), message: clean(b.message, 2000),
      createdAt: new Date().toISOString(),
    };
    await cmd('LPUSH', 'applications', JSON.stringify(app));
    await cmd('LTRIM', 'applications', 0, 4999);
    await notify(app);
    return send(res, 200, { ok: true }, true);
  } catch (e) {
    return send(res, 500, { error: 'Server error. Please email us instead.' }, true);
  }
};
