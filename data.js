// Sample data. Replace LISTINGS with a call to your API when the backend is ready.
// x / y are kilometres on a simple grid, so distance changes with the chosen area.
const AREAS = { 'MG Road': [0, 0], 'Indiranagar': [4, .5], 'Koramangala': [2, -4.5], 'Jayanagar': [-2, -5], 'Malleshwaram': [-3, 4] };

const CATS = [
  ['Biryani', '1563379091339-03b21ab4a4f8'], ['South Indian', '1668236543090-82eba5ee5976'], ['Thali', '1546833999-b9f581a1996d'],
  ['Curries', '1585937421612-70a008356fbe'], ['Bakery', '1555507036-ab1f4038808a'], ['Snacks', '1601050690597-df0568f70950'],
  ['Fruit & veg', '1610832958506-aa56368176cf'], ['Animal feed', '1663056402220-957c7a78e244'],
];

// type: sell (a quarter of the menu price), free, feed (animals only), compost (unfit for people and animals; kg, one pick-up)
const LISTINGS = [
  { id: 's1', name: 'Vegetable biryani', by: 'Restaurant', cat: 'Biryani', type: 'sell', price: 220, qty: 18, mins: 95, veg: 1, x: 1, y: .6, img: '1563379091339-03b21ab4a4f8', about: 'Long-grain rice with vegetables and fried onion. Cooked for lunch and kept hot.' },
  { id: 's2', name: 'Masala dosa with chutneys', by: 'Tiffin room', cat: 'South Indian', type: 'sell', price: 120, qty: 9, mins: 38, veg: 1, x: 2.4, y: -.8, img: '1668236543090-82eba5ee5976', about: 'Crisp dosa with potato filling, sambar and four chutneys.' },
  { id: 's3', name: 'Full meals plate', by: 'College mess', cat: 'Thali', type: 'free', price: 90, qty: 40, mins: 130, veg: 1, x: -1.1, y: -2, img: '1546833999-b9f581a1996d', about: 'Paratha, two vegetable curries, pickle and curd. Left over from lunch service.' },
  { id: 's4', name: 'Butter croissants', by: 'Bakery', cat: 'Bakery', type: 'sell', price: 140, qty: 24, mins: 260, veg: 1, x: 3.3, y: 1, img: '1555507036-ab1f4038808a', about: 'Baked this morning. Best warmed for a few minutes.' },
  { id: 's5', name: 'Paneer tikka', by: 'Restaurant', cat: 'Curries', type: 'sell', price: 280, qty: 7, mins: 52, veg: 1, x: 1.6, y: -3, img: '1567188040759-fb8a883dc6d8', about: 'Grilled paneer with peppers and mint.' },
  { id: 's6', name: 'Idli with coconut chutney', by: 'Tiffin room', cat: 'South Indian', type: 'free', price: 60, qty: 30, mins: 75, veg: 1, x: -2.2, y: 2.4, img: '1589301760014-d929f3979dbc', about: 'Soft steamed idli, three to a plate.' },
  { id: 's7', name: 'Samosas', by: 'Sweet shop', cat: 'Snacks', type: 'sell', price: 40, qty: 35, mins: 110, veg: 1, x: .5, y: 1.7, img: '1601050690597-df0568f70950', about: 'Potato and pea samosas with green chutney. Price is per plate of two.' },
  { id: 's8', name: 'Butter chicken with rice', by: 'Caterer', cat: 'Curries', type: 'sell', price: 320, qty: 14, mins: 66, veg: 0, x: 4.4, y: -1.2, img: '1585937421612-70a008356fbe', about: 'Extra trays from a wedding lunch. Packed hot.' },
  { id: 's9', name: 'Pav bhaji', by: 'Restaurant', cat: 'Snacks', type: 'sell', price: 160, qty: 11, mins: 84, veg: 1, x: -1.7, y: -4.2, img: '1606491956689-2ea866880c84', about: 'Buttered pav with thick vegetable bhaji.' },
  { id: 's10', name: 'Country bread loaves', by: 'Bakery', cat: 'Bakery', type: 'free', price: 110, qty: 16, mins: 600, veg: 1, x: 2.1, y: -4, img: '1509440159596-0249088772ff', about: 'Yesterday’s bake. Good for toast for two more days.' },
  { id: 's11', name: 'Mixed fruit box', by: 'Supermarket', cat: 'Fruit & veg', type: 'sell', price: 240, qty: 20, mins: 480, veg: 1, x: -3.4, y: 3.2, img: '1610832958506-aa56368176cf', about: 'Ripe fruit that needs eating today or tomorrow.' },
  { id: 's12', name: 'Salad bowls', by: 'Café', cat: 'Fruit & veg', type: 'sell', price: 200, qty: 8, mins: 44, veg: 1, x: 3.8, y: .2, img: '1540420773420-3366772f4999', about: 'Carrot, cucumber, radish and greens. Dressing on the side.' },
  { id: 's13', name: 'Fried chicken', by: 'Restaurant', cat: 'Snacks', type: 'sell', price: 260, qty: 10, mins: 58, veg: 0, x: .4, y: -1.4, img: '1626082927389-6cd097cdc6ec', about: 'Three pieces to a box.' },
  { id: 's14', name: 'Chocolate cake', by: 'Bakery', cat: 'Bakery', type: 'sell', price: 600, qty: 3, mins: 320, veg: 1, x: 1.9, y: 2.2, img: '1578985545062-69928b1d9587', about: 'Whole cake from a cancelled order. Serves eight.' },
  { id: 's15', name: 'Vegetable trimmings, 5 kg', by: 'Caterer', cat: 'Animal feed', type: 'feed', price: 0, qty: 6, mins: 400, veg: 1, x: -.8, y: -3.4, img: '1606237906294-ae86d103d715', about: 'Leaves and peelings, sorted and free of plastic. Not for people.' },
  { id: 's16', name: 'Bruised potatoes, 10 kg', by: 'Supermarket', cat: 'Animal feed', type: 'feed', price: 0, qty: 4, mins: 900, veg: 1, x: 2.9, y: 3, img: '1518977676601-b53f82aba655', about: 'Cook before feeding. Not for people.' },
  { id: 's17', name: 'Spoiled rice and curry', by: 'College mess', cat: 'Food waste', type: 'compost', waste: 'Cooked food', price: 0, qty: 1, kg: 14, mins: 1200, veg: 1, x: -1.1, y: -2, img: '1587733761376-3f26fc81d17f', about: 'Past its safe time. Sorted, with no plastic. In two lidded buckets.' },
  { id: 's18', name: 'Overripe fruit', by: 'Supermarket', cat: 'Food waste', type: 'compost', waste: 'Raw fruit & veg', price: 0, qty: 1, kg: 22, mins: 1400, veg: 1, x: 2.9, y: 3, img: '1537541412475-47335a7c1f9d', about: 'Too soft and mouldy to feed to animals. Stickers removed.' },
];

// Decomposition: what composters can accept, and sample sites. People who register as a composter are added to this list.
const WASTE = ['Cooked food', 'Raw fruit & veg', 'Bread & bakery', 'Meat & dairy'];
const COMPOSTERS = [
  { id: 'c1', name: 'Community compost yard', method: 'Compost pit', accepts: ['Raw fruit & veg', 'Bread & bakery'], kg: 120, x: 1.8, y: -3.6, img: '1716903282677-3a1b5c936b41' },
  { id: 'c2', name: 'Worm farm', method: 'Vermicompost', accepts: ['Raw fruit & veg'], kg: 40, x: -2.6, y: 3.1, img: '1492496913980-501348b61469' },
  { id: 'c3', name: 'Biogas plant', method: 'Biogas', accepts: ['Cooked food', 'Raw fruit & veg', 'Bread & bakery', 'Meat & dairy'], kg: 500, x: 4.8, y: 2.2, img: '1587733761376-3f26fc81d17f' },
];
