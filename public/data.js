// Shared by the website and the server, so both use the same areas, categories and safety limits.
// Areas are kilometres on a simple grid centred on MG Road.
const AREAS = { 'MG Road': [0, 0], 'Indiranagar': [4, .5], 'Koramangala': [2, -4.5], 'Jayanagar': [-2, -5], 'Malleshwaram': [-3, 4] };

const CATS = [
  ['Biryani', '1563379091339-03b21ab4a4f8'], ['South Indian', '1668236543090-82eba5ee5976'], ['Thali', '1546833999-b9f581a1996d'],
  ['Curries', '1585937421612-70a008356fbe'], ['Bakery', '1555507036-ab1f4038808a'], ['Snacks', '1601050690597-df0568f70950'],
  ['Fruit & veg', '1610832958506-aa56368176cf'], ['Animal feed', '1663056402220-957c7a78e244'],
];

// Photos a kitchen can pick from when posting.
const PICS = ['1563379091339-03b21ab4a4f8', '1668236543090-82eba5ee5976', '1546833999-b9f581a1996d', '1555507036-ab1f4038808a', '1567188040759-fb8a883dc6d8', '1589301760014-d929f3979dbc', '1601050690597-df0568f70950', '1585937421612-70a008356fbe', '1606491956689-2ea866880c84', '1509440159596-0249088772ff', '1610832958506-aa56368176cf', '1540420773420-3366772f4999', '1626082927389-6cd097cdc6ec', '1578985545062-69928b1d9587', '1587733761376-3f26fc81d17f'];

// Decomposition: the kinds of waste and the methods a composter can offer.
const WASTE = ['Cooked food', 'Raw fruit & veg', 'Bread & bakery', 'Meat & dairy'];
const METHODS = { 'Compost pit': '1716903282677-3a1b5c936b41', 'Vermicompost': '1492496913980-501348b61469', 'Biogas': '1587733761376-3f26fc81d17f' };

// Food safety: how many hours after cooking food may still be offered to people.
// These are cautious project limits. A real service must confirm them with a food-safety expert.
const STORAGE = {
  room: { label: 'Room temperature', hours: 2 },
  hot: { label: 'Kept hot, above 60°C', hours: 4 },
  cold: { label: 'In the fridge, below 5°C', hours: 24 },
  dry: { label: 'Dry, baked or whole fruit', hours: 72 },
};

if (typeof module !== 'undefined') module.exports = { AREAS, CATS, PICS, WASTE, METHODS, STORAGE };
