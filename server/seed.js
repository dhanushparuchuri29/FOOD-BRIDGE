// Fills an empty database with sample kitchens, food and composters so the demo has something to show.
const { hashPassword } = require('./auth.js');
const { password } = require('./demo-accounts.json');
const { AREAS } = require('../public/data.js');

const KITCHENS = { restaurant: ['Restaurant', 'MG Road'], tiffin: ['Tiffin room', 'Indiranagar'], mess: ['College mess', 'Jayanagar'], bakery: ['Bakery', 'Indiranagar'], sweets: ['Sweet shop', 'MG Road'], caterer: ['Caterer', 'Koramangala'], market: ['Supermarket', 'Malleshwaram'], cafe: ['Café', 'Koramangala'] };
const COMPOSTERS = [
  ['yard', 'Community compost yard', 'Koramangala', 'Compost pit', ['Raw fruit & veg', 'Bread & bakery'], 120],
  ['worms', 'Worm farm', 'Malleshwaram', 'Vermicompost', ['Raw fruit & veg'], 40],
  ['biogas', 'Biogas plant', 'Indiranagar', 'Biogas', ['Cooked food', 'Raw fruit & veg', 'Bread & bakery', 'Meat & dairy'], 500],
];
// kitchen, name, category, type, menu price, portions, minutes left, veg, storage, photo, note
const FOOD = [
  ['restaurant', 'Vegetable biryani', 'Biryani', 'sell', 220, 18, 95, 1, 'hot', '1563379091339-03b21ab4a4f8', 'Long-grain rice with vegetables and fried onion. Cooked for lunch and kept hot.'],
  ['tiffin', 'Masala dosa with chutneys', 'South Indian', 'sell', 120, 9, 48, 1, 'room', '1668236543090-82eba5ee5976', 'Crisp dosa with potato filling, sambar and four chutneys.'],
  ['mess', 'Full meals plate', 'Thali', 'free', 90, 40, 130, 1, 'hot', '1546833999-b9f581a1996d', 'Paratha, two vegetable curries, pickle and curd. Left over from lunch service.'],
  ['bakery', 'Butter croissants', 'Bakery', 'sell', 140, 24, 260, 1, 'dry', '1555507036-ab1f4038808a', 'Baked this morning. Best warmed for a few minutes.'],
  ['restaurant', 'Paneer tikka', 'Curries', 'sell', 280, 7, 62, 1, 'hot', '1567188040759-fb8a883dc6d8', 'Grilled paneer with peppers and mint.'],
  ['tiffin', 'Idli with coconut chutney', 'South Indian', 'free', 60, 30, 75, 1, 'room', '1589301760014-d929f3979dbc', 'Soft steamed idli, three to a plate.'],
  ['sweets', 'Samosas', 'Snacks', 'sell', 40, 35, 105, 1, 'room', '1601050690597-df0568f70950', 'Potato and pea samosas with green chutney. Price is per plate of two.'],
  ['caterer', 'Butter chicken with rice', 'Curries', 'sell', 320, 14, 70, 0, 'hot', '1585937421612-70a008356fbe', 'Extra trays from a wedding lunch. Packed hot.'],
  ['restaurant', 'Pav bhaji', 'Snacks', 'sell', 160, 11, 84, 1, 'hot', '1606491956689-2ea866880c84', 'Buttered pav with thick vegetable bhaji.'],
  ['bakery', 'Country bread loaves', 'Bakery', 'free', 110, 16, 600, 1, 'dry', '1509440159596-0249088772ff', 'Yesterday’s bake. Good for toast for two more days.'],
  ['market', 'Mixed fruit box', 'Fruit & veg', 'sell', 240, 20, 480, 1, 'dry', '1610832958506-aa56368176cf', 'Ripe fruit that needs eating today or tomorrow.'],
  ['cafe', 'Salad bowls', 'Fruit & veg', 'sell', 200, 8, 55, 1, 'cold', '1540420773420-3366772f4999', 'Carrot, cucumber, radish and greens. Dressing on the side.'],
  ['restaurant', 'Fried chicken', 'Snacks', 'sell', 260, 10, 66, 0, 'hot', '1626082927389-6cd097cdc6ec', 'Three pieces to a box.'],
  ['bakery', 'Chocolate cake', 'Bakery', 'sell', 600, 3, 320, 1, 'cold', '1578985545062-69928b1d9587', 'Whole cake from a cancelled order. Serves eight.'],
  ['caterer', 'Vegetable trimmings, 5 kg', 'Animal feed', 'feed', 0, 6, 400, 1, null, '1606237906294-ae86d103d715', 'Leaves and peelings, sorted and free of plastic. Not for people.'],
  ['market', 'Bruised potatoes, 10 kg', 'Animal feed', 'feed', 0, 4, 900, 1, null, '1518977676601-b53f82aba655', 'Cook before feeding. Not for people.'],
  ['mess', 'Spoiled rice and curry', 'Food waste', 'compost', 0, 1, 1200, 1, null, '1587733761376-3f26fc81d17f', 'Past its safe time. Sorted, with no plastic. In two lidded buckets.', 'Cooked food', 14],
  ['market', 'Overripe fruit', 'Food waste', 'compost', 0, 1, 1400, 1, null, '1537541412475-47335a7c1f9d', 'Too soft and mouldy to feed to animals. Stickers removed.', 'Raw fruit & veg', 22],
];

function seed(db) {
  if (db.prepare('SELECT 1 FROM users LIMIT 1').get()) return;
  const now = Date.now(), hash = hashPassword(password), ids = {};
  const user = db.prepare('INSERT INTO users (email,password,role,name,org,phone,address,area,method,accepts,capacity,demo,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?)');
  const add = (key, role, name, org, area, method = null, accepts = null, capacity = null) => { ids[key] = Number(user.run(`${key}@demo.test`, hash, role, name, org, '555 0100', `Sample address, ${area}`, area, method, accepts && JSON.stringify(accepts), capacity, now).lastInsertRowid); };
  for (const [key, [org, area]] of Object.entries(KITCHENS)) add(key, 'kitchen', 'Demo kitchen', org, area);
  add('customer', 'customer', 'Demo customer', '', 'MG Road');
  add('shelter', 'shelter', 'Demo shelter', 'Cow shelter', 'Jayanagar');
  for (const [key, org, area, ...site] of COMPOSTERS) add(key, 'composter', 'Demo composter', org, area, ...site);
  const listing = db.prepare('INSERT INTO listings (user_id,name,cat,type,price,qty,veg,storage,img,about,waste,kg,cooked,created,ends,demo_mins,demo_qty) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  for (const [k, name, cat, type, price, qty, mins, veg, storage, img, about, waste = null, kg = null] of FOOD) listing.run(ids[k], name, cat, type, price, qty, veg, storage, img, about, waste, kg, storage ? now - 15 * 60e3 : null, now, now + mins * 60e3, mins, qty);
}

// Sample food would expire during a demo, so it is put back on the shelf when its time runs out.
function refreshDemo(db, now = Date.now()) {
  db.prepare(`UPDATE listings SET created = ?1, ends = ?1 + demo_mins * 60000, cooked = CASE WHEN cooked IS NULL THEN NULL ELSE ?1 - 900000 END, rescue = 0, removed = 0,
    qty = demo_qty + (SELECT COALESCE(SUM(i.qty), 0) FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.listing_id = listings.id AND o.status >= 0)
    WHERE demo_mins IS NOT NULL AND ends < ?1 + 600000`).run(now);
}

module.exports = { seed, refreshDemo, AREAS };
