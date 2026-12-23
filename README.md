# FoodBridge

![foodbridge: good food shouldn't end up in the bin](docs/cover.png)

FoodBridge is a college mini project about food waste. Kitchens post the food they have left, and the app sends it to the best place: people, animals or compost.

## Where the food goes

| Route | Who can order it | Suggested when |
|---|---|---|
| Free | Customers | Less than 2 safe hours left, or 40 or more portions |
| Quarter price | Customers | Fresh, with time left to sell |
| Animal feed | Animal shelters | Not fit for people, but safe for animals |
| Compost | Composters | Spoiled, or past its safe time |

These are simple rules, not a trained AI model.

## Features

- Accounts for customers, kitchens, animal shelters and composters
- Search, filters, distance by area, live countdowns and a home page that slides through every meal available
- Orders with real status: confirmed, packed, on the way or ready, handed over
- A 4-digit handover code, so an order is only closed when the customer has the food
- Composter registration, with a public list filtered by the waste each site accepts
- A monthly board counted from meals actually handed over

## Food-safety rules

The server checks these on every post. The website cannot skip them.

- Food for people is only offered for a limited time after cooking: 2 hours at room temperature, 4 hours kept hot, 24 hours in the fridge, 72 hours for dry or baked food.
- Food with less than 30 safe minutes left is refused.
- Spoiled food can only be composted, and meat never goes to cattle shelters.

These are cautious limits chosen for this project. A real service must confirm them with a food-safety expert.

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer. There is nothing else to install.

```
npm start
```

Then open http://localhost:4173. On Windows you can double-click `start.bat` instead.

| Command | What it does |
|---|---|
| `npm test` | Runs the 17 automated tests |
| `npm run wifi` | Also lets phones on the same Wi-Fi open the site |

The first run creates `data/foodbridge.db` with sample food. The sample logins are in [`server/demo-accounts.json`](server/demo-accounts.json). They are public, so never use them on a real website.

## Built with

HTML, CSS and JavaScript on the front end, and Node.js with SQLite on the back end. No frameworks or packages.

| File | What it does |
|---|---|
| `public/` | The website |
| `server/index.js` | Web server and login cookies |
| `server/api.js` | Accounts, food and orders |
| `server/rules.js` | Food-safety and routing rules |
| `server/auth.js` | Password hashing and sessions |
| `server/db.js` | Database tables |
| `server/seed.js` | Sample data |
| `test/` | Automated tests |

### Database

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : "logs in with"
  USERS ||--o{ LISTINGS : posts
  USERS ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_ITEMS : contains
  LISTINGS ||--o{ ORDER_ITEMS : "is ordered in"
```

### Security

- Passwords are salted and hashed with scrypt. Session tokens are stored only as hashes.
- Login cookies can't be read by scripts, and requests from other websites are refused.
- Repeated wrong passwords are blocked for 10 minutes.
- Orders run in a database transaction, so two people can't buy the same last portion.

## Future scope

- Online UPI payments (today the customer pays the kitchen at handover)
- Volunteer delivery and alerts
- Checking the documents of kitchens, shelters and composters
- Certificates and company reports
- Predicting surplus food with machine learning

## Screenshots

![Home page](docs/screenshot-home.png)

![Decompose page](docs/screenshot-decompose.png)

## Credits

Photos are from [Unsplash](https://unsplash.com). The home page style is inspired by the free "Seoul" design on [MotionSites](https://motionsites.ai/design/seoul-street-menu). Built with help from Claude Code.
