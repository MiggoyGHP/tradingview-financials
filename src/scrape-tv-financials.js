#!/usr/bin/env node
/**
 * scrape-tv-financials.js
 *
 * Connect to a running Chrome (port 9222) via Playwright over CDP — the
 * same session chrome-devtools-mcp uses. Reuse the user's TradingView login.
 *
 * For each ticker in output/raw/_holdings_IGV_cdp.json:
 *   1. Navigate to /financials-income-statement/, click "Annual", extract table.
 *   2. Navigate to /financials-cash-flow/, click "Annual", extract table.
 *   3. Navigate to /symbols/EXCH-TICKER/ to read Key stats (market cap, P/E).
 *   4. Save combined JSON to output/raw/{TICKER}_{ISO_TS}.json in the schema
 *      [src/comparator.js] expects.
 *
 * Skips tickers that already have a fresh JSON in output/raw/ (resumable).
 *
 * Usage:
 *   node src/scrape-tv-financials.js                     # all 111
 *   node src/scrape-tv-financials.js --max 10            # first 10 by weight
 *   node src/scrape-tv-financials.js --tickers MSFT,ORCL # specific list
 *   node src/scrape-tv-financials.js --port 9222
 */

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUTPUT_DIR = path.join(__dirname, '..', 'output', 'raw');
const HOLDINGS_FILE = path.join(OUTPUT_DIR, '_holdings_IGV_cdp.json');

function isoTs() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

function alreadyScraped(ticker) {
  if (!fs.existsSync(OUTPUT_DIR)) return false;
  return fs.readdirSync(OUTPUT_DIR).some(f => f.startsWith(`${ticker}_`) && f.endsWith('.json') && !f.startsWith('_'));
}

// In-page extraction: works for income statement OR cash flow.
// Receives kind = 'income' | 'cashflow'. Returns { years, yearsOnly, data, error? }.
function extractStatement(kind) {
  function clean(s) { return s.replace(/[‪-‮⁦-⁩]/g, '').trim(); }
  function parseValue(s) {
    s = clean(s);
    if (!s || s === '—' || s === '-') return null;
    if (s.endsWith('%')) return { isPercent: true };
    s = s.replace(/−/g, '-');
    let mult = 1;
    if (/\sB$/i.test(s)) { mult = 1e9; s = s.replace(/\sB$/i, ''); }
    else if (/\sM$/i.test(s)) { mult = 1e6; s = s.replace(/\sM$/i, ''); }
    else if (/\sK$/i.test(s)) { mult = 1e3; s = s.replace(/\sK$/i, ''); }
    else if (/\sT$/i.test(s)) { mult = 1e12; s = s.replace(/\sT$/i, ''); }
    const n = parseFloat(s.replace(/,/g, ''));
    if (isNaN(n)) return null;
    return { isPercent: false, value: n * mult };
  }
  const incomeLabels = ['Total revenue','Cost of goods sold','Gross profit','Operating expenses (excl. COGS)','Operating income','Non-operating income (total)','Pretax income','Equity in earnings','Taxes','Non-controlling/minority interest','Net income','EBITDA','EBIT'];
  const cashflowLabels = ['Net income','Operating cash flow','Cash from operating activities','Cash from investing activities','Cash from financing activities','Capital expenditures','Free cash flow','Issuance of debt','Reduction of debt','Issuance of common equity','Repurchase of common equity','Common dividends paid','Total dividends paid','Depreciation & amortization','Change in working capital','Cash & equivalents change','Stock-based compensation','Other operating cash flow','Other investing cash flow','Other financing cash flow'];
  const labels = kind === 'income' ? incomeLabels : cashflowLabels;
  const text = clean(document.body.innerText);
  const lines = text.split('\n').map(clean).filter(Boolean);
  const startIdx = lines.findIndex(l => l === 'Currency: USD');
  const firstLabelIdx = lines.findIndex((l, i) => i > startIdx && labels.includes(l));
  if (startIdx < 0 || firstLabelIdx < 0) return { error: 'anchors not found', kind, sample: lines.slice(0, 30) };
  const headerSeg = lines.slice(startIdx + 1, firstLabelIdx);
  const years = headerSeg.filter(l => /^20\d{2}$/.test(l) || l === 'TTM');
  const data = {};
  let i = firstLabelIdx;
  while (i < lines.length) {
    if (labels.includes(lines[i])) {
      const label = lines[i];
      let j = i + 1;
      if (lines[j] === 'YoY growth' || lines[j] === 'YoY Growth') j++;
      const collected = [];
      while (j < lines.length && !labels.includes(lines[j])) {
        const v = parseValue(lines[j]);
        if (v) collected.push(v);
        else if (lines[j].length > 50) break;
        j++;
      }
      const vals = collected.filter(v => !v.isPercent).map(v => v.value);
      if (vals.length >= years.length - 2) {
        data[label] = vals.slice(0, years.length);
      }
      i = j;
    } else { i++; }
  }
  const yearsOnly = years.filter(y => /^20\d{2}$/.test(y));
  return { years, yearsOnly, data };
}

