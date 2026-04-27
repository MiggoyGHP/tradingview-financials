/**
 * JSON Exporter
 *
 * Exports scraped financial data and comparison results as JSON files.
 */

const fs = require('fs');
const path = require('path');
const { timestamp } = require('../utils');

/**
 * Export comparison results as JSON.
 * @param {Array<Object>} comparisonResults - Array of metric objects from comparator
 * @param {string} label - Optional label for the filename (e.g., "IGV-software")
 * @returns {string} Path to saved file
 */
function exportJSON(comparisonResults, label = 'comparison') {
  const dir = path.join(__dirname, '..', '..', 'output', 'comparisons');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const filepath = path.join(dir, `${label}_${timestamp()}.json`);

  const exportData = {
    exportedAt: new Date().toISOString(),
    totalCompanies: comparisonResults.length,
    companies: comparisonResults.map(r => ({
      ticker: r.ticker,
      company: r.company,
      metrics: {
        revenue: r.revenue,
        revenueGrowth: r.revenueGrowth,
        grossMargin: r.grossMargin,
        operatingMargin: r.operatingMargin,
        netMargin: r.netMargin,
        netIncome: r.netIncome,
        netIncomeGrowth: r.netIncomeGrowth,
        freeCashFlow: r.freeCashFlow,
        fcfGrowth: r.fcfGrowth,
        ebitda: r.ebitda,
        peRatio: r.peRatio,
        marketCap: r.marketCap
      }
    }))
  };

  fs.writeFileSync(filepath, JSON.stringify(exportData, null, 2), 'utf-8');
  console.log(`   💾 JSON exported to: ${filepath}`);
  return filepath;
}

module.exports = { exportJSON };
