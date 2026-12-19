// Run with: npm test   (Node's built-in runner; no extra dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import { OrderSyncEngine, isTokenExpired, tokenExpiryMs } from '../src/utils/orderSyncEngine.ts';

/* ── A small fake of the backend contract (cursor sync + per-admin unread) ── */
function makeServer() {
  const orders = [];
  const admins = new Map(); // adminId -> { readUpTo: index, acked: Set }
  let seq = 0;
  const calls = { sync: 0, unread: 0, markRead: 0 };
  const state = (a) => admins.get(a) ?? admins.set(a, { upTo: 0, acked: new Set() }).get(a);
  const unreadFor = (a) => orders.filter((o, i) => i + 1 > state(a).upTo && !state(a).acked.has(o._id));

  const api = (adminId) => ({
    async sync(cursor, limit = 100) {
      calls.sync++;
      if (api.failNext) { api.failNext = false; throw new Error('network down'); }
      if (!cursor) return { data: [], nextCursor: String(orders.length), hasMore: false, unreadCount: unreadFor(adminId).length };
      const from = Number(cursor);
      const slice = orders.slice(from, from + limit);
      const next = from + slice.length;
      return { data: slice, nextCursor: String(next), hasMore: next < orders.length, unreadCount: unreadFor(adminId).length };
    },
    async unread(limit = 100) {
      calls.unread++;
      const u = unreadFor(adminId);
      return { data: [...u].reverse().slice(0, limit), count: u.length };
    },
    async markRead({ upTo, orderIds }) {
      calls.markRead++;
      if (upTo !== undefined) state(adminId).upTo = Math.max(state(adminId).upTo, Number(upTo));
      for (const id of orderIds ?? []) state(adminId).acked.add(id);
      return { unreadCount: unreadFor(adminId).length };
    },
  });
  return {
    calls,
    api,
    place(pickupType = 'collect_from_home') {
      const o = { _id: `o${++seq}`, orderNumber: `LB${10000 + seq}`, pickupType };
      orders.push(o);
      return o;
    },
  };
}

const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};

const ids = (r) => r.newOrders.map((o) => o._id);

test('dashboard opened after being offline: missed orders of both types are found', async () => {
  const server = makeServer();
  const storage = memoryStorage();
  const engine = new OrderSyncEngine(server.api('admin-1'), storage, 'a1');
  await engine.run(); // baseline (admin was online earlier)

  const home = server.place('collect_from_home');
  const shop = server.place('drop_at_shop');
  // admin offline … later opens the dashboard
  const res = await engine.run();
  assert.deepEqual(ids(res).sort(), [home._id, shop._id].sort());
  assert.deepEqual(res.newOrders.map((o) => o.pickupType).sort(), ['collect_from_home', 'drop_at_shop']);
  assert.equal(res.unreadCount, 2);
});

test('reconnect: only orders not yet alerted are returned, never twice', async () => {
  const server = makeServer();
  const engine = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a');
  await engine.run();
  const live = server.place();
  assert.equal(engine.ingest(live), true); // arrived over the socket
  const missed = server.place();
  const res = await engine.run(); // reconnect sync sees both, alerts only the missed one
  assert.deepEqual(ids(res), [missed._id]);
  assert.deepEqual(ids(await engine.run()), []);
});

test('duplicate socket events for one order alert once', async () => {
  const engine = new OrderSyncEngine(makeServer().api('a'), memoryStorage(), 'a');
  assert.equal(engine.ingest({ _id: 'x' }), true);
  assert.equal(engine.ingest({ _id: 'x' }), false);
  assert.equal(engine.ingest({ _id: 'x' }), false);
});

test('multiple orders arriving simultaneously are all kept, once each', async () => {
  const server = makeServer();
  const engine = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a');
  await engine.run();
  const placed = Array.from({ length: 25 }, () => server.place());
  // several triggers fire at once (socket connect, focus, poll)
  const results = await Promise.all([engine.run(), engine.run(), engine.run()]);
  const all = results.flatMap(ids);
  assert.equal(new Set(all).size, 25);
  assert.equal(all.length, 25, 'no order is reported twice');
  assert.deepEqual([...new Set(all)].sort(), placed.map((o) => o._id).sort());
});

test('concurrent triggers are coalesced into few server calls', async () => {
  const server = makeServer();
  const engine = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a');
  await engine.run();
  const before = server.calls.sync;
  await Promise.all(Array.from({ length: 10 }, () => engine.run()));
  assert.ok(server.calls.sync - before <= 2, `expected <=2 sync calls, got ${server.calls.sync - before}`);
});

test('an order placed while a sync is running is picked up by the follow-up run', async () => {
  const server = makeServer();
  const engine = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a');
  await engine.run();
  const first = engine.run();
  const late = server.place();
  const res = await Promise.all([first, engine.run()]).then(([a]) => a);
  assert.ok(ids(res).includes(late._id));
});

test('browser refresh: state survives, nothing re-alerts, new orders still found', async () => {
  const server = makeServer();
  const storage = memoryStorage();
  const before = new OrderSyncEngine(server.api('a'), storage, 'a');
  await before.run();
  const seen = server.place();
  assert.deepEqual(ids(await before.run()), [seen._id]);

  // page reloads: brand-new engine, same localStorage
  const after = new OrderSyncEngine(server.api('a'), storage, 'a');
  const missedWhileReloading = server.place('drop_at_shop');
  const res = await after.run();
  assert.deepEqual(ids(res), [missedWhileReloading._id], 'found, and the earlier order is not repeated');
  assert.equal(res.initial, true, 'after a reload it is shown via badge/list, not a siren');
  assert.equal(res.unreadCount, 2);
});

