#!/usr/bin/env node
/*
 * Builds data.js from the per-entry JSON files under data/.
 *
 *   node scripts/build-data.js          # write data.js
 *   node scripts/build-data.js --check  # fail if data.js is out of date
 *
 * The build is deterministic: data/entries.order.json fixes the editorial order,
 * so a one-entry change produces a one-entry diff.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const ENTRY_DIR = path.join(DATA_DIR, "entries");
const OUT_FILE = path.join(ROOT, "data.js");

const CATEGORY_ORDER = ["Vitamin", "Mineral", "Other", "Herb", "Topic"];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function slugify(value) {
  return String(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['\u2019\u2018]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function readEntryOrder() {
  const file = path.join(DATA_DIR, "entries.order.json");
  if (!fs.existsSync(file)) return null;
  const order = readJson(file);
  if (!Array.isArray(order) || order.some(name => typeof name !== "string")) {
    throw new Error("data/entries.order.json must be an array of entry names");
  }
  if (new Set(order).size !== order.length) {
    throw new Error("data/entries.order.json contains duplicate names");
  }
  return order;
}

function readEntries() {
  if (!fs.existsSync(ENTRY_DIR)) {
    throw new Error("Missing data/entries directory");
  }

  const files = fs.readdirSync(ENTRY_DIR).filter((file) => file.endsWith(".json"));
  const entries = [];

  for (const file of files) {
    const entry = readJson(path.join(ENTRY_DIR, file));
    const name = entry && entry.name && entry.name.en;
    if (!name) {
      throw new Error(`${file}: missing name.en`);
    }
    const expected = `${slugify(name)}.json`;
    if (file !== expected) {
      throw new Error(`${file}: filename should be ${expected}`);
    }
    entries.push({ file, name, entry });
  }

  const order = readEntryOrder();
  if (order) {
    const present = new Set(entries.map(item => item.name));
    const missing = order.filter(name => !present.has(name));
    const extra = entries.map(item => item.name).filter(name => !order.includes(name));
    if (missing.length) throw new Error(`data/entries.order.json lists missing entries: ${missing.join(", ")}`);
    if (extra.length) throw new Error(`data/entries.order.json is missing entries: ${extra.join(", ")}`);
    const rank = new Map(order.map((name, index) => [name, index]));
    entries.sort((a, b) => rank.get(a.name) - rank.get(b.name));
  } else {
    entries.sort((a, b) => {
      const ca = CATEGORY_ORDER.indexOf(a.entry.category);
      const cb = CATEGORY_ORDER.indexOf(b.entry.category);
      if (ca !== cb) return (ca === -1 ? 99 : ca) - (cb === -1 ? 99 : cb);
      return a.name.localeCompare(b.name, "en");
    });
  }

  const map = {};
  for (const { file, name, entry } of entries) {
    if (Object.prototype.hasOwnProperty.call(map, name)) {
      throw new Error(`${file}: duplicate entry name "${name}"`);
    }
    map[name] = entry;
  }
  return map;
}

function buildData() {
  const meta = readJson(path.join(DATA_DIR, "meta.json"));
  const sourceRegistry = readJson(path.join(DATA_DIR, "source-registry.json"));
  const entries = readEntries();
  return { meta, sourceRegistry, entries };
}

function render(data) {
  return (
    "/* Generated from data/ by scripts/build-data.js — do not edit by hand. */\n" +
    `window.NG_DATA = ${JSON.stringify(data, null, 1)};\n`
  );
}

function main() {
  const check = process.argv.includes("--check");
  const data = buildData();
  const output = render(data);

  if (check) {
    const current = fs.existsSync(OUT_FILE) ? fs.readFileSync(OUT_FILE, "utf8") : "";
    if (current !== output) {
      console.error("data.js is out of date. Run: node scripts/build-data.js");
      process.exit(1);
    }
    console.log("data.js is up to date.");
    return;
  }

  fs.writeFileSync(OUT_FILE, output);
  console.log(`Wrote ${path.relative(ROOT, OUT_FILE)} (${Object.keys(data.entries).length} entries).`);
}

if (require.main === module) {
  main();
}

module.exports = { buildData, render, slugify };
