#!/usr/bin/env node
/*
 * Validates the source data under data/ before it is built into data.js.
 *
 *   node scripts/validate-data.js
 *
 * Checks required fields per category, the severity enum, URL syntax, ISO
 * access dates, source-registry references, and DRI/UL table shape. Exits 1
 * with a readable list of problems when anything is wrong.
 */
"use strict";

const { buildData, slugify } = require("./build-data");

const CATEGORIES = ["Vitamin", "Mineral", "Other", "Herb", "Topic"];
const SEVERITIES = ["info", "moderate", "high"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const errors = [];

function fail(path, message) {
  errors.push(`${path}: ${message}`);
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function checkDate(value, path) {
  if (typeof value !== "string" || !DATE_RE.test(value)) {
    fail(path, "must be an ISO date (YYYY-MM-DD)");
    return;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    fail(path, `is not a real calendar date: ${value}`);
  }
}

function checkUrl(value, path) {
  if (!isText(value)) {
    fail(path, "must be a non-empty URL");
    return;
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    fail(path, `is not a valid URL: ${value}`);
    return;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    fail(path, `must use http or https: ${value}`);
  }
}

function checkBilingual(value, path, { nullable = false, required = true, allowEmpty = false } = {}) {
  if (value === null || value === undefined) {
    if (required && !nullable) fail(path, "is required");
    return;
  }
  if (!isObject(value)) {
    fail(path, "must be an object with en and ar strings");
    return;
  }
  for (const lang of ["en", "ar"]) {
    const text = value[lang];
    if (typeof text !== "string") {
      fail(`${path}.${lang}`, "must be a string");
    } else if (!allowEmpty && !isText(text)) {
      fail(`${path}.${lang}`, "must be a non-empty string");
    }
  }
}

function checkStringArray(value, path) {
  if (!Array.isArray(value)) {
    fail(path, "must be an array");
    return;
  }
  value.forEach((item, index) => {
    if (typeof item !== "string") fail(`${path}[${index}]`, "must be a string");
  });
}

function checkBilingualList(value, path) {
  if (!Array.isArray(value)) {
    fail(path, "must be an array");
    return;
  }
  value.forEach((item, index) => checkBilingual(item, `${path}[${index}]`));
}

function checkSource(value, path) {
  if (!isObject(value)) {
    fail(path, "must be an object");
    return;
  }
  if (!isText(value.label)) fail(`${path}.label`, "must be a non-empty string");
  checkUrl(value.url, `${path}.url`);
  checkDate(value.accessed, `${path}.accessed`);
  if (value.publisher !== undefined && !isText(value.publisher)) {
    fail(`${path}.publisher`, "must be a non-empty string when present");
  }
}

function checkTable(value, path) {
  if (value === null || value === undefined) return;
  if (!isObject(value)) {
    fail(path, "must be an object or null");
    return;
  }
  if (!isObject(value.headers)) {
    fail(`${path}.headers`, "must be an object");
    return;
  }
  for (const col of ["age", "male", "female"]) {
    checkBilingual(value.headers[col], `${path}.headers.${col}`);
  }
  for (const col of ["pregnancy", "lactation"]) {
    if (value.headers[col] !== undefined) {
      checkBilingual(value.headers[col], `${path}.headers.${col}`);
    }
  }
  if (!Array.isArray(value.rows) || value.rows.length === 0) {
    fail(`${path}.rows`, "must be a non-empty array");
    return;
  }
  value.rows.forEach((row, index) => {
    const rowPath = `${path}.rows[${index}]`;
    if (!isObject(row)) {
      fail(rowPath, "must be an object");
      return;
    }
    for (const col of ["age", "male", "female"]) {
      checkBilingual(row[col], `${rowPath}.${col}`, { allowEmpty: true });
    }
    for (const col of ["pregnancy", "lactation"]) {
      if (row[col] !== undefined) {
        checkBilingual(row[col], `${rowPath}.${col}`, { allowEmpty: true });
      }
    }
  });
  if (value.note !== undefined) checkBilingual(value.note, `${path}.note`);
  if (value.source !== undefined) checkSource(value.source, `${path}.source`);
}

function validateMeta(meta) {
  if (!isObject(meta)) {
    fail("meta", "must be an object");
    return;
  }
  checkBilingual(meta.title, "meta.title");
  checkDate(meta.accessed, "meta.accessed");
  checkDate(meta.nextReview, "meta.nextReview");
  for (const key of ["reviewPolicy", "disclaimer", "sourceNote", "conflictNote"]) {
    checkBilingual(meta[key], `meta.${key}`);
  }
  if (DATE_RE.test(meta.accessed) && DATE_RE.test(meta.nextReview) && meta.nextReview < meta.accessed) {
    fail("meta.nextReview", "must not be earlier than meta.accessed");
  }
}

function validateRegistry(registry) {
  if (!isObject(registry) || Object.keys(registry).length === 0) {
    fail("sourceRegistry", "must be a non-empty object");
    return;
  }
  for (const [key, source] of Object.entries(registry)) {
    const path = `sourceRegistry.${key}`;
    if (!isObject(source)) {
      fail(path, "must be an object");
      continue;
    }
    if (!isText(source.name)) fail(`${path}.name`, "must be a non-empty string");
    if (!isText(source.nameAr)) fail(`${path}.nameAr`, "must be a non-empty string");
    checkUrl(source.url, `${path}.url`);
  }
}

function validateEntry(name, entry, registry) {
  const path = `entries["${name}"]`;
  if (!isObject(entry)) {
    fail(path, "must be an object");
    return;
  }

  if (!CATEGORIES.includes(entry.category)) {
    fail(`${path}.category`, `must be one of ${CATEGORIES.join(", ")}`);
  }
  checkBilingual(entry.name, `${path}.name`);
  if (entry.name && entry.name.en !== name) {
    fail(`${path}.name.en`, `must equal the entry key "${name}"`);
  }
  if (isText(name) && slugify(name) === "") {
    fail(path, "name must produce a non-empty anchor slug");
  }

  checkStringArray(entry.aliases, `${path}.aliases`);
  checkBilingual(entry.classification, `${path}.classification`);
  checkBilingual(entry.role, `${path}.role`);
  checkBilingual(entry.foods, `${path}.foods`, { nullable: true });
  checkBilingual(entry.enhance, `${path}.enhance`, { nullable: true });
  checkBilingual(entry.inhibit, `${path}.inhibit`, { nullable: true });
  checkBilingual(entry.deficiency, `${path}.deficiency`, { nullable: true });
  checkBilingual(entry.excess, `${path}.excess`, { nullable: true });
  checkBilingualList(entry.conflicts, `${path}.conflicts`);
  checkBilingualList(entry.unverified, `${path}.unverified`);

  if (!Array.isArray(entry.drugs)) {
    fail(`${path}.drugs`, "must be an array");
  } else {
    entry.drugs.forEach((drug, index) => {
      const drugPath = `${path}.drugs[${index}]`;
      checkBilingual(drug, drugPath);
      if (!SEVERITIES.includes(drug.sev)) {
        fail(`${drugPath}.sev`, `must be one of ${SEVERITIES.join(", ")}`);
      }
      if (drug.url !== undefined) checkUrl(drug.url, `${drugPath}.url`);
      if (drug.src !== undefined) {
        if (!isText(drug.src)) {
          fail(`${drugPath}.src`, "must be a non-empty string");
        } else if (!Object.prototype.hasOwnProperty.call(registry, drug.src)) {
          fail(`${drugPath}.src`, `references unknown sourceRegistry key "${drug.src}"`);
        }
      }
    });
  }

  if (!Array.isArray(entry.sources) || entry.sources.length === 0) {
    fail(`${path}.sources`, "must be a non-empty array");
  } else {
    entry.sources.forEach((source, index) => checkSource(source, `${path}.sources[${index}]`));
  }

  checkDate(entry.verified, `${path}.verified`);
  checkDate(entry.nextReview, `${path}.nextReview`);
  if (DATE_RE.test(entry.verified) && DATE_RE.test(entry.nextReview) && entry.nextReview < entry.verified) {
    fail(`${path}.nextReview`, "must not be earlier than verified");
  }

  checkBilingual(entry.rda, `${path}.rda`, { nullable: true });
  checkBilingual(entry.ul, `${path}.ul`, { nullable: true });
  checkTable(entry.dri, `${path}.dri`);
  checkTable(entry.ulTable, `${path}.ulTable`);
  if (entry.ulNote !== undefined) checkBilingual(entry.ulNote, `${path}.ulNote`);
  if (entry.latin !== undefined && typeof entry.latin !== "string") {
    fail(`${path}.latin`, "must be a string when present");
  }

  const category = entry.category;
  if (category === "Vitamin" || category === "Mineral") {
    for (const key of ["rda", "ul", "foods", "deficiency", "excess"]) {
      if (entry[key] === null || entry[key] === undefined) {
        fail(`${path}.${key}`, `${category} entries require ${key}`);
      }
    }
  }
  if (category === "Vitamin" && !isObject(entry.dri)) {
    fail(`${path}.dri`, "Vitamin entries require a DRI table");
  }
  if (category === "Herb") {
    if (!isObject(entry.excess)) {
      fail(`${path}.excess`, "Herb entries require a safety note (excess)");
    }
    for (const key of ["rda", "ul", "dri", "ulTable", "foods"]) {
      if (entry[key] !== null) fail(`${path}.${key}`, `Herb entries must use null for ${key}`);
    }
  }
  if (category === "Topic") {
    for (const key of ["rda", "ul", "dri", "ulTable", "foods", "enhance", "inhibit", "deficiency", "excess"]) {
      if (entry[key] !== null) fail(`${path}.${key}`, `Topic entries must use null for ${key}`);
    }
    if (Array.isArray(entry.drugs) && entry.drugs.length) {
      fail(`${path}.drugs`, "Topic entries must not carry drug interactions");
    }
  }
}

function main() {
  let data;
  try {
    data = buildData();
  } catch (error) {
    console.error(`Could not read data/: ${error.message}`);
    process.exit(1);
  }

  validateMeta(data.meta);
  validateRegistry(data.sourceRegistry);

  const names = Object.keys(data.entries || {});
  if (names.length === 0) {
    fail("entries", "must contain at least one entry");
  }
  for (const name of names) {
    validateEntry(name, data.entries[name], data.sourceRegistry);
  }

  if (errors.length) {
    console.error(`Data validation failed with ${errors.length} problem(s):\n`);
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }

  console.log(`Data validation passed: ${names.length} entries, ${Object.keys(data.sourceRegistry).length} registry sources.`);
}

if (require.main === module) {
  main();
}

module.exports = { main };
