const test = require('node:test'), assert = require('node:assert/strict');
const { checkListing, checkAccount, quarterPrice, HOUR } = require('../server/rules.js');

const now = Date.now();
const meal = { condition: 'fresh', type: 'sell', name: 'Lemon rice', cat: 'Biryani', qty: 10, price: 120, hours: 6, veg: true, storage: 'hot', cooked: now - HOUR, handled: true, img: '1563379091339-03b21ab4a4f8' };
const waste = { condition: 'compost', type: 'compost', name: 'Old dal', waste: 'Cooked food', kg: 9, hours: 24, img: meal.img };

test('a meal costs a quarter of the menu price', () => assert.equal(quarterPrice(200), 50));
test('food is only offered until its safe time, even if the kitchen asks for longer', () => {
  assert.equal(checkListing(meal, now).ends, now + 3 * HOUR); // hot food: 4 hours from cooking, 1 already gone
  assert.equal(checkListing({ ...meal, hours: 1 }, now).ends, now + HOUR);
});
test('food past its safe time is refused', () => {
  assert.throws(() => checkListing({ ...meal, storage: 'room', cooked: now - 2 * HOUR }, now), /past its safe time/);
  assert.throws(() => checkListing({ ...meal, storage: 'room', cooked: now - 1.6 * HOUR }, now), /past its safe time/); // under 30 minutes left
});
test('spoiled food can only be composted', () => {
  for (const type of ['sell', 'free', 'feed']) assert.throws(() => checkListing({ ...meal, condition: 'compost', type }, now), /only be composted/);
  assert.equal(checkListing(waste, now).kg, 9);
});
test('food fit only for animals never reaches people', () => assert.throws(() => checkListing({ ...meal, condition: 'animal', type: 'free' }, now), /not fit for people/));
test('meat never goes to cattle shelters', () => assert.throws(() => checkListing({ ...meal, type: 'feed', veg: false }, now), /cattle/));
test('the kitchen must confirm safe handling', () => assert.throws(() => checkListing({ ...meal, handled: false }, now), /clean hands/));
test('bad numbers, future cooking times and unsafe photos are refused', () => {
  for (const bad of [{ qty: 0 }, { qty: 1.5 }, { qty: 'x' }, { price: -5 }, { hours: 500 }, { cooked: now + HOUR }, { img: 'javascript:alert(1)' }, { img: 'x" onerror="alert(1)' }, { name: '  ' }]) assert.throws(() => checkListing({ ...meal, ...bad }, now), { status: 400 });
});
test('accounts need a valid email, password and, for composters, accepted waste', () => {
  const a = { role: 'composter', name: 'A', org: 'Yard', email: 'A@B.co', password: 'longenough', phone: '5550100', address: 'x', area: 'MG Road', method: 'Biogas', accepts: ['Cooked food', 'nonsense'], capacity: 50 };
  assert.equal(checkAccount(a).email, 'a@b.co');
  assert.equal(checkAccount(a).accepts, '["Cooked food"]');
  for (const bad of [{ email: 'nope' }, { password: 'short' }, { accepts: [] }, { role: 'admin' }, { area: 'Mars' }]) assert.throws(() => checkAccount({ ...a, ...bad }), { status: 400 });
});
