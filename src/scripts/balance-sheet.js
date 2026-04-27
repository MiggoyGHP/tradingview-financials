/**
 * dev-browser script: Extract Balance Sheet data from TradingView.
 *
 * Usage (via scraper.js):
 *   node src/scripts/balance-sheet.js <ticker>
 *
 * TradingView URL pattern:
 *   https://www.tradingview.com/symbols/{EXCHANGE}-{TICKER}/financials-balance-sheet/
 */

const ticker = process.argv[2];
if (!ticker) {
  console.error('Usage: node balance-sheet.js <TICKER>');
  process.exit(1);
}

const exchange = process.argv[3] || 'NASDAQ';

const url = `https://www.tradingview.com/symbols/${exchange}-${ticker}/financials-balance-sheet/`;

console.log(JSON.stringify({
  type: 'balance-sheet',
  ticker,
  url,
  exchange
}));
