/**
 * dev-browser script: Extract Cash Flow data from TradingView.
 *
 * Usage (via scraper.js):
 *   node src/scripts/cash-flow.js <ticker>
 *
 * TradingView URL pattern:
 *   https://www.tradingview.com/symbols/{EXCHANGE}-{TICKER}/financials-cash-flow/
 */

const ticker = process.argv[2];
if (!ticker) {
  console.error('Usage: node cash-flow.js <TICKER>');
  process.exit(1);
}

const exchange = process.argv[3] || 'NASDAQ';

const url = `https://www.tradingview.com/symbols/${exchange}-${ticker}/financials-cash-flow/`;

console.log(JSON.stringify({
  type: 'cash-flow',
  ticker,
  url,
  exchange
}));
