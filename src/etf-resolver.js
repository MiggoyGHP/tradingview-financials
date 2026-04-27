/**
 * ETF Holdings Resolver
 *
 * Resolves ETF holdings by scraping TradingView's holdings page.
 * Uses the firecrawl-instruct skill to navigate to the ETF's profile/holdings page
 * and extract the list of constituent tickers with their weights.
 *
 * TradingView holdings URL pattern:
 *   https://www.tradingview.com/symbols/{EXCHANGE}-{ETF_SYMBOL}/holdings/
 *
 * For ETFs like IGV (NYSEARCA:IGV):
 *   https://www.tradingview.com/symbols/NYSEARCA-IGV/holdings/
 */

const fs = require('fs');
const path = require('path');
const { sleep, timestamp } = require('./utils');

// Load ETF config
const sectorsConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'config', 'sectors.json'), 'utf-8')
);

/**
 * Get ETF info from config by ticker.
 */
function getETFInfo(etfTicker) {
  const etf = sectorsConfig.etfs[etfTicker.toUpperCase()];
  if (!etf) {
    throw new Error(`ETF "${etfTicker}" not found in config/sectors.json. Available: ${Object.keys(sectorsConfig.etfs).join(', ')}`);
  }
  return etf;
}

/**
 * Resolve ETF holdings by scraping TradingView's holdings page.
 *
 * This function returns instructions for the firecrawl-instruct skill to:
 * 1. Navigate to the ETF's holdings page
 * 2. Extract the holdings table (ticker, name, weight %)
 * 3. Return the list of tickers
 *
 * @param {string} etfTicker - ETF ticker symbol (e.g., "IGV")
 * @returns {Promise<Array<{ticker: string, name: string, weight: number}>>}
 */
async function resolveETFHoldings(etfTicker) {
  const etfInfo = getETFInfo(etfTicker);
  const url = etfInfo.url;

  console.log(`\n📋 Resolving holdings for ${etfTicker} (${etfInfo.name})...`);
  console.log(`   URL: ${url}`);

  // The actual scraping is done by the firecrawl-instruct skill.
  // This module provides the instructions and parses the result.
  // The scraper orchestrator will call this and then use firecrawl-instruct.

  return {
    etf: etfTicker,
    etfInfo,
    url,
    // Placeholder - actual resolution happens via firecrawl-instruct in the orchestrator
    instructions: {
      url,
      prompt: `Navigate to the holdings page. Find the holdings table showing all constituent stocks with their ticker symbols, company names, and weight percentages. Extract ALL rows from the table. Return the data as a JSON array of objects with fields: ticker (the stock symbol), name (company name), weight (percentage as a number). Include every holding listed.`,
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            ticker: { type: 'string' },
            name: { type: 'string' },
            weight: { type: 'number' }
          }
        }
      }
    }
  };
}

/**
 * Save resolved holdings to a JSON file.
 */
function saveHoldings(etfTicker, holdings) {
  const dir = path.join(__dirname, '..', 'output', 'raw');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const filepath = path.join(dir, `_holdings_${etfTicker}_${timestamp()}.json`);
  fs.writeFileSync(filepath, JSON.stringify(holdings, null, 2), 'utf-8');
  console.log(`   💾 Holdings saved to: ${filepath}`);
  return filepath;
}

/**
 * Load previously saved holdings for an ETF.
 */
function loadHoldings(etfTicker) {
  const dir = path.join(__dirname, '..', 'output', 'raw');
  if (!fs.existsSync(dir)) return null;

  const files = fs.readdirSync(dir)
    .filter(f => f.startsWith(`_holdings_${etfTicker}_`))
    .sort()
    .reverse();

  if (files.length === 0) return null;

  const filepath = path.join(dir, files[0]);
  return JSON.parse(fs.readFileSync(filepath, 'utf-8'));
}

/**
 * Get all configured ETF tickers.
 */
function getAvailableETFs() {
  return Object.keys(sectorsConfig.etfs).map(ticker => ({
    ticker,
    name: sectorsConfig.etfs[ticker].name,
    sector: sectorsConfig.etfs[ticker].sector
  }));
}

module.exports = {
  resolveETFHoldings,
  saveHoldings,
  loadHoldings,
  getETFInfo,
  getAvailableETFs
};
