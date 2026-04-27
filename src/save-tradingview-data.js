#!/usr/bin/env node
/**
 * save-tradingview-data — small CLI helper used by Claude after extracting
 * TradingView financials via chrome-devtools-mcp.
 *
 * Reads a JSON payload (from --file, --json, or stdin) and writes it to
 *   output/raw/{TICKER}_{ISO_TS}.json
 * in the schema [src/comparator.js] expects.
 *
 * Expected payload shape:
 *   {
 *     ticker: "MSFT",
 *     company: "Microsoft Corporation",
 *     statements: {
 *       "income-statement": { type: "income-statement",
 *         data: [{ metric: "Total Revenue", values: { "2022": 198270000000, ... } }, ...]
 *       },
 *       "balance-sheet":   { type: "balance-sheet",   data: [...] },
 *       "cash-flow":       { type: "cash-flow",       data: [...] },
 *       "statistics":      { type: "statistics",
 *         data: [{ metric: "Market Capitalization", value: "2.5T" | 2500000000000, parsed?: number }, ...]
 *       }
 *     }
 *   }
 *
 * Numeric values in income-statement / balance-sheet / cash-flow MUST be
 * absolute numbers (not "2.5B" strings) — TradingView shows values in
 * millions/billions; multiply at extraction time. Statistics may pass
 * either strings or numbers; comparator parses via parseFinancialValue().
 *
 * Exit codes: 0 = saved, 1 = validation/IO error.
 */

const fs = require('fs');
const path = require('path');

const OUTPUT_DIR = path.join(__dirname, '..', 'output', 'raw');

function isoTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

function readPayload(argv) {
  const fileIdx = argv.indexOf('--file');
  if (fileIdx !== -1 && argv[fileIdx + 1]) {
    return fs.readFileSync(argv[fileIdx + 1], 'utf-8');
  }
  const jsonIdx = argv.indexOf('--json');
  if (jsonIdx !== -1 && argv[jsonIdx + 1]) {
    return argv[jsonIdx + 1];
  }
  return fs.readFileSync(0, 'utf-8');
}

function validate(payload, tickerHint) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Payload is not an object.');
  }
  const ticker = (payload.ticker || tickerHint || '').toUpperCase();
  if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ticker)) {
    throw new Error(`Invalid or missing ticker: "${ticker}"`);
  }
  payload.ticker = ticker;
  if (!payload.statements || typeof payload.statements !== 'object') {
    throw new Error('Missing statements object.');
  }
  const stmts = payload.statements;
  const present = Object.keys(stmts);
  if (present.length === 0) {
    throw new Error('No statements provided.');
  }

  const validateStatementWithYears = (key) => {
    const s = stmts[key];
    if (!s) return;
    if (!Array.isArray(s.data)) {
      throw new Error(`statements["${key}"].data must be an array.`);
    }
    for (const row of s.data) {
      if (!row.metric || typeof row.metric !== 'string') {
        throw new Error(`statements["${key}"] row missing 'metric'.`);
      }
      if (!row.values || typeof row.values !== 'object') {
        throw new Error(`statements["${key}"] row "${row.metric}" missing 'values' object.`);
      }
      for (const [yr, v] of Object.entries(row.values)) {
        if (!/^\d{4}$/.test(yr)) {
          throw new Error(`statements["${key}"] "${row.metric}" has non-year key: ${yr}`);
        }
        if (v !== null && typeof v !== 'number') {
          throw new Error(`statements["${key}"] "${row.metric}" year ${yr} must be number or null, got ${typeof v}`);
        }
      }
    }
    s.type = s.type || key;
  };

  validateStatementWithYears('income-statement');
  validateStatementWithYears('balance-sheet');
  validateStatementWithYears('cash-flow');

  if (stmts.statistics) {
    if (!Array.isArray(stmts.statistics.data)) {
      throw new Error('statements.statistics.data must be an array.');
    }
    for (const row of stmts.statistics.data) {
      if (!row.metric || typeof row.metric !== 'string') {
        throw new Error('statistics row missing metric.');
      }
    }
    stmts.statistics.type = stmts.statistics.type || 'statistics';
  }

  payload.scrapedAt = payload.scrapedAt || new Date().toISOString();
  payload.company = payload.company || ticker;
  payload.source = payload.source || 'tradingview';
  return payload;
}

function main() {
  const argv = process.argv.slice(2);
  const tickerHint = argv.find(a => !a.startsWith('--') && a !== argv[argv.indexOf('--file') + 1] && a !== argv[argv.indexOf('--json') + 1]);

  let raw;
  try {
    raw = readPayload(argv);
  } catch (err) {
    console.error(`[save-tradingview-data] read error: ${err.message}`);
    process.exit(1);
  }

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (err) {
    console.error(`[save-tradingview-data] invalid JSON: ${err.message}`);
    process.exit(1);
  }

  try {
    payload = validate(payload, tickerHint);
  } catch (err) {
    console.error(`[save-tradingview-data] validation failed: ${err.message}`);
    process.exit(1);
  }

  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const filename = `${payload.ticker}_${isoTimestamp()}.json`;
  const filepath = path.join(OUTPUT_DIR, filename);
  fs.writeFileSync(filepath, JSON.stringify(payload, null, 2), 'utf-8');
  console.log(filepath);
}

main();
