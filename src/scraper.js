/**
 * Scraper Orchestrator
 *
 * Core module that orchestrates scraping financial data from TradingView.
 * Uses the firecrawl-instruct skill to navigate to each financial page
 * and extract table data as structured JSON.
 *
 * For each ticker, it scrapes:
 *   - Income Statement
 *   - Balance Sheet
 *   - Cash Flow
 *   - Statistics & Ratios
 *   - Dividends
 *   - Earnings
 *   - Revenue (breakdown)
 *
 * Each page is scraped using firecrawl-instruct with a prompt that
 * extracts the financial table data.
 */

const fs = require('fs');
const path = require('path');
const { sleep, timestamp } = require('./utils');

/**
 * Get the URL for a specific financial statement page on TradingView.
 */
function getFinancialUrl(ticker, statementType, exchange = 'NASDAQ') {
  const baseUrl = `https://www.tradingview.com/symbols/${exchange}-${ticker}/financials-`;
  const paths = {
    'income-statement': 'income-statement/',
    'balance-sheet': 'balance-sheet/',
    'cash-flow': 'cash-flow/',
    'statistics': 'statistics/',
    'dividends': 'dividends/',
    'earnings': 'earnings/',
    'revenue': 'revenue/'
  };

  if (!paths[statementType]) {
    throw new Error(`Unknown statement type: ${statementType}. Valid: ${Object.keys(paths).join(', ')}`);
  }

  return baseUrl + paths[statementType];
}

/**
 * Get the firecrawl-instruct prompt for extracting data from a financial page.
 */
function getScrapePrompt(statementType, ticker) {
  const prompts = {
    'income-statement': `You are on the TradingView income statement page for ${ticker}. Extract ALL rows from the financial table. The table shows annual income statement data with columns for different fiscal years (typically the most recent 4-5 years). For each row, extract: the metric name (e.g., "Total Revenue", "Gross Profit", "Operating Income", "Net Income", etc.) and the values for each year column. Return the data as a JSON object with structure: { "ticker": "${ticker}", "statement": "income-statement", "currency": "USD", "unit": "millions", "period": "annual", "data": [ { "metric": "Total Revenue", "values": { "2024-12-31": 123456, "2023-12-31": 100000, ... } }, ... ] }. Include ALL rows from the table, do not skip any. Parse all numerical values as numbers (not strings), handling B/M/K suffixes and commas.`,

    'balance-sheet': `You are on the TradingView balance sheet page for ${ticker}. Extract ALL rows from the financial table. The table shows annual balance sheet data with columns for different fiscal years. For each row, extract: the metric name (e.g., "Total Assets", "Total Liabilities", "Total Equity", "Cash & Short Term Investments", etc.) and the values for each year column. Return the data as a JSON object with structure: { "ticker": "${ticker}", "statement": "balance-sheet", "currency": "USD", "unit": "millions", "period": "annual", "data": [ { "metric": "Total Assets", "values": { "2024-12-31": 123456, ... } }, ... ] }. Include ALL rows. Parse all numerical values as numbers.`,

    'cash-flow': `You are on the TradingView cash flow statement page for ${ticker}. Extract ALL rows from the financial table. The table shows annual cash flow data with columns for different fiscal years. For each row, extract: the metric name (e.g., "Operating Cash Flow", "Free Cash Flow", "Capital Expenditure", etc.) and the values for each year column. Return the data as a JSON object with structure: { "ticker": "${ticker}", "statement": "cash-flow", "currency": "USD", "unit": "millions", "period": "annual", "data": [ { "metric": "Operating Cash Flow", "values": { "2024-12-31": 123456, ... } }, ... ] }. Include ALL rows. Parse all numerical values as numbers.`,

    'statistics': `You are on the TradingView statistics page for ${ticker}. Extract ALL key statistics and ratios shown. This page shows metrics like: Market Capitalization, P/E Ratio, EPS (earnings per share), Revenue, Net Income, EBITDA, Gross Margin, Operating Margin, Net Margin, Return on Equity (ROE), Return on Assets (ROA), Debt/Equity, Current Ratio, Free Cash Flow, Dividend Yield, Payout Ratio, etc. Return the data as a JSON object with structure: { "ticker": "${ticker}", "statement": "statistics", "data": [ { "metric": "Market Capitalization", "value": "2.8T", "parsed": 2800000000000 }, { "metric": "P/E Ratio", "value": "35.2", "parsed": 35.2 }, ... ] }. Include ALL statistics shown on the page. For each metric, include both the raw display value AND the parsed numerical value.`,

    'dividends': `You are on the TradingView dividends page for ${ticker}. Extract ALL dividend data shown. This includes: dividend yield, dividend per share, payout ratio, and the dividend history table (ex-date, amount, type). Return the data as a JSON object with structure: { "ticker": "${ticker}", "statement": "dividends", "summary": { "dividendYield": { "value": "0.75%", "parsed": 0.75 }, "dividendPerShare": { "value": "3.00", "parsed": 3.00 }, ... }, "history": [ { "exDate": "2024-11-14", "amount": 0.75, "type": "Cash" }, ... ] }. Include all available dividend history rows.`,

    'earnings': `You are on the TradingView earnings page for ${ticker}. Extract ALL earnings data shown. This includes: EPS (earnings per share) history, revenue history, and any quarterly earnings data. Return the data as a JSON object with structure: { "ticker": "${ticker}", "statement": "earnings", "data": [ { "period": "Q4 2024", "eps": { "estimate": 2.50, "actual": 2.80, "surprise": 12.0 }, "revenue": { "estimate": 60000, "actual": 65000, "surprise": 8.3 } }, ... ] }. Include all available earnings periods.`,

    'revenue': `You are on the TradingView revenue breakdown page for ${ticker}. Extract ALL revenue data shown, including any revenue breakdown by segment, product, or geography. Return the data as a JSON object with structure: { "ticker": "${ticker}", "statement": "revenue", "data": [ { "metric": "Revenue by Segment", "values": { "Cloud": 50000, "Server": 15000, ... } }, ... ] }. Include all available revenue breakdown data.`
  };

  return prompts[statementType] || `Extract all financial data from this TradingView page for ${ticker}. Return as structured JSON.`;
}

