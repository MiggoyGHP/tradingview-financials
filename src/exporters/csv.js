/**
 * CSV Exporter
 *
 * Exports comparison results as CSV files ready for slides/Excel analysis.
 *
 * Output columns:
 *   Ticker, Company, Revenue (TTM), Rev Growth %, Gross Margin, Operating Margin,
 *   Net Margin, Net Income (TTM), NI Growth %, Free Cash Flow, FCF Growth %,
 *   EBITDA, P/E, Market Cap
 */

const fs = require('fs');
const path = require('path');
const { formatDisplayValue, formatPercent, formatRatio, timestamp } = require('../utils');

/**
 * Escape a CSV field value.
 */
function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

/**
 * Format a metric value for CSV display.
 */
function formatCSVMetric(value, type = 'number') {
  if (value === null || value === undefined) return 'N/A';

  switch (type) {
    case 'percent':
      return value.toFixed(1) + '%';
    case 'ratio':
      return value.toFixed(1) + 'x';
    case 'number':
    default:
      return formatDisplayValue(value, 2);
  }
}

/**
 * Export comparison results as CSV.
 * @param {Array<Object>} comparisonResults - Array of metric objects from comparator
 * @param {string} label - Optional label for the filename (e.g., "IGV-software")
 * @returns {string} Path to saved file
 */
function exportCSV(comparisonResults, label = 'comparison') {
  const dir = path.join(__dirname, '..', '..', 'output', 'comparisons');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const filepath = path.join(dir, `${label}_${timestamp()}.csv`);

  // CSV Header
  const headers = [
    'Ticker',
    'Company',
    'Revenue (TTM)',
    'Rev Growth %',
    'Gross Margin',
    'Operating Margin',
    'Net Margin',
    'Net Income (TTM)',
    'NI Growth %',
    'Free Cash Flow',
    'FCF Growth %',
    'EBITDA',
    'P/E',
    'Market Cap'
  ];

  // Build rows
  const rows = comparisonResults.map(r => [
    csvEscape(r.ticker),
    csvEscape(r.company),
    formatCSVMetric(r.revenue),
    formatCSVMetric(r.revenueGrowth, 'percent'),
    formatCSVMetric(r.grossMargin, 'percent'),
    formatCSVMetric(r.operatingMargin, 'percent'),
    formatCSVMetric(r.netMargin, 'percent'),
    formatCSVMetric(r.netIncome),
    formatCSVMetric(r.netIncomeGrowth, 'percent'),
    formatCSVMetric(r.freeCashFlow),
    formatCSVMetric(r.fcfGrowth, 'percent'),
    formatCSVMetric(r.ebitda),
    formatCSVMetric(r.peRatio, 'ratio'),
    formatCSVMetric(r.marketCap)
  ]);

  // Build CSV content
  const csvContent = [
    headers.join(','),
    ...rows.map(row => row.join(','))
  ].join('\n');

  fs.writeFileSync(filepath, csvContent, 'utf-8');
  console.log(`   💾 CSV exported to: ${filepath}`);
  return filepath;
}

module.exports = { exportCSV };
