/**
 * dev-browser script: Extract Income Statement data from TradingView.
 *
 * Usage (via scraper.js):
 *   node src/scripts/income-statement.js <ticker>
 *
 * Outputs JSON to stdout.
 *
 * TradingView URL pattern:
 *   https://www.tradingview.com/symbols/{EXCHANGE}-{TICKER}/financials-income-statement/
 */

const ticker = process.argv[2];
if (!ticker) {
  console.error('Usage: node income-statement.js <TICKER>');
  process.exit(1);
}

// Determine exchange prefix (common defaults)
const exchange = process.argv[3] || 'NASDAQ';

const url = `https://www.tradingview.com/symbols/${exchange}-${ticker}/financials-income-statement/`;

// This script is invoked by the scraper orchestrator.
// The scraper will use dev-browser to navigate to this URL and extract the table.
// We output the URL so the scraper knows where to go.
console.log(JSON.stringify({
  type: 'income-statement',
  ticker,
  url,
  exchange
}));
