/**
 * dev-browser script: Extract Dividends data from TradingView.
 *
 * Usage (via scraper.js):
 *   node src/scripts/dividends.js <ticker>
 *
 * TradingView URL pattern:
 *   https://www.tradingview.com/symbols/{EXCHANGE}-{TICKER}/financials-dividends/
 */

const ticker = process.argv[2];
if (!ticker) {
  console.error('Usage: node dividends.js <TICKER>');
  process.exit(1);
}

const exchange = process.argv[3] || 'NASDAQ';

const url = `https://www.tradingview.com/symbols/${exchange}-${ticker}/financials-dividends/`;

console.log(JSON.stringify({
  type: 'dividends',
  ticker,
  url,
  exchange
}));
