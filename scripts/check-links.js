#!/usr/bin/env node
/*
 * Quarterly link check for every URL in data.js.
 *
 *   node scripts/check-links.js
 *
 * Prints a report and exits 1 when a URL is broken. Server-side blocks
 * (401/403/429) are reported as warnings because they do not prove the page is
 * gone; everything else at 400 or above is a failure.
 */
"use strict";

const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const TIMEOUT_MS = Number(process.env.LINK_TIMEOUT_MS || 25000);
const CONCURRENCY = Math.max(1, Number(process.env.LINK_CONCURRENCY || 6));
const USER_AGENT = "Mozilla/5.0 (compatible; NutrientGlossaryLinkCheck/1.0; +https://azzubair.ly/nutrient-glossary/)";

function loadData() {
  global.window = {};
  const file = path.join(ROOT, "data.js");
  delete require.cache[require.resolve(file)];
  require(file);
  return global.window.NG_DATA;
}

function collectUrls(data) {
  const urls = new Map();
  const add = (url, context) => {
    if (typeof url !== "string" || !url) return;
    if (!urls.has(url)) urls.set(url, []);
    urls.get(url).push(context);
  };

  for (const [key, source] of Object.entries(data.sourceRegistry || {})) {
    add(source.url, `sourceRegistry.${key}`);
  }

  for (const [name, entry] of Object.entries(data.entries || {})) {
    (entry.sources || []).forEach((source, index) => add(source.url, `entries["${name}"].sources[${index}]`));
    (entry.drugs || []).forEach((drug, index) => add(drug.url, `entries["${name}"].drugs[${index}]`));
    if (entry.dri?.source) add(entry.dri.source.url, `entries["${name}"].dri.source`);
    if (entry.ulTable?.source) add(entry.ulTable.source.url, `entries["${name}"].ulTable.source`);
  }

  return urls;
}

async function request(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-GB,en;q=0.9",
        Range: "bytes=0-0"
      }
    });
    if (response.body) {
      try { await response.body.cancel(); } catch (e) {}
    }
    return { status: response.status, finalUrl: response.url };
  } finally {
    clearTimeout(timer);
  }
}

async function check(url) {
  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const result = await request(url);
      if (result.status === 401 || result.status === 403 || result.status === 429) {
        return { url, state: "warn", code: result.status, finalUrl: result.finalUrl };
      }
      if (result.status >= 400) {
        if (result.status >= 500 && attempt === 1) {
          await new Promise(resolve => setTimeout(resolve, 1200));
          continue;
        }
        return { url, state: "fail", code: result.status, finalUrl: result.finalUrl };
      }
      return { url, state: "ok", code: result.status, finalUrl: result.finalUrl };
    } catch (error) {
      lastError = error && error.name === "AbortError" ? `timeout after ${TIMEOUT_MS} ms` : String(error.message || error);
      if (attempt === 1) await new Promise(resolve => setTimeout(resolve, 1200));
    }
  }
  return { url, state: "fail", code: 0, error: lastError };
}

async function runPool(items, worker, limit) {
  const results = new Array(items.length);
  let next = 0;
  async function runner() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runner));
  return results;
}

async function main() {
  const data = loadData();
  const urls = collectUrls(data);
  const list = [...urls.keys()].sort();
  const started = new Date();
  console.log(`Link check started ${started.toISOString()}`);
  console.log(`Checking ${list.length} unique URLs from data.js with concurrency ${CONCURRENCY}.\n`);

  const results = await runPool(list, check, CONCURRENCY);
  const failures = results.filter(result => result.state === "fail");
  const warnings = results.filter(result => result.state === "warn");
  const ok = results.filter(result => result.state === "ok");

  for (const result of results) {
    if (result.state === "ok") continue;
    const code = result.code || result.error || "error";
    console.log(`${result.state === "fail" ? "FAIL" : "WARN"} [${code}] ${result.url}`);
    for (const context of urls.get(result.url) || []) console.log(`  used by ${context}`);
  }

  console.log(`\nSummary: ${ok.length} ok, ${warnings.length} warned, ${failures.length} failed, ${list.length} total.`);
  if (warnings.length) {
    console.log("Warnings are server-side blocks (401/403/429) and need a manual look, not automatic failure.");
  }

  if (failures.length) {
    console.log("\nBroken links found. Open an issue with this report.");
    process.exitCode = 1;
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
