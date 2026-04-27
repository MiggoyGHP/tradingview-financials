/**
 * dev-browser script: Extract Statistics & Ratios from TradingView.
 *
 * Usage (via scraper.js):
 *   node src/scripts/statistics.js <ticker>
 *
 * TradingView URL pattern:
 *   https://www.tradingview.com/symbols/{EXCHANGE}-{TICKER}/financials-statistics/
 */

const ticker = process.argv[2];
if (!ticker) {
  console.error('Usage: node statistics.js <TICKER>');
  process.exit(1);
}

const exchange = process.argv[3] || 'NASDAQ';

const url = `https://www.tradingview.com/symbols/${exchange}-${ticker}/financials-statistics/`;

console.log(JSON.stringify({
  type: 'statistics',
  ticker,
  url,
  exchange
}));
