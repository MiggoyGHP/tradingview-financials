/**
 * Utility functions for number parsing, formatting, and general helpers.
 */

/**
 * Parse a financial value string into a number.
 * Handles formats like:
 *   "1,234,567" → 1234567
 *   "1.23B" → 1230000000
 *   "1.23M" → 1230000
 *   "1.23K" → 1230
 *   "1.23%" → 0.0123 (or kept as percentage)
 *   "N/A", "-", "" → null
 *   "(1,234)" → -1234 (parentheses indicate negative)
 */
function parseFinancialValue(str) {
  if (!str || str === 'N/A' || str === '-' || str === '' || str === '—') return null;

  let s = String(str).trim();

  // Handle parentheses for negative numbers: (1,234) → -1234
  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1);
  }

  // Remove commas
  s = s.replace(/,/g, '');

  // Detect suffix multipliers
  let multiplier = 1;
  const upper = s.toUpperCase();
  if (upper.endsWith('B')) {
    multiplier = 1_000_000_000;
    s = s.slice(0, -1);
  } else if (upper.endsWith('M')) {
    multiplier = 1_000_000;
    s = s.slice(0, -1);
  } else if (upper.endsWith('K')) {
    multiplier = 1_000;
    s = s.slice(0, -1);
  } else if (upper.endsWith('%')) {
    // Keep as percentage value (e.g., 25.5 → 25.5)
    s = s.slice(0, -1);
  }

  const num = parseFloat(s);
  if (isNaN(num)) return null;

  const result = num * multiplier;
  return negative ? -result : result;
}

/**
 * Format a number for display in comparison tables.
 */
function formatDisplayValue(value, decimals = 2) {
  if (value === null || value === undefined) return 'N/A';

  const abs = Math.abs(value);
  let formatted;

  if (abs >= 1_000_000_000_000) {
    formatted = (value / 1_000_000_000_000).toFixed(decimals) + 'T';
  } else if (abs >= 1_000_000_000) {
    formatted = (value / 1_000_000_000).toFixed(decimals) + 'B';
  } else if (abs >= 1_000_000) {
    formatted = (value / 1_000_000).toFixed(decimals) + 'M';
  } else if (abs >= 1_000) {
    formatted = (value / 1_000).toFixed(decimals) + 'K';
  } else {
    formatted = value.toFixed(decimals);
  }

  return formatted;
}

/**
 * Format a percentage value.
 */
function formatPercent(value, decimals = 1) {
  if (value === null || value === undefined) return 'N/A';
  return value.toFixed(decimals) + '%';
}

/**
 * Format a ratio (like P/E) with 1 decimal.
 */
function formatRatio(value) {
  if (value === null || value === undefined) return 'N/A';
  return value.toFixed(1) + 'x';
}

/**
 * Sleep for a given number of milliseconds.
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Get current timestamp string for filenames.
 */
function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

/**
 * Extract ticker from a TradingView URL path.
 * e.g., "/symbols/NASDAQ-AAPL/" → "AAPL"
 */
function extractTickerFromUrl(url) {
  const match = url.match(/\/symbols\/[A-Z]+-([A-Z]+)/);
  return match ? match[1] : null;
}

module.exports = {
  parseFinancialValue,
  formatDisplayValue,
  formatPercent,
  formatRatio,
  sleep,
  timestamp,
  extractTickerFromUrl
};