/**
 * Get the JSON schema for validating scraped data.
 */
function getScrapeSchema(statementType) {
  // For financial data, we use a flexible schema since the exact metrics vary by ticker
  return {
    type: 'object',
    properties: {
      ticker: { type: 'string' },
      statement: { type: 'string' },
      data: { type: 'array' }
    },
    required: ['ticker', 'statement', 'data']
  };
}

/**
 * Build the firecrawl-instruct action for scraping a financial page.
 */
function buildScrapeAction(ticker, statementType, exchange = 'NASDAQ') {
  const url = getFinancialUrl(ticker, statementType, exchange);

  return {
    type: statementType,
    ticker,
    url,
    exchange,
    prompt: getScrapePrompt(statementType, ticker),
    schema: getScrapeSchema(statementType)
  };
}

/**
 * Scrape all financial statements for a single ticker.
 * Returns an array of scrape actions to be executed by firecrawl-instruct.
 */
function buildAllScrapeActions(ticker, exchange = 'NASDAQ') {
  const statements = [
    'income-statement',
    'balance-sheet',
    'cash-flow',
    'statistics',
    'dividends',
    'earnings',
    'revenue'
  ];

  return statements.map(type => buildScrapeAction(ticker, type, exchange));
}

/**
 * Save scraped data for a ticker to a JSON file.
 */
function saveTickerData(ticker, data) {
  const dir = path.join(__dirname, '..', 'output', 'raw');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const filepath = path.join(dir, `${ticker}_${timestamp()}.json`);
  fs.writeFileSync(filepath, JSON.stringify(data, null, 2), 'utf-8');
  console.log(`   💾 Data saved to: ${filepath}`);
  return filepath;
}

/**
 * Load previously scraped data for a ticker.
 */
function loadTickerData(ticker) {
  const dir = path.join(__dirname, '..', 'output', 'raw');
  if (!fs.existsSync(dir)) return null;

  const files = fs.readdirSync(dir)
    .filter(f => f.startsWith(`${ticker}_`) && !f.startsWith('_holdings_'))
    .sort()
    .reverse();

  if (files.length === 0) return null;

  const filepath = path.join(dir, files[0]);
  return JSON.parse(fs.readFileSync(filepath, 'utf-8'));
}

/**
 * Get all scraped tickers from the output directory.
 */
function getScrapedTickers() {
  const dir = path.join(__dirname, '..', 'output', 'raw');
  if (!fs.existsSync(dir)) return [];

  const files = fs.readdirSync(dir)
    .filter(f => /^[A-Z]+_\d{4}/.test(f) && !f.startsWith('_holdings_'));

  const tickers = new Set();
  for (const file of files) {
    const ticker = file.split('_')[0];
    tickers.add(ticker);
  }

  return Array.from(tickers).sort();
}

/**
 * Get all scraped data files with their tickers.
 */
function getScrapedFiles() {
  const dir = path.join(__dirname, '..', 'output', 'raw');
  if (!fs.existsSync(dir)) return [];

  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.json') && !f.startsWith('_holdings_'))
    .map(f => ({
      ticker: f.split('_')[0],
      filepath: path.join(dir, f),
      filename: f
    }))
    .sort((a, b) => a.ticker.localeCompare(b.ticker));
}

module.exports = {
  getFinancialUrl,
  getScrapePrompt,
  buildScrapeAction,
  buildAllScrapeActions,
  saveTickerData,
  loadTickerData,
  getScrapedTickers,
  getScrapedFiles
};
