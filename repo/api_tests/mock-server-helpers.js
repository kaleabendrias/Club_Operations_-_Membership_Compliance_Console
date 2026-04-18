/**
 * Extracted transport helpers from mock-server.js.
 * Exported here so unit_tests can target them without importing the full
 * server module (which pulls in application-services and node:http).
 */

/** Read and JSON-parse the request body stream; falls back to {} on invalid JSON. */
export function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString();
      try { resolve(JSON.parse(raw)); } catch { resolve({}); }
    });
  });
}

/** Write a JSON response with the given HTTP status code. */
export function send(res, status, data) {
  const body = data !== undefined ? JSON.stringify(data) : '';
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

/**
 * Minimal path router — match an HTTP method + URL path against a pattern.
 * Returns a params object on match (may be empty {}), or null on no-match.
 * Patterns use Express-style :param segments; captured values are URL-decoded.
 */
export function match(method, path, expectedMethod, pattern) {
  if (method !== expectedMethod) return null;
  const names = [];
  const re = new RegExp(
    `^${pattern.replace(/:([^/]+)/g, (_, n) => { names.push(n); return '([^/]+)'; })}$`,
  );
  const m = re.exec(path);
  if (!m) return null;
  const params = {};
  names.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); });
  return params;
}
