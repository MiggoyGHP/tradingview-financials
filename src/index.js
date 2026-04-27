#!/usr/bin/env node

/**
 * TradingView Financial Scraper + Sector Comparator
 *
 * CLI Entry Point
 *
 * Usage:
 *   node src/index.js scrape <ticker> [ticker2 ...]     Scrape financials for ticker(s)
 *   node src/index.js scrape --file <path>               Scrape from a text file
 *   node src/index.js etf <ETF_TICKER>                   Resolve ETF holdings
 *   node src/index.js compare                            Compare all scraped tickers
 *   node src/index.js pipeline <ETF_TICKER>              Full pipeline: ETF → scrape → compare
 *   node src/index.js list-etfs                          List available ETFs
 *   node src/index.js list-tickers                       List scraped tickers
 */

const fs = require('fs');
const path = require('path');

const scraper = require('./scraper');
const etfResolver = require('./etf-resolver');
const comparator = require('./comparator');
const { exportCSV } = require('./exporters/csv');
const { exportJSON } = require('./exporters/json');
const { sleep, timestamp } = require('./utils');

// ─── Main ───────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command) {
    printUsage();
    return;
  }

  switch (command) {
    case 'scrape':
      await handleScrape(args.slice(1));
      break;
    case 'etf':
      await handleETF(args.slice(1));
      break;
    case 'compare':
      await handleCompare();
      break;
    case 'pipeline':
      await handlePipeline(args.slice(1));
      break;
    case 'list-etfs':
      handleListETFs();
      break;
    case 'list-tickers':
      handleListTickers();
      break;
    default:
      console.error(`Unknown command: "${command}"`);
      printUsage();
      process.exit(1);
  }
}

// ─── Commands ────────────────────────────────────────────────────────────────

/**
 * Scrape financials for one or more tickers.
 * Usage: node src/index.js scrape <ticker> [ticker2 ...]
 *        node src/index.js scrape --file <path>
 */
async function handleScrape(args) {
  let tickers = [];

  // Check for --file flag
  const fileIndex = args.indexOf('--file');
  if (fileIndex !== -1 && args[fileIndex + 1]) {
    const filepath = path.resolve(args[fileIndex + 1]);
    if (!fs.existsSync(filepath)) {
      console.error(`File not found: ${filepath}`);
      process.exit(1);
    }
    const content = fs.readFileSync(filepath, 'utf-8');
    tickers = content.split('\n')
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('#'));
    console.log(`📄 Loaded ${tickers.length} tickers from ${filepath}`);
  } else {
    tickers = args.filter(a => a !== '--file');
  }

  if (tickers.length === 0) {
    console.error('No tickers provided. Usage: node src/index.js scrape <TICKER> [TICKER2 ...]');
    process.exit(1);
  }

  console.log(`\n🔍 Starting scrape for ${tickers.length} ticker(s): ${tickers.join(', ')}`);
  console.log('='.repeat(60));

  for (let i = 0; i < tickers.length; i++) {
    const ticker = tickers[i].toUpperCase();
    console.log(`\n📊 [${i + 1}/${tickers.length}] Scraping ${ticker}...`);

    try {
      // Build all scrape actions for this ticker
      const actions = scraper.buildAllScrapeActions(ticker);

      // Collect all scraped data
      const allData = {
        ticker,
        company: ticker,
        scrapedAt: new Date().toISOString(),
        statements: {}
      };

      // For each statement type, we need to use firecrawl-instruct
      // The actions contain the URLs and prompts needed
      console.log(`   📋 ${actions.length} financial pages to scrape:`);
      for (const action of actions) {
        console.log(`      - ${action.type}: ${action.url}`);
      }

      // Save the scrape actions as a manifest file
      // The actual scraping will be done via firecrawl-instruct
      const manifestPath = scraper.saveTickerData(ticker, {
        ticker,
        status: 'pending',
        actions,
        instructions: `Run firecrawl-instruct for each URL above with the corresponding prompt to extract financial data.`
      });

      console.log(`   ✅ Scrape manifest created for ${ticker}`);
      console.log(`   ℹ️  To execute: use firecrawl-instruct on each URL with the provided prompts`);

    } catch (err) {
      console.error(`   ❌ Error scraping ${ticker}: ${err.message}`);
    }

    // Rate limiting between tickers
    if (i < tickers.length - 1) {
      console.log(`   ⏳ Waiting 2 seconds before next ticker...`);
      await sleep(2000);
    }
  }

  console.log(`\n✅ Scrape complete! ${tickers.length} ticker(s) processed.`);
  console.log(`   📁 Data saved to: output/raw/`);
  console.log(`   ℹ️  Run "node src/index.js compare" to generate comparison report.`);
}

