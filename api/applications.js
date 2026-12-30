// GET /api/applications[?jobId=...]  admin: list sign-ups
const { cmd, send, requireAdmin } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return send(res, 405, { error: 'Method not allowed' }, true); }
  if (!requireAdmin(req, res)) return;
  try {
    const rows = (await cmd('LRANGE', 'applications', 0, 1999)) || [];
    let apps = [];
    rows.forEach((r) => { try { apps.push(JSON.parse(r)); } catch (e) {} });
    const jobId = req.query && req.query.jobId;
    if (jobId) apps = apps.filter((a) => a.jobId === jobId);
    return send(res, 200, { applications: apps }, true);
  } catch (e) {
    return send(res, 500, { error: 'Server error' }, true);
  }
};
