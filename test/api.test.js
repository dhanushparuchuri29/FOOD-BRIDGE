// Runs the real server against a temporary in-memory database.
const test = require('node:test'), assert = require('node:assert/strict');
const openDb = require('../server/db.js'), { createServer } = require('../server/index.js');
const { seed, refreshDemo } = require('../server/seed.js');

let base, server, db;
test.before(async () => { db = openDb(':memory:'); server = createServer(db); await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`; });
test.after(() => server.close());

const person = () => {
  let cookie = '';
  return async (url, body, headers = {}) => {
    const res = await fetch(base + '/api/' + url, { method: body ? 'POST' : 'GET', headers: { cookie, ...(body && { 'Content-Type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: res.status, set, ...(await res.json()) };
  };
};
const join = async (role, email, extra = {}) => { const p = person(); const r = await p('register', { role, name: 'Test', org: role + ' ' + email, email, password: 'longenough', phone: '5550100', address: '1 Test Street', area: 'MG Road', ...extra }); assert.equal(r.status, 200, r.error); return p; };
const meal = (o = {}) => ({ condition: 'fresh', type: 'sell', name: 'Lemon rice', cat: 'Biryani', qty: 5, price: 120, hours: 2, veg: true, storage: 'hot', cooked: Date.now() - 60e3, handled: true, img: '1563379091339-03b21ab4a4f8', ...o });
const order = (id, q = 1) => ({ how: 'Pick up', pay: 'Cash', items: [{ id, q }] });

test('sign up, log out and log in', async () => {
  const p = await join('customer', 'one@test.co');
  assert.equal((await p('state')).me.email, 'one@test.co');
  assert.equal(db.prepare("SELECT password FROM users WHERE email = 'one@test.co'").get().password.includes('longenough'), false);
  await p('logout', {}); assert.equal((await p('state')).me, undefined);
  assert.equal((await p('login', { email: 'one@test.co', password: 'wrong-one' })).status, 401);
  const r = await p('login', { email: 'ONE@test.co', password: 'longenough' });
  assert.equal(r.status, 200); assert.match(r.set, /HttpOnly; SameSite=Lax/); assert.equal(r.token, undefined);
  assert.equal((await person()('register', { role: 'customer', name: 'x', email: 'one@test.co', password: 'longenough', phone: '5550100', address: 'x', area: 'MG Road' })).status, 409);
});

test('food posted by a kitchen is ordered, packed and handed over with the code', async () => {
  const kitchen = await join('kitchen', 'k@test.co'), buyer = await join('customer', 'c@test.co');
  const { id } = await kitchen('listings', meal());
  assert.equal((await person()('state')).listings.find((l) => l.id === id).left, 5); // anyone can see it
  assert.equal((await buyer('orders', order(id, 2))).status, 200);
  const mine = (await buyer('orders')).orders[0], theirs = (await kitchen('orders')).orders[0];
  assert.equal(mine.items[0].pay, 30); assert.match(mine.code, /^\d{4}$/); assert.equal(theirs.code, undefined);
  assert.equal((await kitchen(`orders/${mine.id}/next`, { from: 0 })).status, 200);
  assert.equal((await kitchen(`orders/${mine.id}/next`, { from: 0 })).status, 409); // double click
  assert.equal((await buyer(`orders/${mine.id}/cancel`, {})).status, 409); // too late, already packed
  await kitchen(`orders/${mine.id}/next`, { from: 1 });
  assert.equal((await kitchen(`orders/${mine.id}/next`, { from: 2, code: 'xxxx' })).status, 400);
  assert.equal((await kitchen(`orders/${mine.id}/next`, { from: 2, code: mine.code })).status, 200);
  assert.equal((await buyer('orders')).orders[0].status, 3);
  assert.deepEqual((await person()('leaderboard')).rows, [{ name: 'kitchen k@test.co', meals: 2 }]);
});

test('two people cannot buy the same last portion, and cancelling gives it back', async () => {
  const kitchen = await join('kitchen', 'k2@test.co'), a = await join('customer', 'a@test.co'), b = await join('customer', 'b@test.co');
  const { id } = await kitchen('listings', meal({ qty: 1 }));
  const results = await Promise.all([a('orders', order(id)), b('orders', order(id))]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const [winner, loser] = results[0].status === 200 ? [a, b] : [b, a];
  await winner(`orders/${(await winner('orders')).orders[0].id}/cancel`, {});
  assert.equal((await loser('orders', order(id))).status, 200);
});

test('each account can only do its own job', async () => {
  const kitchen = await join('kitchen', 'k3@test.co'), other = await join('kitchen', 'k4@test.co'), buyer = await join('customer', 'd@test.co');
  const { id } = await kitchen('listings', meal());
  assert.equal((await person()('orders', order(id))).status, 401);
  assert.equal((await buyer('listings', meal())).status, 403);
  assert.equal((await kitchen('orders', order(id))).status, 403);
  assert.equal((await other(`listings/${id}/remove`, {})).status, 404);
  await buyer('orders', order(id)); const { id: oid } = (await buyer('orders')).orders[0];
  assert.equal((await other(`orders/${oid}/next`, { from: 0 })).status, 404);
  assert.equal((await other('orders')).orders.length, 0);
  const { id: feed } = await kitchen('listings', meal({ type: 'feed' }));
  assert.equal((await buyer('orders', order(feed))).status, 403);
  assert.equal((await (await join('shelter', 's@test.co'))('orders', order(feed))).status, 200);
});

test('a registered composter is listed and receives waste meant for them', async () => {
  const kitchen = await join('kitchen', 'k5@test.co');
  const site = (accepts) => ({ method: 'Biogas', accepts, capacity: 50 });
  const yard = await join('composter', 'y@test.co', site(['Cooked food'])), rival = await join('composter', 'z@test.co', site(['Raw fruit & veg']));
  const { composters } = await person()('state'), to = composters.find((c) => c.name === 'composter y@test.co').id, no = composters.find((c) => c.name === 'composter z@test.co').id;
  const waste = { condition: 'compost', type: 'compost', name: 'Old dal', waste: 'Cooked food', kg: 9, hours: 24, img: '1563379091339-03b21ab4a4f8' };
  assert.equal((await kitchen('listings', { ...waste, to: no })).status, 400); // does not accept cooked food
  const { id } = await kitchen('listings', { ...waste, to });
  assert.equal((await rival('orders', order(id))).status, 403);
  assert.equal((await yard('orders', order(id))).status, 200);
  await yard('site', { listed: false });
  assert.equal((await person()('state')).composters.some((c) => c.id === to), false);
});

test('requests from other websites and private files are refused', async () => {
  const p = await join('customer', 'e@test.co');
  assert.equal((await p('logout', {}, { origin: 'http://evil.example' })).status, 403);
  assert.equal((await p('logout', {}, { 'Content-Type': 'text/plain' })).status, 403);
  for (const url of ['/../package.json', '/%2e%2e/server/db.js', '/..%5cpackage.json', '/data/foodbridge.db', '/%']) assert.notEqual((await fetch(base + url)).status, 200, url);
});

test('repeated wrong passwords are blocked', async () => {
  await join('customer', 'f@test.co'); const p = person(); let last;
  for (let i = 0; i < 9; i++) last = await p('login', { email: 'f@test.co', password: 'nope-nope' });
  assert.equal(last.status, 429);
});

test('sample data loads once and sample food is restocked', () => {
  const d = openDb(':memory:'); seed(d); seed(d); refreshDemo(d, Date.now() + 3600e3 * 48);
  assert.equal(d.prepare('SELECT COUNT(*) AS n FROM listings').get().n, 18);
  assert.equal(d.prepare('SELECT COUNT(*) AS n FROM listings WHERE ends > ?').get(Date.now() + 3600e3 * 48).n, 18);
});
