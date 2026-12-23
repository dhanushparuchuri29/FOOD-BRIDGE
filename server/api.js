// Every action the website can ask for. Each handler gets { db, me, body, params } and returns plain data.
const { randomInt } = require('node:crypto');
const { AREAS, METHODS } = require('../public/data.js');
const { MAY_ORDER, fail, oneOf, number, quarterPrice, checkListing, checkAccount } = require('./rules.js');
const { hashPassword, samePassword, fingerprint, newToken } = require('./auth.js');

const WEEK = 7 * 24 * 3600e3;
const need = (me, ...roles) => {
  if (!me) throw fail('Log in first.', 401);
  if (roles.length && !roles.includes(me.role)) throw fail(`Only a ${roles.join(' or ')} account can do this.`, 403);
};
const transaction = (db, work) => {
  db.exec('BEGIN IMMEDIATE');
  try { const out = work(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
};
const publicUser = (u) => u && { id: u.id, role: u.role, name: u.name, org: u.org, email: u.email, area: u.area, address: u.address, listed: !!u.listed };
// Cancelled orders (status -1) give their portions back.
const TAKEN = '(SELECT COALESCE(SUM(i.qty), 0) FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.listing_id = l.id AND o.status >= 0)';

const startSession = (db, userId) => {
  const token = newToken();
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(fingerprint(token), userId, Date.now() + WEEK);
  return token;
};

const failures = new Map(); // email -> times of recent wrong passwords
const recentFailures = (email) => (failures.get(email) || []).filter((t) => t > Date.now() - 10 * 60e3);
const decoy = hashPassword('no such account');

function listOrders(db, me) {
  const rows = db.prepare(`SELECT o.*, k.org AS kitchen, k.address AS kitchen_address, k.phone AS kitchen_phone, u.name AS customer, u.org AS customer_org, u.phone, u.address, u.area
    FROM orders o JOIN users k ON k.id = o.kitchen_id JOIN users u ON u.id = o.user_id WHERE o.user_id = ?1 OR o.kitchen_id = ?1 ORDER BY o.id DESC LIMIT 100`).all(me.id);
  const items = db.prepare('SELECT i.qty AS q, i.pay, i.price, l.name, l.img, l.type, l.kg FROM order_items i JOIN listings l ON l.id = i.listing_id WHERE i.order_id = ?');
  return rows.map((o) => {
    const mine = o.user_id === me.id, delivery = o.how === 'Delivery';
    const base = { id: o.id, mine, how: o.how, pay: o.pay, status: o.status, created: o.created, kitchen: o.kitchen, items: items.all(o.id) };
    // Each side only sees the contact details it needs, and only the customer sees the handover code.
    return mine ? { ...base, code: o.code, contact: delivery ? o.address : o.kitchen_address, phone: o.kitchen_phone }
      : { ...base, customer: o.customer_org || o.customer, contact: delivery ? `${o.address}, ${o.area}` : '', phone: o.phone };
  });
}

module.exports = {
  'GET /api/state': ({ db, me }) => {
    const now = Date.now();
    const listings = db.prepare(`SELECT l.*, u.org AS by, u.area, t.org AS toName, ${TAKEN} AS taken FROM listings l JOIN users u ON u.id = l.user_id LEFT JOIN users t ON t.id = l.to_user WHERE l.removed = 0 AND l.ends > ? ORDER BY l.id DESC`).all(now);
    const spot = (area, id) => { const [x, y] = AREAS[area]; return { x: x + ((id * 7) % 11 - 5) / 10, y: y + ((id * 5) % 11 - 5) / 10 }; };
    return {
      me: publicUser(me),
      listings: listings.map((l) => ({ id: String(l.id), name: l.name, about: l.about, by: l.by, cat: l.cat, type: l.type, waste: l.waste, kg: l.kg, toName: l.toName || '', forMe: !l.to_user || l.to_user === me?.id, price: l.price, pay: l.type === 'sell' ? quarterPrice(l.price) : 0, qty: l.qty, left: Math.max(0, l.qty - l.taken), veg: l.veg, storage: l.storage, cooked: l.cooked, ends: l.ends, total: l.ends - l.created, img: l.img, rescue: !!l.rescue, own: l.user_id === me?.id, sample: l.demo_mins !== null, ...spot(l.area, l.user_id) })),
      composters: db.prepare("SELECT * FROM users WHERE role = 'composter' AND (listed = 1 OR id = ?)").all(me?.id ?? 0)
        .map((c) => ({ id: String(c.id), name: c.org, method: c.method, accepts: JSON.parse(c.accepts), kg: c.capacity, img: METHODS[c.method], listed: !!c.listed, own: c.id === me?.id, sample: !!c.demo, ...spot(c.area, c.id) })),
    };
  },

  // ---------- Accounts ----------
  'POST /api/register': ({ db, body }) => {
    const a = checkAccount(body);
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(a.email)) throw fail('That email already has an account. Log in instead.', 409);
    const id = db.prepare('INSERT INTO users (email,password,role,name,org,phone,address,area,method,accepts,capacity,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(a.email, hashPassword(a.password), a.role, a.name, a.org, a.phone, a.address, a.area, a.method, a.accepts, a.capacity, Date.now()).lastInsertRowid;
    return { role: a.role, token: startSession(db, id) };
  },
  'POST /api/login': ({ db, body }) => {
    const email = String(body.email || '').trim().toLowerCase(), password = String(body.password || '').slice(0, 200);
    const recent = recentFailures(email);
    if (recent.length >= 8) throw fail('Too many wrong passwords. Try again in 10 minutes.', 429);
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    // A missing account still does the same work, so timing does not reveal which emails exist.
    if (!samePassword(password, user ? user.password : decoy) || !user) {
      if (failures.size > 5000) failures.clear();
      failures.set(email, [...recent, Date.now()]);
      throw fail('Wrong email or password.', 401);
    }
    failures.delete(email);
    return { role: user.role, token: startSession(db, user.id) };
  },
  'POST /api/logout': ({ db, token }) => {
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(fingerprint(token));
    return { token: '' };
  },
  'POST /api/site': ({ db, me, body }) => {
    need(me, 'composter');
    db.prepare('UPDATE users SET listed = ? WHERE id = ?').run(body.listed ? 1 : 0, me.id);
    return {};
  },

  // ---------- Food ----------
  'POST /api/listings': ({ db, me, body }) => {
    need(me, 'kitchen');
    const l = checkListing(body);
    let to = null;
    if (l.type === 'compost' && body.to) {
      const site = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'composter' AND listed = 1").get(Number(body.to) || 0);
      if (!site || !JSON.parse(site.accepts).includes(l.waste)) throw fail('That composter doesn’t accept this kind of waste.');
      to = site.id;
    }
    const id = db.prepare('INSERT INTO listings (user_id,to_user,name,about,cat,type,waste,kg,qty,price,veg,storage,cooked,created,ends,img) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(me.id, to, l.name, l.about, l.cat, l.type, l.waste, l.kg, l.qty, l.price, l.veg, l.storage, l.cooked, l.created, l.ends, l.img).lastInsertRowid;
    return { id: String(id), ends: l.ends };
  },
  'POST /api/listings/:id/rescue': ({ db, me, params }) => {
    need(me, 'kitchen');
    if (!db.prepare('UPDATE listings SET rescue = 1 WHERE id = ? AND user_id = ?').run(params.id, me.id).changes) throw fail('Listing not found.', 404);
    return {};
  },
  'POST /api/listings/:id/remove': ({ db, me, params }) => {
    need(me, 'kitchen');
    if (!db.prepare('UPDATE listings SET removed = 1 WHERE id = ? AND user_id = ?').run(params.id, me.id).changes) throw fail('Listing not found.', 404);
    return {};
  },

  // ---------- Orders ----------
  'GET /api/orders': ({ db, me }) => { need(me); return { orders: listOrders(db, me) }; },
  'POST /api/orders': ({ db, me, body }) => {
    need(me);
    if (!MAY_ORDER[me.role].length) throw fail('Kitchen accounts share food. Log in as a customer to order.', 403);
    const how = oneOf(body.how, ['Delivery', 'Pick up'], 'how you’ll get it'), pay = oneOf(body.pay, ['UPI', 'Cash'], 'how you’ll pay');
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 40) throw fail('Your cart is empty.');
    // One transaction, so two people can never buy the same last portion.
    return transaction(db, () => {
      const find = db.prepare(`SELECT l.*, ${TAKEN} AS taken FROM listings l WHERE l.id = ? AND l.removed = 0 AND l.ends > ?`);
      const byKitchen = new Map(), seen = new Set();
      for (const item of body.items) {
        const l = find.get(Number(item?.id) || 0, Date.now()), q = number(item?.q, 'portions', 1, 500);
        if (!l || seen.has(l.id)) throw fail('Something in your cart is no longer available. Check it and try again.', 409);
        seen.add(l.id);
        if (!MAY_ORDER[me.role].includes(l.type)) throw fail({ feed: 'Only an animal shelter account can collect animal feed.', compost: 'Only a composter account can collect food waste.' }[l.type] || 'Meals are for customer accounts.', 403);
        if (l.to_user && l.to_user !== me.id) throw fail(`${l.name} is reserved for another composter.`, 403);
        if (l.qty - l.taken < q) throw fail(l.qty > l.taken ? `Only ${l.qty - l.taken} left of ${l.name}.` : `${l.name} has just sold out.`, 409);
        byKitchen.set(l.user_id, [...(byKitchen.get(l.user_id) || []), { l, q }]);
      }
      const order = db.prepare('INSERT INTO orders (user_id,kitchen_id,how,pay,code,created) VALUES (?,?,?,?,?,?)');
      const line = db.prepare('INSERT INTO order_items VALUES (?,?,?,?,?)');
      for (const [kitchen, rows] of byKitchen) {
        const id = order.run(me.id, kitchen, how, pay, String(randomInt(1000, 10000)), Date.now()).lastInsertRowid;
        for (const { l, q } of rows) line.run(id, l.id, q, l.type === 'sell' ? quarterPrice(l.price) : 0, l.price);
      }
      return { orders: byKitchen.size };
    });
  },
  'POST /api/orders/:id/next': ({ db, me, params, body }) => {
    need(me, 'kitchen');
    const o = db.prepare('SELECT * FROM orders WHERE id = ? AND kitchen_id = ?').get(params.id, me.id);
    if (!o) throw fail('Order not found.', 404);
    if (o.status < 0 || o.status > 2) throw fail('This order is already closed.', 409);
    if (body.from !== o.status) throw fail('This order was already updated.', 409);
    if (o.status === 2) {
      if (o.tries >= 10) throw fail('Too many wrong codes. Cancel this order and ask the customer to order again.', 429);
      if (String(body.code || '') !== o.code) {
        db.prepare('UPDATE orders SET tries = tries + 1 WHERE id = ?').run(o.id);
        throw fail('That code is not right. Ask the customer for the 4 digits on their order.');
      }
    }
    db.prepare('UPDATE orders SET status = status + 1, done = ? WHERE id = ?').run(o.status === 2 ? Date.now() : null, o.id);
    return {};
  },
  'POST /api/orders/:id/cancel': ({ db, me, params }) => {
    need(me);
    // Customers can cancel until the food is packed. Kitchens can cancel until it is handed over.
    const done = db.prepare('UPDATE orders SET status = -1 WHERE id = ?1 AND ((user_id = ?2 AND status = 0) OR (kitchen_id = ?2 AND status BETWEEN 0 AND 2))').run(params.id, me.id).changes;
    if (!done) throw fail('This order can’t be cancelled now.', 409);
    return {};
  },

  'GET /api/leaderboard': ({ db }) => {
    const d = new Date(Date.now() + 5.5 * 3600e3); // month boundaries in Indian time
    const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - 5.5 * 3600e3;
    return { rows: db.prepare("SELECT u.org AS name, SUM(i.qty) AS meals FROM orders o JOIN order_items i ON i.order_id = o.id JOIN listings l ON l.id = i.listing_id JOIN users u ON u.id = o.kitchen_id WHERE o.status = 3 AND o.done >= ? AND l.type IN ('sell','free') GROUP BY u.id ORDER BY meals DESC, name LIMIT 20").all(start) };
  },
};
