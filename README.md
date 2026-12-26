# Download Contract

A local React/TypeScript lab for testing an overlooked export contract: **same filename and row count are not proof of correct data**. Two synthetic CSV downloads both suggest `report.csv` but contain different record IDs and totals. No accounts, upload, external service, or customer data.

## Run locally

Requires Node.js 24+ and npm. Tested on Linux; the commands are intended to be cross-platform.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Download the South CSV, select North as expected, then choose the downloaded file and run the check. The name and row count can match while SHA-256 and exact record IDs fail. Select South and rerun to see the positive control. If your browser adds a collision-avoidance suffix to the local filename, the strict filename check deliberately reports that discrepancy separately from the contents.

## Contract utility

`src/contract.ts` exports a strict UTF-8 CSV parser, exact-byte SHA-256, and `validateExport(filename, bytes, contract)`. The contract specifies the expected filename, headers, ordered unique IDs, and independently supplied SHA-256. It rejects malformed quoting, inconsistent columns and invalid UTF-8. Quoted commas/newlines, escaped quotes, CRLF/LF and an optional BOM are supported. This intentionally checks byte equality (even changed line endings mismatch); applications that need semantic equivalence should define their own canonicalization instead.

`src/save-unique.ts` is a Node helper for retaining multiple same-name files. It atomically reserves paths with exclusive creation, adds numeric suffixes, and rejects unsafe path components. The caller must supply a trusted, existing directory. It does not expose a server endpoint and is not included in the browser bundle.

## Verification

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Set `CHROMIUM_EXECUTABLE` if you have a compatible local Chromium binary and do not want to install another copy. Browser tests exercise real Blob downloads from the production preview, compare downloaded bytes against fixed references, preserve both same-name files, and verify the UI at 1440, 390 and 320 px. Unit controls cover malformed CSV, invalid UTF-8, same IDs with changed values, wrong filename, duplicate records, and concurrent unique file creation. The browser test proves the fixture behavior rather than claiming that Playwright or browsers overwrite by default.

## Limitations

This test lab does not certify CSV safety, schema validation for arbitrary business data, real customer exports, actual download managers, browser security, or accessibility. SHA-256 proves exact bytes only relative to the independently specified trusted reference; hashes produced from the downloaded copy itself do not establish correctness. The fixture's ordered IDs are a deliberate contract, not a universal CSV rule. Use only non-sensitive local data; demo file size limit 2 MB. No production service or Firefox/Safari/Windows behavior was verified.

Related background: [Playwright download API](https://playwright.dev/docs/downloads), [same-name Playwright MCP download fix](https://github.com/microsoft/playwright/pull/44011), and [response-body report](https://github.com/microsoft/playwright/issues/42862). This is an independent lab, not a reproduction or a fix of those upstream issues.

AI assisted with the implementation, tests, and documentation.
