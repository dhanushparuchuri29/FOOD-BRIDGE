// Opens the SQLite database and creates the tables.
const { DatabaseSync } = require('node:sqlite');
const { mkdirSync } = require('node:fs');
const path = require('node:path');

module.exports = function openDb(file) {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('kitchen','customer','shelter','composter')),
      name TEXT NOT NULL, org TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL, area TEXT NOT NULL,
      method TEXT, accepts TEXT, capacity INTEGER, listed INTEGER NOT NULL DEFAULT 1,
      demo INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS listings (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), to_user INTEGER REFERENCES users(id),
      name TEXT NOT NULL, about TEXT NOT NULL, cat TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('sell','free','feed','compost')),
      waste TEXT, kg INTEGER, qty INTEGER NOT NULL CHECK (qty > 0), price INTEGER NOT NULL, veg INTEGER NOT NULL,
      storage TEXT, cooked INTEGER, created INTEGER NOT NULL, ends INTEGER NOT NULL,
      img TEXT NOT NULL, rescue INTEGER NOT NULL DEFAULT 0, removed INTEGER NOT NULL DEFAULT 0,
      demo_mins INTEGER, demo_qty INTEGER);
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), kitchen_id INTEGER NOT NULL REFERENCES users(id),
      how TEXT NOT NULL CHECK (how IN ('Delivery','Pick up')), pay TEXT NOT NULL CHECK (pay IN ('UPI','Cash')),
      status INTEGER NOT NULL DEFAULT 0 CHECK (status BETWEEN -1 AND 3), -- -1 cancelled, 0 confirmed, 1 packed, 2 on the way or ready, 3 handed over
      code TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, done INTEGER);
    CREATE TABLE IF NOT EXISTS order_items (
      order_id INTEGER NOT NULL REFERENCES orders(id), listing_id INTEGER NOT NULL REFERENCES listings(id),
      qty INTEGER NOT NULL CHECK (qty > 0), pay INTEGER NOT NULL, price INTEGER NOT NULL, PRIMARY KEY (order_id, listing_id));
    CREATE INDEX IF NOT EXISTS items_by_listing ON order_items(listing_id);
  `);
  return db;
};
