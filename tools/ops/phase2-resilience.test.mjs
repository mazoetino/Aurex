// Phase 2 acceptance specification, NOT a production failover implementation.
// No I/O, credentials, provider requests, real clocks, or host provisioning.
// A shared Map models *atomic* authoritative transactions, not real durability.
import test from 'node:test';
import assert from 'node:assert/strict';

const DAY = 86_400_000;
const TTL = 3_600_000;
const READY_AGE = 15_000;
const BUILD = 'synthetic-revision';
const ALT_BUILD = 'synthetic-incompatible-revision';
const owner = 'fixture-owner';
const otherOwner = 'fixture-other';
const session = 'fixture-session';
const scope = new Set(['GET /api/v1/tasks', 'POST /api/v1/tasks']);

function fixture({limit = 2} = {}) {
  let now = 0;
  let available = true;
  let epoch = 1;
  let preferred = undefined;
  const hosts = [
    {id: 'primary', latency: 80, ready: true, checkedAt: now, build: BUILD},
    {id: 'secondary', latency: 120, ready: true, checkedAt: now, build: BUILD},
  ];
  const sessions = new Map([[session, {owner, expires: TTL, revoked: false}]]);
  const tasks = new Map();
  const reservations = new Map();
  function authority() {
    if (!available) throw Error('authority unavailable');
  }
  function auth(sessionId, ownerId, route) {
    authority();
    const s = sessions.get(sessionId);
    if (!s || s.revoked || s.expires <= now || s.owner !== ownerId || !scope.has(route))
      throw Error('denied');
  }
  function pick() {
    authority();
    const eligible = hosts.filter(h => h.ready && h.build === BUILD &&
      h.checkedAt <= now && now - h.checkedAt <= READY_AGE);
    const chosen = eligible.find(h => h.id === preferred) ??
      eligible.sort((a, b) => a.latency - b.latency || a.id.localeCompare(b.id))[0];
    if (!chosen) throw Error('no ready compatible host');
    return {id: chosen.id, epoch};
  }
  function guardRoute(route) {
    authority();
    if (route.epoch !== epoch || !hosts.some(h => h.id === route.id &&
      h.ready && h.build === BUILD && h.checkedAt <= now &&
      now - h.checkedAt <= READY_AGE)) throw Error('stale route');
  }
  function create(route, sessionId, ownerId, requestId, title, outcome = 'ok') {
    guardRoute(route);
    auth(sessionId, ownerId, 'POST /api/v1/tasks');
    if (!requestId) throw Error('idempotency key required');
    if (outcome === 'before-commit') throw Error('transport lost before commit');
    const key = JSON.stringify([ownerId, requestId]);
    const prior = tasks.get(key);
    if (prior && prior.title !== title) throw Error('idempotency conflict');
    const task = prior ?? Object.freeze({id: 'task-' + (tasks.size + 1), ownerId, title});
    tasks.set(key, task);
    // Lost acknowledgement after the authoritative commit.
    if (outcome === 'after-commit') throw Error('transport lost after commit');
    return task;
  }
  function read(route, sessionId, ownerId, endpoint = 'GET /api/v1/tasks') {
    guardRoute(route);
    auth(sessionId, ownerId, endpoint);
    return [...tasks.values()].filter(t => t.ownerId === ownerId);
  }
  function reserve(route, attemptId, ownerId, diagnostic = false) {
    guardRoute(route);
    if (!attemptId) throw Error('attempt key required');
    const day = Math.floor(now / DAY);
    const key = JSON.stringify([ownerId, day, diagnostic, attemptId]);
    // Reservation is consumed even when its result is unknown. Do not dispatch
    // the same provider side effect twice on an already-reserved attempt.
    if (reservations.has(key)) return false;
    const used = [...reservations.values()].filter(r =>
      r.ownerId === ownerId && r.day === day && r.diagnostic === diagnostic).length;
    if (used >= (diagnostic ? 3 : limit)) throw Error('quota exhausted');
    reservations.set(key, {ownerId, day, diagnostic});
    return true;
  }
  return {
    hosts, sessions, tasks, reservations, pick, create, read, reserve,
    setTime(t) { now = t; },
    refresh() { for (const h of hosts) h.checkedAt = now; },
    setAvailable(value) { available = value; },
    revoke() { authority(); sessions.get(session).revoked = true; },
    rollbackTo(id) { authority(); preferred = id; epoch++; },
  };
}

test('routes to fastest healthy compatible host; rejects stale health and revision drift', () => {
  const f = fixture();
  assert.equal(f.pick().id, 'primary');
  f.hosts[1].latency = 10;
  assert.equal(f.pick().id, 'secondary');
  f.hosts[1].build = ALT_BUILD;
  assert.equal(f.pick().id, 'primary');
  f.setTime(READY_AGE + 1);
  assert.throws(() => f.pick(), /no ready/);
  f.refresh();
  assert.equal(f.pick().id, 'primary');
});

test('session continuity across host loss retains owner and scope; no privilege escalation', () => {
  const f = fixture();
  const route = f.pick();
  f.create(route, session, owner, 'request-a', 'Synthetic task');
  f.hosts[0].ready = false;
  const backup = f.pick();
  assert.equal(backup.id, 'secondary');
  assert.equal(f.read(backup, session, owner).length, 1);
  assert.throws(() => f.read(backup, session, otherOwner), /denied/);
  assert.throws(() => f.read(backup, session, owner, 'GET /api/v1/memory'), /denied/);
});

test('global revocation denies both hosts even after recovery', () => {
  const f = fixture();
  f.revoke();
  assert.throws(() => f.read(f.pick(), session, owner), /denied/);
  f.hosts[0].ready = false;
  assert.throws(() => f.read(f.pick(), session, owner), /denied/);
  f.hosts[0].ready = true;
  assert.throws(() => f.read(f.pick(), session, owner), /denied/);
});

