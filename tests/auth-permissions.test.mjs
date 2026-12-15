import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function routeFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return entry.name === 'route.ts' ? [full] : [];
  });
}

test('server auth trusts only the signed session cookie', () => {
  const source = read('src/lib/auth/server-auth.ts');
  assert.match(source, /verifySessionToken\(request\.cookies\.get\(SESSION_COOKIE\)/);
  assert.doesNotMatch(source, /x-user-id|x-user-role|INITIAL_PERSONAS/);
});

test('login sets an HttpOnly session cookie', () => {
  const login = read('src/app/api/auth/login/route.ts');
  const session = read('src/lib/auth/session.ts');
  assert.match(login, /response\.cookies\.set\(SESSION_COOKIE/);
  assert.match(session, /httpOnly: true/);
  assert.match(session, /timingSafeEqual/);
});

test('every API handler is authenticated except login and public join submission', () => {
  const publicHandlers = new Set([
    'src/app/api/auth/login/route.ts:POST',
    'src/app/api/join-requests/route.ts:POST',
    'src/app/api/push/subscribe/route.ts:GET',
    'src/app/api/auth/logout/route.ts:POST',
  ]);
  for (const file of routeFiles(path.join(root, 'src/app/api'))) {
    const rel = path.relative(root, file);
    const source = fs.readFileSync(file, 'utf8');
    const handlers = [...source.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)/g)].map((m) => m[1]);
    const authCalls = (source.match(/await authenticateRequest\(request\)/g) || []).length;
    const publicCount = handlers.filter((h) => publicHandlers.has(`${rel}:${h}`)).length;
    assert.equal(authCalls, handlers.length - publicCount, `${rel} has an unprotected handler`);
  }
});

test('no postgres connection string is hard-coded in source or scripts', () => {
  const dirs = ['src', 'scripts'];
  for (const dir of dirs) {
    const stack = [path.join(root, dir)];
    while (stack.length) {
      const current = stack.pop();
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) stack.push(full);
        else if (/\.(ts|tsx|js)$/.test(entry.name)) {
          assert.doesNotMatch(fs.readFileSync(full, 'utf8'), /postgres(?:ql)?:\/\/[^\s'"]+:[^\s'"]+@/, full);
        }
      }
    }
  }
});
