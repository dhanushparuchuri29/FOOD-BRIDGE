// The food-safety and routing rules. No database or web code here, so they are easy to read and test.
const { AREAS, CATS, WASTE, METHODS, STORAGE } = require('../public/data.js');

const HOUR = 3600e3;
const MIN_LEFT = HOUR / 2; // food for people needs at least 30 safe minutes left
// Which routes are allowed for each condition. Spoiled food can only ever be composted.
const ROUTES = { fresh: ['sell', 'free', 'feed', 'compost'], animal: ['feed', 'compost'], compost: ['compost'] };
// Who may order what.
const MAY_ORDER = { customer: ['sell', 'free'], shelter: ['feed'], composter: ['compost'], kitchen: [] };

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const text = (v, label, max, required = true) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) throw fail(`Enter ${label}.`);
  if (s.length > max) throw fail(`${label[0].toUpperCase()}${label.slice(1)} is too long.`);
  return s;
};
const number = (v, label, min, max, whole = true) => {
  const n = Number(v);
  if (v === '' || v === null || !Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) throw fail(`Enter ${label} between ${min} and ${max}.`);
  return n;
};
const oneOf = (v, list, label) => { if (!list.includes(v)) throw fail(`Choose ${label}.`); return v; };
const photo = (v) => {
  if (typeof v === 'string' && (/^[\w-]{10,60}$/.test(v) || (v.length < 400000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v)))) return v;
  throw fail('Choose a photo.');
};

const quarterPrice = (price) => Math.round(price / 4);
const safeUntil = (cookedAt, storage) => cookedAt + STORAGE[storage].hours * HOUR;

// Checks what a kitchen posted and returns a clean listing, or throws a message the kitchen can act on.
function checkListing(b, now = Date.now()) {
  const condition = oneOf(b.condition, Object.keys(ROUTES), 'the condition of the food');
  const type = oneOf(b.type, ['sell', 'free', 'feed', 'compost'], 'where the food should go');
  if (!ROUTES[condition].includes(type)) throw fail(condition === 'compost' ? 'Spoiled food can only be composted.' : 'This food is not fit for people.');

  const out = { type, name: text(b.name, 'what the food is', 60), about: text(b.about, 'note', 140, false), img: photo(b.img), created: now, waste: null, kg: null, storage: null, cooked: null };
  const hours = number(b.hours, 'hours', .5, 72, false);
  out.ends = now + hours * HOUR;

  if (type === 'compost') return { ...out, cat: 'Food waste', waste: oneOf(b.waste, WASTE, 'the kind of waste'), kg: number(b.kg, 'the weight in kg', 1, 2000), qty: 1, price: 0, veg: 1 };

  out.qty = number(b.qty, 'portions', 1, 500);
  out.veg = b.veg ? 1 : 0;
  if (type === 'feed') {
    if (!out.veg) throw fail('Meat, fish and eggs can’t go to cattle shelters. Choose compost instead.');
    return { ...out, cat: 'Animal feed', price: 0 };
  }

  // Food for people: the server works out the safe time, whatever the kitchen asked for.
  out.cat = oneOf(b.cat, CATS.map((c) => c[0]).filter((c) => c !== 'Animal feed'), 'a category');
  out.price = number(b.price, 'the menu price', type === 'sell' ? 4 : 0, 5000);
  out.storage = oneOf(b.storage, Object.keys(STORAGE), 'how the food is stored');
  out.cooked = number(b.cooked, 'when it was cooked', now - 30 * 24 * HOUR, now + 60e3, false);
  if (b.handled !== true) throw fail('Confirm the food was covered and handled with clean hands.');
  const limit = safeUntil(out.cooked, out.storage);
  if (limit - now < MIN_LEFT) throw fail(`This food is past its safe time (${STORAGE[out.storage].hours} hours for: ${STORAGE[out.storage].label.toLowerCase()}). Mark it as spoiled and compost it.`);
  out.ends = Math.min(out.ends, limit);
  return out;
}

function checkAccount(b) {
  const role = oneOf(b.role, Object.keys(MAY_ORDER), 'who you are joining as');
  const email = text(b.email, 'your email', 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail('Enter a valid email address.');
  if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 200) throw fail('Use a password with at least 8 characters.');
  const phone = text(b.phone, 'your phone number', 20);
  if (!/^\+?[\d\s-]{7,20}$/.test(phone)) throw fail('Enter a valid phone number.');
  const out = { role, email, password: b.password, phone, name: text(b.name, 'your full name', 60), org: role === 'customer' ? '' : text(b.org, 'the name of your organisation', 60), address: text(b.address, 'your address', 160), area: oneOf(b.area, Object.keys(AREAS), 'your area'), method: null, accepts: null, capacity: null };
  if (role === 'composter') {
    out.method = oneOf(b.method, Object.keys(METHODS), 'a method');
    const accepts = Array.isArray(b.accepts) ? WASTE.filter((w) => b.accepts.includes(w)) : [];
    if (!accepts.length) throw fail('Choose at least one kind of waste you accept.');
    out.accepts = JSON.stringify(accepts);
    out.capacity = number(b.capacity, 'how many kg you can take a day', 1, 100000);
  }
  return out;
}

module.exports = { HOUR, MAY_ORDER, fail, number, oneOf, quarterPrice, safeUntil, checkListing, checkAccount };