function extractKeyStats() {
  function clean(s) { return s.replace(/[‪-‮⁦-⁩]/g, '').trim(); }
  function parseValueLoose(s) {
    s = clean(s);
    if (!s || s === '—' || s === '-') return null;
    s = s.replace(/−/g, '-').replace(/\sUSD$/i, '').trim();
    let mult = 1;
    // Suffix can be alone (e.g. "3.12 T") or before " USD" (already stripped above)
    if (/\sB$/i.test(s)) { mult = 1e9; s = s.replace(/\sB$/i, ''); }
    else if (/\sM$/i.test(s)) { mult = 1e6; s = s.replace(/\sM$/i, ''); }
    else if (/\sK$/i.test(s)) { mult = 1e3; s = s.replace(/\sK$/i, ''); }
    else if (/\sT$/i.test(s)) { mult = 1e12; s = s.replace(/\sT$/i, ''); }
    else if (s.endsWith('%')) { s = s.slice(0, -1); }
    const n = parseFloat(s.replace(/,/g, ''));
    if (isNaN(n)) return null;
    return n * mult;
  }
  const text = clean(document.body.innerText);
  const lines = text.split('\n').map(clean);
  const stats = {};
  const wanted = {
    'market capitalization': 'Market Capitalization',
    'market cap': 'Market Capitalization',
    'price to earnings ratio (ttm)': 'P/E Ratio',
    'price to earnings ratio': 'P/E Ratio',
    'p/e ratio': 'P/E Ratio',
    'earnings per share (ttm)': 'Earnings per share',
    'basic eps (ttm)': 'Earnings per share',
    'dividend yield (indicated)': 'Dividend Yield',
    'beta (1y)': 'Beta',
    'net income (fy)': 'Net Income',
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].toLowerCase();
    const outName = wanted[l];
    if (outName && !stats[outName]) {
      for (let k = 1; k <= 4 && i + k < lines.length; k++) {
        const candidate = lines[i + k];
        if (!candidate || candidate === 'Show definition' || candidate === ' ' || candidate === 'USD') continue;
        const num = parseValueLoose(candidate);
        if (num !== null) { stats[outName] = num; break; }
      }
    }
  }
  return stats;
}

async function gotoAndWait(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.waitForTimeout(2200);
}

async function clickAnnual(page) {
  // Click the "Annual" button if it exists and isn't already selected.
  // Use page.evaluate so we can match exact text content.
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button, span, div')]
      .find(e => e.children.length === 0 && e.textContent.trim() === 'Annual');
    if (!btn) return false;
    let click = btn;
    while (click && click.tagName !== 'BUTTON' && click.parentElement) click = click.parentElement;
    click.click();
    return true;
  });
  await page.waitForTimeout(1500);
}

function buildIncomeStatement(extracted) {
  const { yearsOnly, data } = extracted;
  if (!data) return null;
  const labelMap = {
    'Total revenue': 'Total Revenue',
    'Gross profit': 'Gross Profit',
    'Operating income': 'Operating Income',
    'Net income': 'Net Income',
    'EBITDA': 'EBITDA',
  };
  const out = [];
  for (const [src, tgt] of Object.entries(labelMap)) {
    if (!data[src]) continue;
    const values = {};
    yearsOnly.forEach((y, idx) => {
      if (typeof data[src][idx] === 'number') values[y] = data[src][idx];
    });
    if (Object.keys(values).length) out.push({ metric: tgt, values });
  }
  return out;
}

function buildCashFlow(extracted) {
  const { yearsOnly, data } = extracted;
  if (!data) return null;
  // FCF may be explicit or derivable from OCF - CapEx
  const labelMap = {
    'Free cash flow': 'Free Cash Flow',
    'Operating cash flow': 'Operating Cash Flow',
    'Cash from operating activities': 'Operating Cash Flow',
    'Capital expenditures': 'Capital Expenditure',
  };
  const out = [];
  const seen = new Set();
  for (const [src, tgt] of Object.entries(labelMap)) {
    if (!data[src] || seen.has(tgt)) continue;
    const values = {};
    yearsOnly.forEach((y, idx) => {
      if (typeof data[src][idx] === 'number') values[y] = data[src][idx];
    });
    if (Object.keys(values).length) {
      out.push({ metric: tgt, values });
      seen.add(tgt);
    }
  }
  return out;
}

function buildStatistics(stats) {
  const out = [];
  for (const [k, v] of Object.entries(stats)) {
    if (typeof v === 'number' && !isNaN(v)) {
      out.push({ metric: k, value: v, parsed: v });
    }
  }
  return out;
}