test('first run of a page session: history is flagged initial (badge only, no siren)', async () => {
  const server = makeServer();
  const a = server.place('collect_from_home');
  const b = server.place('drop_at_shop');
  const engine = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a');
  const res = await engine.run();
  assert.equal(res.initial, true);
  assert.equal(res.unreadCount, 2);
  assert.deepEqual(ids(res).sort(), [a._id, b._id].sort());
  // ...and those history orders never alert later either
  const next = await engine.run();
  assert.equal(next.initial, false);
  assert.deepEqual(ids(next), []);
});

test('after the first run, new orders are not flagged initial', async () => {
  const server = makeServer();
  const engine = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a');
  await engine.run();
  server.place();
  assert.equal((await engine.run()).initial, false);
});

test('lost local storage (cleared cache) cannot lose an order: unread API recovers it', async () => {
  const server = makeServer();
  const first = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a');
  await first.run();
  const o = server.place();
  const fresh = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a'); // empty storage
  const res = await fresh.run();
  assert.deepEqual(ids(res), [o._id]);
  assert.equal(res.unreadCount, 1, 'still counted as unread, so it is not lost');
});

test('a failed sync leaves state untouched and the next run succeeds', async () => {
  const server = makeServer();
  const engine = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a');
  await engine.run();
  const o = server.place();
  server.api.failNext = true;
  await assert.rejects(engine.run(), /network down/);
  assert.deepEqual(ids(await engine.run()), [o._id]);
});

test('large backlogs are paged without gaps', async () => {
  const server = makeServer();
  const engine = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a');
  await engine.run();
  for (let i = 0; i < 250; i++) server.place();
  const got = ids(await engine.run());
  assert.equal(new Set(got).size, 250);
});

test('acknowledge clears unread for this admin only', async () => {
  const server = makeServer();
  const e1 = new OrderSyncEngine(server.api('admin-1'), memoryStorage(), 'admin-1');
  const e2 = new OrderSyncEngine(server.api('admin-2'), memoryStorage(), 'admin-2');
  await e1.run();
  await e2.run();
  server.place();
  server.place('drop_at_shop');
  assert.equal((await e1.run()).unreadCount, 2);
  assert.equal((await e2.run()).unreadCount, 2);

  assert.equal(await e1.acknowledge(), 0);
  assert.equal((await e1.run()).unreadCount, 0);
  assert.equal((await e2.run()).unreadCount, 2, 'the other admin is unaffected');
});

test('acknowledge does not swallow orders that arrived after the last sync', async () => {
  const server = makeServer();
  const engine = new OrderSyncEngine(server.api('a'), memoryStorage(), 'a');
  await engine.run();
  server.place();
  await engine.run();
  const arrivedLater = server.place(); // not synced yet
  assert.equal(await engine.acknowledge(), 1);
  assert.deepEqual(ids(await engine.run()), [arrivedLater._id]);
});

test('admins sharing one browser keep separate alert memory', async () => {
  const server = makeServer();
  const storage = memoryStorage();
  const a = new OrderSyncEngine(server.api('admin-1'), storage, 'admin-1');
  await a.run();
  const o = server.place();
  await a.run();
  const b = new OrderSyncEngine(server.api('admin-2'), storage, 'admin-2');
  assert.deepEqual(ids(await b.run()), [o._id]);
});

test('reset forgets cursor and alert memory (logout)', async () => {
  const server = makeServer();
  const storage = memoryStorage();
  const engine = new OrderSyncEngine(server.api('a'), storage, 'a');
  await engine.run();
  const o = server.place();
  await engine.run();
  engine.reset();
  assert.equal(engine.cursor, null);
  const again = new OrderSyncEngine(server.api('a'), storage, 'a');
  assert.deepEqual(ids(await again.run()), [o._id]);
});

test('opening one order clears it for this admin only', async () => {
  const server = makeServer();
  const e1 = new OrderSyncEngine(server.api('admin-1'), memoryStorage(), 'admin-1');
  const e2 = new OrderSyncEngine(server.api('admin-2'), memoryStorage(), 'admin-2');
  await e1.run(); await e2.run();
  const a = server.place(); server.place('drop_at_shop');
  await e1.run(); await e2.run();
  assert.equal(await e1.markSeen([a._id]), 1);
  assert.equal((await e2.run()).unreadCount, 2);
});

/* ── session expiry helpers ───────────────────────────────────────────────── */
const jwt = (exp) =>
  `h.${Buffer.from(JSON.stringify(exp === undefined ? {} : { exp })).toString('base64url')}.s`;

test('a second engine starting after another saved a cursor still treats its first run as initial (StrictMode / re-mount)', async () => {
  const server = makeServer();
  server.place(); server.place();
  const storage = memoryStorage();
  const first = new OrderSyncEngine(server.api('a'), storage, 'a');
  await first.run(); // writes the cursor to shared storage
  const second = new OrderSyncEngine(server.api('a'), storage, 'a');
  const res = await second.run();
  assert.equal(res.initial, true);
});

test('expired tokens are detected, valid and unreadable ones are not', () => {
  const now = Date.now();
  assert.equal(isTokenExpired(jwt(Math.floor(now / 1000) - 60), now), true);
  assert.equal(isTokenExpired(jwt(Math.floor(now / 1000) + 3600), now), false);
  assert.equal(isTokenExpired(jwt(Math.floor(now / 1000) + 2), now), true, 'inside the 5s safety margin');
  assert.equal(isTokenExpired(jwt(undefined), now), false, 'no exp claim: let the server decide');
  assert.equal(isTokenExpired('garbage', now), false);
  assert.equal(isTokenExpired(null, now), false);
  assert.equal(tokenExpiryMs(jwt(100)), 100000);
});