/**
 * Resolve ETF holdings from TradingView.
 * Usage: node src/index.js etf <ETF_TICKER>
 */
async function handleETF(args) {
  const etfTicker = args[0];
  if (!etfTicker) {
    console.error('Usage: node src/index.js etf <ETF_TICKER>');
    console.log('Available ETFs:');
    handleListETFs();
    process.exit(1);
  }

  try {
    const result = await etfResolver.resolveETFHoldings(etfTicker);

    console.log(`\n📋 ETF Holdings Resolution for ${etfTicker}:`);
    console.log(`   Name: ${result.etfInfo.name}`);
    console.log(`   Sector: ${result.etfInfo.sector}`);
    console.log(`   URL: ${result.url}`);
    console.log(`\n   ℹ️  To resolve holdings, use firecrawl-instruct on:`);
    console.log(`      ${result.url}`);
    console.log(`\n   With prompt:`);
    console.log(`      ${result.instructions.prompt}`);
    console.log(`\n   Then run: node src/index.js scrape <ticker1> <ticker2> ...`);

  } catch (err) {
    console.error(`❌ Error: ${err.message}`);
    process.exit(1);
  }
}

/**
 * Compare all scraped tickers and generate CSV/JSON reports.
 * Usage: node src/index.js compare
 */
async function handleCompare() {
  const scrapedFiles = scraper.getScrapedFiles();

  if (scrapedFiles.length === 0) {
    console.error('No scraped data found in output/raw/.');
    console.log('Run "node src/index.js scrape <TICKER>" first.');
    process.exit(1);
  }

  console.log(`\n📊 Comparing ${scrapedFiles.length} ticker(s)...`);

  // Load all scraped data
  const tickerDataList = [];
  for (const file of scrapedFiles) {
    try {
      const data = JSON.parse(fs.readFileSync(file.filepath, 'utf-8'));
      tickerDataList.push({ ticker: file.ticker, data });
      console.log(`   ✅ Loaded: ${file.ticker}`);
    } catch (err) {
      console.warn(`   ⚠️  Skipping ${file.ticker} (parse error): ${err.message}`);
    }
  }

  if (tickerDataList.length === 0) {
    console.error('No valid data to compare.');
    process.exit(1);
  }

  // Run comparison
  const results = comparator.compareTickers(tickerDataList);

  // Print comparison table
  console.log('\n' + '='.repeat(100));
  console.log('SECTOR COMPARISON TABLE');
  console.log('='.repeat(100));
  console.log('');
  console.log(
    'Ticker'.padEnd(8) +
    'Revenue'.padEnd(14) +
    'Rev Gr%'.padEnd(10) +
    'Gross M%'.padEnd(10) +
    'Op M%'.padEnd(8) +
    'Net M%'.padEnd(8) +
    'Net Inc'.padEnd(14) +
    'FCF'.padEnd(14) +
    'P/E'.padEnd(8) +
    'Mkt Cap'.padEnd(12)
  );
  console.log('-'.repeat(100));

  for (const r of results) {
    const line = [
      r.ticker.padEnd(8),
      (r.revenue ? formatDisplay(r.revenue) : 'N/A').padEnd(14),
      (r.revenueGrowth !== null ? r.revenueGrowth.toFixed(1) + '%' : 'N/A').padEnd(10),
      (r.grossMargin !== null ? r.grossMargin.toFixed(1) + '%' : 'N/A').padEnd(10),
      (r.operatingMargin !== null ? r.operatingMargin.toFixed(1) + '%' : 'N/A').padEnd(8),
      (r.netMargin !== null ? r.netMargin.toFixed(1) + '%' : 'N/A').padEnd(8),
      (r.netIncome ? formatDisplay(r.netIncome) : 'N/A').padEnd(14),
      (r.freeCashFlow ? formatDisplay(r.freeCashFlow) : 'N/A').padEnd(14),
      (r.peRatio !== null ? r.peRatio.toFixed(1) + 'x' : 'N/A').padEnd(8),
      (r.marketCap ? formatDisplay(r.marketCap) : 'N/A').padEnd(12)
    ].join('');
    console.log(line);
  }

  console.log('-'.repeat(100));

  // Generate summary
  const summary = comparator.generateSummary(results);
  console.log('\n' + summary);

  // Export CSV
  const csvPath = exportCSV(results, 'sector-comparison');
  const jsonPath = exportJSON(results, 'sector-comparison');

  console.log(`\n✅ Comparison complete!`);
  console.log(`   📁 CSV: ${csvPath}`);
  console.log(`   📁 JSON: ${jsonPath}`);
}

