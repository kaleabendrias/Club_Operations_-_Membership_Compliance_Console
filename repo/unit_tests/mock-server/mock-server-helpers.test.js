/**
 * Unit tests for the three core transport helpers extracted from mock-server.js:
 *   match    — path-pattern router with :param extraction
 *   readBody — streaming request body reader / JSON parser
 *   send     — JSON response writer
 *
 * These helpers are the backbone of the virtual HTTP layer. Keeping them
 * isolated makes failures easy to diagnose before blaming higher-level logic.
 */
import { describe, it, expect } from 'vitest';
import { EventEmitter } from 'node:events';
import { match, readBody, send } from '../../api_tests/mock-server-helpers.js';

// ── match ─────────────────────────────────────────────────────────────────────

describe('match — method guard', () => {
  it('returns null when method does not match', () => {
    expect(match('GET', '/api/foo', 'POST', '/api/foo')).toBeNull();
  });

  it('returns null when method differs by case', () => {
    expect(match('get', '/api/foo', 'GET', '/api/foo')).toBeNull();
  });

  it('returns empty params object for exact path with no params', () => {
    expect(match('GET', '/api/foo', 'GET', '/api/foo')).toEqual({});
  });
});

describe('match — static paths', () => {
  it('matches root exactly', () => {
    expect(match('GET', '/', 'GET', '/')).toEqual({});
  });

  it('does not match longer path against shorter pattern', () => {
    expect(match('GET', '/api/foo/bar', 'GET', '/api/foo')).toBeNull();
  });

  it('does not match shorter path against longer pattern', () => {
    expect(match('GET', '/api/foo', 'GET', '/api/foo/bar')).toBeNull();
  });

  it('does not partially match prefix', () => {
    expect(match('GET', '/api/foobar', 'GET', '/api/foo')).toBeNull();
  });
});

describe('match — :param extraction', () => {
  it('extracts a single :id param', () => {
    expect(match('GET', '/api/members/mbr-001', 'GET', '/api/members/:id'))
      .toEqual({ id: 'mbr-001' });
  });

  it('extracts two params', () => {
    expect(match('GET', '/api/events/evt-001/checkins', 'GET', '/api/events/:id/checkins'))
      .toEqual({ id: 'evt-001' });
  });

  it('extracts params from a two-segment pattern', () => {
    expect(match('POST', '/api/users/usr-5/roles/admin', 'POST', '/api/users/:userId/roles/:roleId'))
      .toEqual({ userId: 'usr-5', roleId: 'admin' });
  });

  it('URL-decodes param values', () => {
    expect(match('GET', '/api/items/hello%20world', 'GET', '/api/items/:id'))
      .toEqual({ id: 'hello world' });
  });

  it('does not match when segment count differs', () => {
    expect(match('GET', '/api/members', 'GET', '/api/members/:id')).toBeNull();
  });
});

describe('match — HTTP verbs', () => {
  it('matches POST', () => {
    expect(match('POST', '/api/auth/signin', 'POST', '/api/auth/signin')).toEqual({});
  });

  it('matches PATCH', () => {
    expect(match('PATCH', '/api/members/mbr-1', 'PATCH', '/api/members/:id'))
      .toEqual({ id: 'mbr-1' });
  });

  it('matches DELETE', () => {
    expect(match('DELETE', '/api/docs/d-1', 'DELETE', '/api/docs/:id'))
      .toEqual({ id: 'd-1' });
  });
});

// ── readBody ─────────────────────────────────────────────────────────────────

function makeReq(rawString) {
  const req = new EventEmitter();
  setImmediate(() => {
    if (rawString !== '') req.emit('data', Buffer.from(rawString));
    req.emit('end');
  });
  return req;
}

