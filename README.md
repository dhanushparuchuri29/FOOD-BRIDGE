# FoodBridge

![FoodBridge: good food shouldn't end up in the bin](docs/cover.png)

FoodBridge is a college project about food waste. Kitchens post the food they have left, and the app suggests the best place for it: people, animals or compost.

> **Status:** a working front-end prototype. Listings are sample data, and everything you do is saved only in your own browser.

## Where the food goes

| Route | Who it's for | Suggested when |
|---|---|---|
| Free | NGOs and people in need | Less than 2 hours left, or 40 or more portions |
| Quarter price | Students, workers and low-income families | Fresh, with time left to sell |
| Animal feed | Animal shelters | Not fit for people, but safe for animals |
| Compost | Compost yards, worm farms and biogas plants | Spoiled |

These are simple rules, not a trained AI model. Food marked as spoiled can only be sent to compost.

## Features

- Search, categories, filters, distance by area and live countdowns
- Cart with delivery or pick-up, and a simulated order tracker
- A form for kitchens to post food, with a live preview and your own photo
- Composter registration, with a public list filtered by the waste each site accepts
- Works on phones and desktops, and respects the reduced-motion setting

## Run it

Download the project and open `index.html`. You need an internet connection for the photos and fonts.

To run it on a local server instead:

```
python -m http.server 4173
```

Then open http://localhost:4173.

## Built with

HTML, CSS and JavaScript, with no framework.

| File | What it does |
|---|---|
| `index.html`, `orders.html`, `kitchen.html`, `compost.html`, `leaderboard.html`, `register.html`, `login.html` | The pages |
| `app.js` | All behaviour: listings, cart, orders, posting and composters |
| `data.js` | Sample data |
| `styles.css` | The design |

## Not built yet

- Shared database and real accounts (login is not connected)
- UPI payments (no money is taken)
- Volunteer alerts and partner verification
- Certificates and company reports
- Food-safety checks

## Screenshots

![Home page](docs/screenshot-home.png)

![Decompose page](docs/screenshot-decompose.png)

## Credits

Photos are from [Unsplash](https://unsplash.com). The home page style is inspired by the free "Seoul" design on [MotionSites](https://motionsites.ai/design/seoul-street-menu). Built with help from Claude Code.
