// Simple auth helpers for backend (development only)
// - attachUser: middleware to attach user to req (reads X-User-Id header)
// - requirePermission: middleware to enforce permission name (checks role_permissions table)

module.exports.attachUser = function(pool) {
  return async function(req, res, next) {
    const userId = req.header('X-User-Id') || req.query.userId;
    if (!userId) return next();
    try {
      const [rows] = await pool.query('SELECT id, username, role, role_id, email, is_verified, grade_id FROM users WHERE id = ?', [userId]);
      req.user = rows && rows[0] ? rows[0] : null;
    } catch (err) {
      console.error('attachUser error', err);
      req.user = null;
    }
    next();
  };
};

module.exports.requirePermission = function(pool, permissionName) {
  return async function(req, res, next) {
    if (!req.user) return res.status(401).json({ success: false, message: 'Unauthorized (missing X-User-Id)' });

    // Admin shortcut: if role is 'admin' allow
    if (req.user.role === 'admin') return next();

    try {
      const [rows] = await pool.query(
        `SELECT p.name FROM permissions p
         JOIN role_permissions rp ON rp.permission_id = p.id
         WHERE rp.role_id = ? AND p.name = ?`,
        [req.user.role_id, permissionName]
      );

      if (rows && rows.length > 0) return next();
      return res.status(403).json({ success: false, message: 'Forbidden: insufficient permissions' });
    } catch (err) {
      console.error('requirePermission error', err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  };
};
