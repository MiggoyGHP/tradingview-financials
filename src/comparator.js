/**
 * Sector Comparator Engine
 *
 * Reads scraped financial data from output/raw/ and generates
 * a comparison table with key metrics for sector analysis.
 *
 * Key metrics extracted:
 *   - Revenue (TTM)
 *   - Revenue Growth %
 *   - Gross Margin
 *   - Operating Margin
 *   - Net Margin
 *   - Net Income (TTM)
 *   - Net Income Growth %
 *   - Free Cash Flow
 *   - FCF Growth %
 *   - EBITDA
 *   - P/E Ratio
 *   - Market Capitalization
 */

const fs = require('fs');
const path = require('path');
const { parseFinancialValue, formatDisplayValue, formatPercent, formatRatio } = require('./utils');

/**
 * Extract key metrics from a ticker's scraped data.
 * @param {string} ticker - The ticker symbol
 * @param {Object} data - The combined scraped data object
 * @returns {Object} Extracted metrics
 */
function extractMetrics(ticker, data) {
  const metrics = {
    ticker,
    company: data.company || ticker,
    revenue: null,
    revenueGrowth: null,
    grossMargin: null,
    operatingMargin: null,
    netMargin: null,
    netIncome: null,
    netIncomeGrowth: null,
    freeCashFlow: null,
    fcfGrowth: null,
    ebitda: null,
    peRatio: null,
    marketCap: null,
    // Raw data references
    _rawRevenue: null,
    _rawRevenuePrev: null,
    _rawNetIncome: null,
    _rawNetIncomePrev: null,
    _rawFCF: null,
    _rawFCFPrev: null
  };

  if (!data || !data.statements) return metrics;

  const { statements } = data;

  // --- Extract from Statistics page ---
  if (statistics.statistics && statistics.statistics.data) {
    const stats = statistics.statistics.data;
    for (const item of stats) {
      const metricName = (item.metric || '').toLowerCase();
      const parsed = item.parsed !== undefined ? item.parsed : parseFinancialValue(item.value);

      if (metricName.includes('market capitalization') || metricName.includes('market cap')) {
        metrics.marketCap = parsed;
      } else if (metricName.includes('p/e') || metricName.includes('price/earnings') || metricName === 'pe ratio') {
        metrics.peRatio = parsed;
      } else if (metricName.includes('ebitda')) {
        metrics.ebitda = parsed;
      } else if (metricName.includes('gross margin')) {
        metrics.grossMargin = parsed;
      } else if (metricName.includes('operating margin')) {
        metrics.operatingMargin = parsed;
      } else if (metricName.includes('net margin') || metricName.includes('profit margin')) {
        metrics.netMargin = parsed;
      } else if (metricName.includes('free cash flow') || metricName.includes('fcf')) {
        metrics.freeCashFlow = parsed;
        metrics._rawFCF = parsed;
      } else if (metricName.includes('total revenue') || metricName === 'revenue') {
        metrics.revenue = parsed;
        metrics._rawRevenue = parsed;
      } else if (metricName.includes('net income')) {
        metrics.netIncome = parsed;
        metrics._rawNetIncome = parsed;
      }
    }
  }

  // --- Extract from Income Statement ---
  if (statements['income-statement'] && statements['income-statement'].data) {
    const incomeData = statements['income-statement'].data;

    // Find Total Revenue
    const revenueRow = incomeData.find(r =>
      r.metric && r.metric.toLowerCase().includes('total revenue')
    );
    if (revenueRow && revenueRow.values) {
      const years = Object.keys(revenueRow.values).sort().reverse();
      if (years.length >= 1) {
        metrics.revenue = metrics.revenue || revenueRow.values[years[0]];
        metrics._rawRevenue = revenueRow.values[years[0]];
      }
      if (years.length >= 2) {
        metrics._rawRevenuePrev = revenueRow.values[years[1]];
        if (metrics._rawRevenuePrev && metrics._rawRevenue) {
          metrics.revenueGrowth = ((metrics._rawRevenue - metrics._rawRevenuePrev) / Math.abs(metrics._rawRevenuePrev)) * 100;
        }
      }
    }

    // Find Net Income
    const niRow = incomeData.find(r =>
      r.metric && (r.metric.toLowerCase().includes('net income') || r.metric.toLowerCase().includes('net profit'))
    );
    if (niRow && niRow.values) {
      const years = Object.keys(niRow.values).sort().reverse();
      if (years.length >= 1) {
        metrics.netIncome = metrics.netIncome || niRow.values[years[0]];
        metrics._rawNetIncome = niRow.values[years[0]];
      }
      if (years.length >= 2) {
        metrics._rawNetIncomePrev = niRow.values[years[1]];
        if (metrics._rawNetIncomePrev && metrics._rawNetIncome) {
          metrics.netIncomeGrowth = ((metrics._rawNetIncome - metrics._rawNetIncomePrev) / Math.abs(metrics._rawNetIncomePrev)) * 100;
        }
      }
    }

    // Find EBITDA
    const ebitdaRow = incomeData.find(r =>
      r.metric && r.metric.toLowerCase().includes('ebitda')
    );
    if (ebitdaRow && ebitdaRow.values) {
      const years = Object.keys(ebitdaRow.values).sort().reverse();
      if (years.length >= 1) {
        metrics.ebitda = metrics.ebitda || ebitdaRow.values[years[0]];
      }
    }

    // Calculate Gross Margin
    const grossProfitRow = incomeData.find(r =>
      r.metric && r.metric.toLowerCase().includes('gross profit')
    );
    if (grossProfitRow && grossProfitRow.values && revenueRow && revenueRow.values) {
      const years = Object.keys(grossProfitRow.values).sort().reverse();
      if (years.length >= 1 && revenueRow.values[years[0]]) {
        const gp = grossProfitRow.values[years[0]];
        const rev = revenueRow.values[years[0]];
        if (rev !== 0) {
          metrics.grossMargin = metrics.grossMargin || (gp / rev) * 100;
        }
      }
    }

    // Calculate Operating Margin
    const opIncomeRow = incomeData.find(r =>
      r.metric && (r.metric.toLowerCase().includes('operating income') || r.metric.toLowerCase().includes('operating profit'))
    );
    if (opIncomeRow && opIncomeRow.values && revenueRow && revenueRow.values) {
      const years = Object.keys(opIncomeRow.values).sort().reverse();
      if (years.length >= 1 && revenueRow.values[years[0]]) {
        const oi = opIncomeRow.values[years[0]];
        const rev = revenueRow.values[years[0]];
        if (rev !== 0) {
          metrics.operatingMargin = metrics.operatingMargin || (oi / rev) * 100;
        }
      }
    }

    // Calculate Net Margin
    if (metrics._rawNetIncome && metrics._rawRevenue && metrics._rawRevenue !== 0) {
      metrics.netMargin = metrics.netMargin || (metrics._rawNetIncome / metrics._rawRevenue) * 100;
    }
  }

  // --- Extract from Cash Flow ---
  if (statements['cash-flow'] && statements['cash-flow'].data) {
    const cfData = statements['cash-flow'].data;

    // Find Free Cash Flow
    const fcfRow = cfData.find(r =>
      r.metric && (r.metric.toLowerCase().includes('free cash flow') || r.metric.toLowerCase().includes('fcf'))
    );
    if (fcfRow && fcfRow.values) {
      const years = Object.keys(fcfRow.values).sort().reverse();
      if (years.length >= 1) {
        metrics.freeCashFlow = metrics.freeCashFlow || fcfRow.values[years[0]];
        metrics._rawFCF = fcfRow.values[years[0]];
      }
      if (years.length >= 2) {
        metrics._rawFCFPrev = fcfRow.values[years[1]];
        if (metrics._rawFCFPrev && metrics._rawFCF) {
          metrics.fcfGrowth = ((metrics._rawFCF - metrics._rawFCFPrev) / Math.abs(metrics._rawFCFPrev)) * 100;
        }
      }
    }

    // If no explicit FCF row, try Operating Cash Flow - CapEx
    if (!metrics._rawFCF) {
      const ocfRow = cfData.find(r =>
        r.metric && r.metric.toLowerCase().includes('operating cash flow')
      );
      const capexRow = cfData.find(r =>
        r.metric && (r.metric.toLowerCase().includes('capital expenditure') || r.metric.toLowerCase().includes('capex'))
      );

      if (ocfRow && ocfRow.values) {
        const years = Object.keys(ocfRow.values).sort().reverse();
        if (years.length >= 1) {
          let ocf = ocfRow.values[years[0]];
          let capex = 0;
          if (capexRow && capexRow.values && capexRow.values[years[0]]) {
            capex = Math.abs(capexRow.values[years[0]]);
          }
          metrics.freeCashFlow = ocf - capex;
          metrics._rawFCF = ocf - capex;
        }
      }
    }
  }

  return metrics;
}

