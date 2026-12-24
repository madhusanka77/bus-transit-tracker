const fs = require('node:fs/promises');

async function serverConfig(env) {
  const host = env.HOST || '127.0.0.1';
  const port = Number(env.PORT || 5000);
  const production = env.NODE_ENV === 'production';
  const { TLS_CERT_FILE: cert, TLS_KEY_FILE: key } = env;
  const local = ['127.0.0.1', 'localhost', '::1'].includes(host);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT.');
  if ((production || !local || cert || key) && !(cert && key))
    throw Error('Set TLS_CERT_FILE and TLS_KEY_FILE for production or network access.');

  const origins = new Set();
  if (!production && local) {
    for (const name of ['localhost', '127.0.0.1', '[::1]']) {
      origins.add(new URL(`${cert ? 'https' : 'http'}://${name}:${port}`).origin);
      for (const expoPort of [8081, 8082]) origins.add(`http://${name}:${expoPort}`);
    }
  }
  for (const value of (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)) {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.origin !== value || value.includes('*'))
      throw Error('ALLOWED_ORIGINS must contain exact HTTPS origins without paths.');
    origins.add(url.origin);
  }
  if (!origins.size) throw Error('Specify the HTTPS site in ALLOWED_ORIGINS.');
  const tls = cert
    ? { cert: await fs.readFile(cert), key: await fs.readFile(key), minVersion: 'TLSv1.2' }
    : null;
  return { host, port, origins, tls };
}

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader(
    'Content-Security-Policy',
    "frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  );
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(self), microphone=(), camera=()');
  if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  next();
}

module.exports = { serverConfig, securityHeaders };