describe('readBody — JSON parsing', () => {
  it('parses a valid JSON object', async () => {
    const result = await readBody(makeReq('{"username":"admin","password":"secret"}'));
    expect(result).toEqual({ username: 'admin', password: 'secret' });
  });

  it('parses a JSON array', async () => {
    const result = await readBody(makeReq('[1,2,3]'));
    expect(result).toEqual([1, 2, 3]);
  });

  it('parses nested JSON', async () => {
    const result = await readBody(makeReq('{"a":{"b":42}}'));
    expect(result).toEqual({ a: { b: 42 } });
  });

  it('parses a JSON number as top-level value', async () => {
    const result = await readBody(makeReq('42'));
    expect(result).toBe(42);
  });
});

describe('readBody — fallback on invalid input', () => {
  it('returns {} for invalid JSON', async () => {
    expect(await readBody(makeReq('not-json'))).toEqual({});
  });

  it('returns {} for empty body', async () => {
    expect(await readBody(makeReq(''))).toEqual({});
  });

  it('returns {} for whitespace-only body', async () => {
    expect(await readBody(makeReq('   '))).toEqual({});
  });

  it('returns {} for truncated JSON', async () => {
    expect(await readBody(makeReq('{"key":'))).toEqual({});
  });
});

describe('readBody — multi-chunk streaming', () => {
  it('concatenates multiple data chunks before parsing', async () => {
    const req = new EventEmitter();
    setImmediate(() => {
      req.emit('data', Buffer.from('{"val'));
      req.emit('data', Buffer.from('ue":99}'));
      req.emit('end');
    });
    expect(await readBody(req)).toEqual({ value: 99 });
  });
});

// ── send ─────────────────────────────────────────────────────────────────────

function makeRes() {
  const res = {
    status: null,
    headers: null,
    body: null,
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(body) { this.body = body; },
  };
  return res;
}

describe('send — status codes', () => {
  it('sets status 200', () => {
    const res = makeRes();
    send(res, 200, { ok: true });
    expect(res.status).toBe(200);
  });

  it('sets status 201', () => {
    const res = makeRes();
    send(res, 201, {});
    expect(res.status).toBe(201);
  });

  it('sets status 204 with no body', () => {
    const res = makeRes();
    send(res, 204);
    expect(res.status).toBe(204);
    expect(res.body).toBe('');
  });

  it('sets status 401 with no body', () => {
    const res = makeRes();
    send(res, 401);
    expect(res.status).toBe(401);
    expect(res.body).toBe('');
  });

  it('sets status 403 with no body', () => {
    const res = makeRes();
    send(res, 403);
    expect(res.status).toBe(403);
  });

  it('sets status 404 with no body', () => {
    const res = makeRes();
    send(res, 404);
    expect(res.status).toBe(404);
    expect(res.body).toBe('');
  });

  it('sets status 422 with error payload', () => {
    const res = makeRes();
    send(res, 422, { error: 'validation failed' });
    expect(res.status).toBe(422);
  });
});

describe('send — JSON serialisation', () => {
  it('serialises object to JSON string', () => {
    const res = makeRes();
    send(res, 200, { id: 'mbr-001', points: 100 });
    expect(res.body).toBe('{"id":"mbr-001","points":100}');
  });

  it('serialises array to JSON string', () => {
    const res = makeRes();
    send(res, 200, [1, 2]);
    expect(res.body).toBe('[1,2]');
  });

  it('serialises null correctly', () => {
    const res = makeRes();
    send(res, 200, null);
    expect(res.body).toBe('null');
  });

  it('produces empty string body when data is undefined', () => {
    const res = makeRes();
    send(res, 204, undefined);
    expect(res.body).toBe('');
  });
});

describe('send — headers', () => {
  it('sets Content-Type to application/json', () => {
    const res = makeRes();
    send(res, 200, { ok: true });
    expect(res.headers['Content-Type']).toBe('application/json');
  });

  it('sets Content-Length matching the byte length of the body', () => {
    const res = makeRes();
    const data = { key: 'value' };
    send(res, 200, data);
    const expectedBody = JSON.stringify(data);
    expect(res.headers['Content-Length']).toBe(Buffer.byteLength(expectedBody));
  });

  it('sets Content-Length of 0 when data is undefined', () => {
    const res = makeRes();
    send(res, 204, undefined);
    expect(res.headers['Content-Length']).toBe(0);
  });
});