/**
 * Compare multiple tickers and generate a ranked comparison table.
 * @param {Array<{ticker: string, data: Object}>} tickerDataList
 * @returns {Array<Object>} Sorted array of metric objects
 */
function compareTickers(tickerDataList) {
  const results = tickerDataList.map(({ ticker, data }) => extractMetrics(ticker, data));

  // Sort by market cap descending (largest first)
  results.sort((a, b) => {
    const capA = a.marketCap || 0;
    const capB = b.marketCap || 0;
    return capB - capA;
  });

  return results;
}

/**
 * Generate a summary text for the comparison.
 */
function generateSummary(comparisonResults) {
  const lines = [];
  lines.push('='.repeat(80));
  lines.push('SECTOR COMPARISON SUMMARY');
  lines.push('='.repeat(80));
  lines.push('');

  if (comparisonResults.length === 0) {
    lines.push('No data available for comparison.');
    return lines.join('\n');
  }

  // Find best/worst performers
  const bestGrowth = comparisonResults.reduce((best, r) =>
    (r.revenueGrowth !== null && r.revenueGrowth > (best.revenueGrowth || -Infinity)) ? r : best
  , comparisonResults[0]);

  const bestMargin = comparisonResults.reduce((best, r) =>
    (r.netMargin !== null && r.netMargin > (best.netMargin || -Infinity)) ? r : best
  , comparisonResults[0]);

  const bestFCF = comparisonResults.reduce((best, r) =>
    (r.freeCashFlow !== null && r.freeCashFlow > (best.freeCashFlow || -Infinity)) ? r : best
  , comparisonResults[0]);

  const lowestPE = comparisonResults.reduce((best, r) =>
    (r.peRatio !== null && r.peRatio > 0 && r.peRatio < (best.peRatio || Infinity)) ? r : best
  , comparisonResults[0]);

  lines.push(`📊 Total Companies: ${comparisonResults.length}`);
  lines.push('');
  lines.push(`🏆 Revenue Growth Leader: ${bestGrowth.ticker} (${bestGrowth.revenueGrowth !== null ? bestGrowth.revenueGrowth.toFixed(1) + '%' : 'N/A'})`);
  lines.push(`🏆 Net Margin Leader: ${bestMargin.ticker} (${bestMargin.netMargin !== null ? bestMargin.netMargin.toFixed(1) + '%' : 'N/A'})`);
  lines.push(`🏆 FCF Leader: ${bestFCF.ticker} (${bestFCF.freeCashFlow !== null ? formatDisplayValue(bestFCF.freeCashFlow) : 'N/A'})`);
  lines.push(`🏆 Value Play (Lowest P/E): ${lowestPE.ticker} (${lowestPE.peRatio !== null ? lowestPE.peRatio.toFixed(1) + 'x' : 'N/A'})`);
  lines.push('');

  // Identify categories
  const growthLeaders = comparisonResults.filter(r => r.revenueGrowth !== null && r.revenueGrowth > 15);
  const valuePlays = comparisonResults.filter(r => r.peRatio !== null && r.peRatio > 0 && r.peRatio < 20 && r.freeCashFlow !== null && r.freeCashFlow > 0);
  const marginPressure = comparisonResults.filter(r => r.netMargin !== null && r.netMargin < 5 && r.revenueGrowth !== null && r.revenueGrowth < 5);

  if (growthLeaders.length > 0) {
    lines.push('🚀 Growth Leaders (>15% rev growth):');
    growthLeaders.forEach(r => lines.push(`   ${r.ticker}: ${r.revenueGrowth.toFixed(1)}% growth, ${r.netMargin !== null ? r.netMargin.toFixed(1) + '% margin' : 'N/A margin'}`));
    lines.push('');
  }

  if (valuePlays.length > 0) {
    lines.push('💰 Value Plays (P/E < 20, positive FCF):');
    valuePlays.forEach(r => lines.push(`   ${r.ticker}: P/E ${r.peRatio.toFixed(1)}x, FCF ${formatDisplayValue(r.freeCashFlow)}`));
    lines.push('');
  }

  if (marginPressure.length > 0) {
    lines.push('⚠️  Margin Pressure (low margin + low growth):');
    marginPressure.forEach(r => lines.push(`   ${r.ticker}: ${r.netMargin.toFixed(1)}% margin, ${r.revenueGrowth.toFixed(1)}% growth`));
    lines.push('');
  }

  lines.push('='.repeat(80));
  return lines.join('\n');
}

module.exports = {
  extractMetrics,
  compareTickers,
  generateSummary
};
