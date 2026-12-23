# ImplementIQ

AI-assisted tooling for SAP implementation teams. It checks legacy master data before an S/4HANA migration and explains what needs fixing.

**Status:** work in progress. Module 1 (data readiness) runs locally. Modules 2 and 3 are planned.

## What works today

- Vendor master data model (SAP CAP) with a sample dataset containing deliberate errors
- Rules engine that finds missing fields, invalid GSTIN/IFSC/email formats, duplicates and non-standard city names
- SAPUI5 screen (Horizon dark theme) with highlighted error cells, readiness percentage, issues-by-type chart, filter and CSV export

## Benchmark (synthetic data)

500 generated vendors with 120 planted errors across 7 error types.
Result: 120/120 detected, 0 false alarms, 0 misses. validate() takes about 95 ms locally.

This measures that the rules work as designed. It does not measure accuracy on real company data.

![Errors highlighted](docs/screenshots/02-errors.png)

## Planned

- AI-suggested fixes for each issue
- Fit-gap analyzer (requirement to SAP standard process, using RAG over SAP Help documentation)
- UAT test case generator
- Deployment to SAP BTP

## Tech stack

SAP CAP (Node.js), SAPUI5 / Fiori, SQLite (local), OData V4

## Run locally

    npm install
    cds watch

Then open http://localhost:4004/implementiq/index.html and click "Find errors".

## Limitations

- Sample data is fictional
- GSTIN is checked for format only, not the checksum digit
- The city check uses a small list of old city names
- Prototype for learning, not a production tool
