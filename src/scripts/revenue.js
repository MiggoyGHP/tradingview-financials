/**
 * dev-browser script: Extract Revenue data from TradingView.
 *
 * Usage (via scraper.js):
 *   node src/scripts/revenue.js <ticker>
 *
 * TradingView URL pattern:
 *   https://www.tradingview.com/symbols/{EXCHANGE}-{TICKER}/financials-income-statement/
 *
 * Note: Revenue is part of the income statement, but TradingView has a dedicated
 * revenue breakdown page for some tickers.
 *   https://www.tradingview.com/symbols/{EXCHANGE}-{TICKER}/financials-revenue/
 */

const ticker = process.argv[2];
if (!ticker) {
  console.error('Usage: node revenue.js <TICKER>');
  process.exit(1);
}

const exchange = process.argv[3] || 'NASDAQ';

const url = `https://www.tradingview.com/symbols/${exchange}-${ticker}/financials-revenue/`;

console.log(JSON.stringify({
  type: 'revenue',
  ticker,
  url,
  exchange
}));