async function scrapeOne(page, holding) {
  const { ticker, exch, name } = holding;
  console.log(`\n📊 ${ticker} (${exch}) — ${name}`);

  if (alreadyScraped(ticker)) {
    console.log(`   ⏭ skipping — already scraped`);
    return { ticker, status: 'skipped' };
  }

  // Income statement
  const incomeUrl = `https://www.tradingview.com/symbols/${exch}-${ticker}/financials-income-statement/`;
  await gotoAndWait(page, incomeUrl);
  await clickAnnual(page);
  const incomeData = await page.evaluate(extractStatement, 'income');
  if (!incomeData || incomeData.error) {
    console.log(`   ⚠ income extract failed: ${incomeData?.error || 'no data'}`);
  } else {
    console.log(`   ✓ income: ${Object.keys(incomeData.data || {}).length} metrics, years ${incomeData.yearsOnly?.[0]}-${incomeData.yearsOnly?.slice(-1)[0]}`);
  }

  // Cash flow
  const cfUrl = `https://www.tradingview.com/symbols/${exch}-${ticker}/financials-cash-flow/`;
  await gotoAndWait(page, cfUrl);
  await clickAnnual(page);
  const cfData = await page.evaluate(extractStatement, 'cashflow');
  if (!cfData || cfData.error) {
    console.log(`   ⚠ cash flow extract failed: ${cfData?.error || 'no data'}`);
  } else {
    console.log(`   ✓ cash flow: ${Object.keys(cfData.data || {}).length} metrics`);
  }

  // Key stats from main symbol page
  const symbolUrl = `https://www.tradingview.com/symbols/${exch}-${ticker}/`;
  let stats = {};
  try {
    await gotoAndWait(page, symbolUrl);
    stats = await page.evaluate(extractKeyStats);
    console.log(`   ✓ stats: ${Object.keys(stats).join(', ') || '(none)'}`);
  } catch (e) {
    console.log(`   ⚠ stats failed: ${e.message}`);
  }

  // Build comparator-shaped payload
  const incomeStmt = buildIncomeStatement(incomeData);
  const cashStmt = buildCashFlow(cfData);
  const statsList = buildStatistics(stats);

  if (!incomeStmt?.length && !cashStmt?.length) {
    console.log(`   ❌ no usable data extracted`);
    return { ticker, status: 'failed' };
  }

  const payload = {
    ticker,
    company: name || ticker,
    scrapedAt: new Date().toISOString(),
    source: 'tradingview',
    statements: {},
  };
  if (incomeStmt?.length) payload.statements['income-statement'] = { type: 'income-statement', data: incomeStmt };
  if (cashStmt?.length) payload.statements['cash-flow'] = { type: 'cash-flow', data: cashStmt };
  if (statsList?.length) payload.statements.statistics = { type: 'statistics', data: statsList };

  const filename = `${ticker}_${isoTs()}.json`;
  const filepath = path.join(OUTPUT_DIR, filename);
  fs.writeFileSync(filepath, JSON.stringify(payload, null, 2), 'utf-8');
  console.log(`   💾 saved → ${filename}`);
  return { ticker, status: 'ok' };
}

async function main() {
  const args = process.argv.slice(2);
  const portIdx = args.indexOf('--port');
  const port = portIdx !== -1 ? parseInt(args[portIdx + 1], 10) : 9222;
  const maxIdx = args.indexOf('--max');
  const max = maxIdx !== -1 ? parseInt(args[maxIdx + 1], 10) : null;
  const tickIdx = args.indexOf('--tickers');
  const onlyTickers = tickIdx !== -1 ? args[tickIdx + 1].split(',').map(s => s.trim().toUpperCase()) : null;

  if (!fs.existsSync(HOLDINGS_FILE)) {
    console.error(`❌ Holdings file not found: ${HOLDINGS_FILE}`);
    process.exit(1);
  }
  const holdings = JSON.parse(fs.readFileSync(HOLDINGS_FILE, 'utf-8'));

  let toScrape = holdings;
  if (onlyTickers) {
    toScrape = holdings.filter(h => onlyTickers.includes(h.ticker.toUpperCase()));
  } else if (max) {
    toScrape = holdings.slice(0, max);
  }

  console.log(`\n🔌 Connecting to Chrome on port ${port}...`);
  const browser = await chromium.connectOverCDP(`http://localhost:${port}`);
  const contexts = browser.contexts();
  const context = contexts[0] || await browser.newContext();
  const page = await context.newPage();

  console.log(`📋 Will scrape ${toScrape.length} tickers (out of ${holdings.length} holdings)`);
  const results = { ok: 0, skipped: 0, failed: 0 };
  const startTime = Date.now();
  for (let i = 0; i < toScrape.length; i++) {
    console.log(`\n[${i + 1}/${toScrape.length}]`);
    try {
      const r = await scrapeOne(page, toScrape[i]);
      results[r.status]++;
    } catch (err) {
      console.error(`   ❌ ${toScrape[i].ticker}: ${err.message}`);
      results.failed++;
    }
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n✅ Done in ${elapsed}s. ok=${results.ok}, skipped=${results.skipped}, failed=${results.failed}`);

  await page.close();
  await browser.close();
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