test('expired session is not extended by failover', () => {
  const f = fixture();
  f.setTime(TTL);
  f.refresh();
  f.hosts[0].ready = false;
  assert.throws(() => f.read(f.pick(), session, owner), /denied/);
});

test('lost before commit: stable key permits one safe database-only retry', () => {
  const f = fixture();
  assert.throws(() => f.create(f.pick(), session, owner, 'request-a', 'Synthetic task', 'before-commit'), /lost/);
  assert.equal(f.tasks.size, 0);
  f.hosts[0].ready = false;
  f.create(f.pick(), session, owner, 'request-a', 'Synthetic task');
  assert.equal(f.tasks.size, 1);
});

test('lost after commit: stable key returns first task on replacement host', () => {
  const f = fixture();
  assert.throws(() => f.create(f.pick(), session, owner, 'request-b', 'Synthetic task', 'after-commit'), /lost/);
  const original = [...f.tasks.values()][0];
  f.hosts[0].ready = false;
  assert.deepEqual(f.create(f.pick(), session, owner, 'request-b', 'Synthetic task'), original);
  assert.equal(f.tasks.size, 1);
});

test('missing idempotency key and changed payload are refused', () => {
  const f = fixture();
  assert.throws(() => f.create(f.pick(), session, owner, '', 'Synthetic task'), /key required/);
  f.create(f.pick(), session, owner, 'request-c', 'Synthetic task');
  f.hosts[0].ready = false;
  assert.throws(() => f.create(f.pick(), session, owner, 'request-c', 'Different task'), /conflict/);
  assert.equal(f.tasks.size, 1);
});

test('shared quota survives host change and unknown provider outcomes; no replay', () => {
  const f = fixture();
  assert.equal(f.reserve(f.pick(), 'attempt-1', owner), true);
  f.hosts[0].ready = false;
  assert.equal(f.reserve(f.pick(), 'attempt-1', owner), false);
  assert.equal(f.reserve(f.pick(), 'attempt-2', owner), true);
  assert.throws(() => f.reserve(f.pick(), 'attempt-3', owner), /quota exhausted/);
  assert.equal(f.reservations.size, 2);
});

test('diagnostic accounting is separate and UTC rollover does not erase past reservations', () => {
  const f = fixture({limit: 1});
  assert.equal(f.reserve(f.pick(), 'user-1', owner), true);
  for (let i = 0; i < 3; i++) assert.equal(f.reserve(f.pick(), 'check-' + i, owner, true), true);
  assert.throws(() => f.reserve(f.pick(), 'check-3', owner, true), /quota exhausted/);
  assert.throws(() => f.reserve(f.pick(), 'user-2', owner), /quota exhausted/);
  f.setTime(DAY);
  f.refresh();
  assert.equal(f.reserve(f.pick(), 'user-1', owner), true);
  assert.equal(f.reservations.size, 5);
});

test('loss of authoritative state fails closed, including quota and writes', () => {
  const f = fixture();
  const route = f.pick();
  f.setAvailable(false);
  assert.throws(() => f.pick(), /authority unavailable/);
  assert.throws(() => f.read(route, session, owner), /authority unavailable/);
  assert.throws(() => f.create(route, session, owner, 'request-d', 'Synthetic task'), /authority unavailable/);
  assert.throws(() => f.reserve(route, 'attempt-1', owner), /authority unavailable/);
  assert.equal(f.tasks.size, 0);
  assert.equal(f.reservations.size, 0);
});

test('rollback fences old routes without clearing completed work, sessions or quota', () => {
  const f = fixture();
  f.hosts[1].latency = 10;
  const oldRoute = f.pick();
  assert.equal(oldRoute.id, 'secondary');
  const original = f.create(oldRoute, session, owner, 'request-e', 'Synthetic task');
  f.reserve(oldRoute, 'attempt-1', owner);
  f.rollbackTo('primary');
  assert.throws(() => f.create(oldRoute, session, owner, 'request-f', 'Synthetic task'), /stale route/);
  assert.equal(f.pick().id, 'primary');
  assert.deepEqual(f.create(f.pick(), session, owner, 'request-e', 'Synthetic task'), original);
  assert.equal(f.reserve(f.pick(), 'attempt-1', owner), false);
  assert.equal(f.tasks.size, 1);
  assert.equal(f.reservations.size, 1);
});

test('future-dated health cannot authorize routing or writes', () => {
  const f = fixture();
  const route = f.pick();
  f.hosts[0].checkedAt = 1;
  assert.equal(f.pick().id, 'secondary');
  assert.throws(() => f.create(route, session, owner, 'future', 'Synthetic task'), /stale route/);
  assert.equal(f.tasks.size, 0);
});

test('authority recovery preserves committed task and consumed reservation', () => {
  const f = fixture();
  const route = f.pick();
  const original = f.create(route, session, owner, 'recovery', 'Synthetic task');
  assert.equal(f.reserve(route, 'recovery-attempt', owner), true);
  f.setAvailable(false);
  assert.throws(() => f.create(route, session, owner, 'recovery', 'Synthetic task'), /authority unavailable/);
  f.hosts[0].ready = false;
  f.setAvailable(true);
  const backup = f.pick();
  assert.equal(backup.id, 'secondary');
  assert.deepEqual(f.create(backup, session, owner, 'recovery', 'Synthetic task'), original);
  assert.equal(f.reserve(backup, 'recovery-attempt', owner), false);
  assert.equal(f.tasks.size, 1);
  assert.equal(f.reservations.size, 1);
});
