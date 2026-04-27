/**
 * dev-browser script: Extract Earnings data from TradingView.
 *
 * Usage (via scraper.js):
 *   node src/scripts/earnings.js <ticker>
 *
 * TradingView URL pattern:
 *   https://www.tradingview.com/symbols/{EXCHANGE}-{TICKER}/financials-earnings/
 */

const ticker = process.argv[2];
if (!ticker) {
  console.error('Usage: node earnings.js <TICKER>');
  process.exit(1);
}

const exchange = process.argv[3] || 'NASDAQ';

const url = `https://www.tradingview.com/symbols/${exchange}-${ticker}/financials-earnings/`;

console.log(JSON.stringify({
  type: 'earnings',
  ticker,
  url,
  exchange
}));
