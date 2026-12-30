// GET    /api/jobs            public: open jobs
// GET    /api/jobs?all=1      admin: every job (x-admin-key header)
// POST   /api/jobs            admin: create or update a job
// DELETE /api/jobs?id=...     admin: delete a job
const { configured, cmd, send, requireAdmin, adminState, readBody, clean } = require('./_lib');

const TYPES = ['Event', 'Project', 'Part-time', 'Full-time', 'Contract', 'Internship'];
const STATUS = ['open', 'closed'];

function parseJobs(flat) {
  const jobs = [];
  for (let i = 1; i < (flat || []).length; i += 2) { try { jobs.push(JSON.parse(flat[i])); } catch (e) {} }
  return jobs;
}
const today = () => new Date().toISOString().slice(0, 10);

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const wantAll = req.query && req.query.all === '1';
      if (wantAll && !requireAdmin(req, res)) return;
      if (!configured()) return send(res, 200, { jobs: [], configured: false });
      const all = !!wantAll;
      let jobs = parseJobs(await cmd('HGETALL', 'jobs'));
      if (!all) jobs = jobs.filter((j) => j.status === 'open' && (!j.deadline || j.deadline >= today()));
      jobs.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      return send(res, 200, { jobs, configured: true }, all);
    }

    if (req.method === 'POST') {
      if (!requireAdmin(req, res)) return;
      const b = await readBody(req);
      const title = clean(b.title, 140);
      if (!title) return send(res, 400, { error: 'A job title is required.' }, true);
      const id = clean(b.id, 80).replace(/[^a-z0-9-]/gi, '') ||
        title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-' + Math.random().toString(36).slice(2, 7);
      let prev = null;
      try { const p = await cmd('HGET', 'jobs', id); if (p) prev = JSON.parse(p); } catch (e) {}
      const job = {
        id,
        title,
        type: TYPES.includes(b.type) ? b.type : 'Project',
        location: clean(b.location, 120) || 'Remote',
        compensation: clean(b.compensation, 120),
        eventDate: clean(b.eventDate, 60),
        deadline: /^\d{4}-\d{2}-\d{2}$/.test(b.deadline || '') ? b.deadline : '',
        spots: clean(b.spots, 20),
        summary: clean(b.summary, 300),
        description: clean(b.description, 6000),
        requirements: clean(b.requirements, 3000),
        status: STATUS.includes(b.status) ? b.status : 'open',
        createdAt: (prev && prev.createdAt) || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await cmd('HSET', 'jobs', id, JSON.stringify(job));
      return send(res, 200, { ok: true, job }, true);
    }

    if (req.method === 'DELETE') {
      if (!requireAdmin(req, res)) return;
      const id = clean(req.query && req.query.id, 80);
      if (!id) return send(res, 400, { error: 'Missing id.' }, true);
      await cmd('HDEL', 'jobs', id);
      return send(res, 200, { ok: true }, true);
    }

    res.setHeader('Allow', 'GET, POST, DELETE');
    return send(res, 405, { error: 'Method not allowed' }, true);
  } catch (e) {
    return send(res, 500, { error: 'Server error' }, true);
  }
};