/**
 * Full pipeline: resolve ETF → scrape → compare.
 * Usage: node src/index.js pipeline <ETF_TICKER>
 */
async function handlePipeline(args) {
  const etfTicker = args[0];
  if (!etfTicker) {
    console.error('Usage: node src/index.js pipeline <ETF_TICKER>');
    process.exit(1);
  }

  console.log(`\n🚀 Starting full pipeline for ETF: ${etfTicker}`);
  console.log('='.repeat(60));

  // Step 1: Resolve ETF holdings
  console.log('\n📋 Step 1: Resolve ETF holdings...');
  try {
    const result = await etfResolver.resolveETFHoldings(etfTicker);
    console.log(`   ETF: ${result.etfInfo.name}`);
    console.log(`   URL: ${result.url}`);
    console.log(`\n   ℹ️  Use firecrawl-instruct to extract holdings from:`);
    console.log(`      ${result.url}`);
    console.log(`\n   Then run the tickers through the scrape command.`);
    console.log(`\n   Example workflow:`);
    console.log(`   1. firecrawl-instruct on ${result.url}`);
    console.log(`   2. node src/index.js scrape TICKER1 TICKER2 TICKER3 ...`);
    console.log(`   3. node src/index.js compare`);
  } catch (err) {
    console.error(`❌ Error: ${err.message}`);
    process.exit(1);
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatDisplay(value) {
  if (value === null || value === undefined) return 'N/A';
  const abs = Math.abs(value);
  if (abs >= 1e12) return (value / 1e12).toFixed(2) + 'T';
  if (abs >= 1e9) return (value / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return (value / 1e6).toFixed(2) + 'M';
  if (abs >= 1e3) return (value / 1e3).toFixed(2) + 'K';
  return value.toFixed(2);
}

function handleListETFs() {
  const etfs = etfResolver.getAvailableETFs();
  console.log('\n📋 Available ETFs:');
  console.log('-'.repeat(60));
  for (const etf of etfs) {
    console.log(`   ${etf.ticker.padEnd(6)} ${etf.name.padEnd(50)} (${etf.sector})`);
  }
  console.log('-'.repeat(60));
  console.log(`Total: ${etfs.length} ETFs configured`);
}

function handleListTickers() {
  const tickers = scraper.getScrapedTickers();
  if (tickers.length === 0) {
    console.log('\n📭 No scraped tickers found in output/raw/.');
    return;
  }
  console.log(`\n📋 Scraped Tickers (${tickers.length}):`);
  console.log('-'.repeat(40));
  for (const t of tickers) {
    console.log(`   ${t}`);
  }
  console.log('-'.repeat(40));
}

function printUsage() {
  console.log(`
TradingView Financial Scraper + Sector Comparator
=================================================

Usage:
  node src/index.js scrape <ticker> [ticker2 ...]     Scrape financials for ticker(s)
  node src/index.js scrape --file <path>               Scrape from a text file
  node src/index.js etf <ETF_TICKER>                   Resolve ETF holdings
  node src/index.js compare                            Compare all scraped tickers
  node src/index.js pipeline <ETF_TICKER>              Full pipeline: ETF → scrape → compare
  node src/index.js list-etfs                          List available ETFs
  node src/index.js list-tickers                       List scraped tickers

Examples:
  node src/index.js scrape AAPL
  node src/index.js scrape MSFT CRM WDAY ADBE
  node src/index.js scrape --file tickers.txt
  node src/index.js etf IGV
  node src/index.js compare
  node src/index.js pipeline IGV
  node src/index.js list-etfs
`);
}

// ─── Run ─────────────────────────────────────────────────────────────────────

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
