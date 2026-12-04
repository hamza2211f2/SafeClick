const sanitize = (value) => {
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      out[k] = sanitize(v);
    }
    return out;
  }
  if (typeof value === 'string') {
    return value
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;');
  }
  return value;
};

const sanitizeMiddleware = (req, res, next) => {
  if (req.body && typeof req.body === 'object') req.body = sanitize(req.body);
  if (req.params && typeof req.params === 'object') req.params = sanitize(req.params);
  // req.query in Express 5 may be a getter; sanitize in-place by mutating keys
  if (req.query && typeof req.query === 'object') {
    for (const key of Object.keys(req.query)) {
      const cleanKey = key.startsWith('$') || key.includes('.') ? null : key;
      const val = sanitize(req.query[key]);
      if (cleanKey === null) { delete req.query[key]; continue; }
      req.query[key] = val;
    }
  }
  next();
};

module.exports = sanitizeMiddleware;
