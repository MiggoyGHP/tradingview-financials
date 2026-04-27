# TradingView Financial Scraper + Sector Comparator

Scrape financial statements from TradingView and compare sector peers. Built for deep-dive sector analysis — identify value plays, growth leaders, and AI-disrupted companies.

## Features

- **7 financial statement scrapers**: Income Statement, Balance Sheet, Cash Flow, Statistics/Ratios, Dividends, Earnings, Revenue Breakdown
- **ETF holdings resolution**: Automatically resolve ETF constituents from TradingView's holdings pages
- **Sector comparison engine**: Extract key metrics, rank companies, generate comparison tables
- **CSV export**: Ready for slides/Excel analysis
- **13 pre-configured sector ETFs**: IGV, XLK, QQQ, SMH, XLF, XLV, XLI, XLY, XLP, XLE, XLU, XLRE, XLC

## Project Structure

```
tradingview-financials/
├── package.json
├── README.md
├── config/
│   └── sectors.json              # Predefined sector/ETF lists
├── src/
│   ├── index.js                  # Main CLI entry point
│   ├── scraper.js                # Core scraping orchestrator
│   ├── scripts/
│   │   ├── income-statement.js   # dev-browser script for income statement
│   │   ├── balance-sheet.js      # dev-browser script for balance sheet
│   │   ├── cash-flow.js          # dev-browser script for cash flow
│   │   ├── statistics.js         # dev-browser script for statistics & ratios
│   │   ├── dividends.js          # dev-browser script for dividends
│   │   ├── earnings.js           # dev-browser script for earnings
│   │   └── revenue.js            # dev-browser script for revenue
│   ├── etf-resolver.js           # Resolve ETF holdings to ticker list
│   ├── comparator.js             # Sector ranking & comparison engine
│   ├── exporters/
│   │   ├── json.js               # JSON export
│   │   └── csv.js                # CSV export for slides
│   └── utils.js                  # Number parsing, formatting helpers
├── output/
│   ├── raw/                      # Per-ticker raw data (JSON)
│   └── comparisons/              # Sector comparison reports (CSV/JSON)
└── tickers.txt                   # Optional: custom ticker list
```

## CLI Usage

```bash
# Scrape all financials for a single ticker
node src/index.js scrape AAPL

# Scrape all financials for multiple tickers
node src/index.js scrape MSFT CRM WDAY ADBE

# Scrape from a text file
node src/index.js scrape --file tickers.txt

# Resolve ETF holdings (get ticker list from TradingView)
node src/index.js etf IGV

# Compare/rank all scraped tickers (generates CSV for slides)
node src/index.js compare

# Full pipeline: resolve ETF → scrape → compare
node src/index.js pipeline IGV

# List available ETFs
node src/index.js list-etfs

# List scraped tickers
node src/index.js list-tickers
```

## Workflow

### 1. Resolve ETF Holdings
```bash
node src/index.js etf IGV
```
This shows the TradingView holdings URL and provides the firecrawl-instruct prompt to extract the constituent tickers.

### 2. Scrape Financials
```bash
node src/index.js scrape MSFT CRM ADBE ORCL WDAY
```
This creates scrape manifests for each ticker with URLs and prompts for firecrawl-instruct.

### 3. Compare & Export
```bash
node src/index.js compare
```
Generates a comparison table and exports CSV/JSON to `output/comparisons/`.

## Comparison Output

The comparator produces a table with these key metrics:

| Metric | Description |
|--------|-------------|
| Revenue (TTM) | Trailing twelve months revenue |
| Rev Growth % | Year-over-year revenue growth |
| Gross Margin | Gross Profit / Revenue |
| Operating Margin | Operating Income / Revenue |
| Net Margin | Net Income / Revenue |
| Net Income (TTM) | Trailing twelve months net income |
| NI Growth % | Year-over-year net income growth |
| Free Cash Flow | Operating CF - CapEx |
| FCF Growth % | Year-over-year FCF growth |
| EBITDA | Earnings before interest, taxes, depreciation |
| P/E | Price-to-Earnings ratio |
| Market Cap | Market capitalization |

## Adding New ETFs

Edit `config/sectors.json` to add more ETFs:

```json
{
  "etfs": {
    "NEW_ETF": {
      "name": "ETF Name",
      "symbol": "EXCHANGE:SYMBOL",
      "url": "https://www.tradingview.com/symbols/EXCHANGE-SYMBOL/holdings/",
      "sector": "Sector Name"
    }
  }
}
```

## Requirements

- Node.js 14+
- Access to firecrawl-instruct skill for web scraping
