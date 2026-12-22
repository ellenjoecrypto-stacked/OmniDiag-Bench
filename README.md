# OmniDiag Bench

Windows setup requires Node.js 24 LTS from https://nodejs.org/. Extract the ZIP, run Install-Bench.cmd and keep the terminal open. If the browser stays closed, visit the printed loopback address. Reopen with %LOCALAPPDATA%\OmniDiagBench\Start-Bench.cmd. Stop with Ctrl+C. Remove the installed folder to uninstall and erase local counts.

This standalone companion uses the OmniDiag repair playbook. It has no device control, cloud inference or automated fixes. Choose the platform, family and symptom. Follow the linked source for the exact hardware. After a real retest, record its result once. Each result updates an online Bayesian model for that combination and guide. Ranking uses (passes + 2) / (retests + 4). Counts are subjective, can be biased and do not establish effectiveness. Unmatched cases stay empty. External links require internet.

## Local developer API

Run node bench/server.mjs --developer from the extracted folder. Use the printed base URL and Authorization header with Bearer followed by the session token. Use only on a trusted workstation. Any local user able to access the page can obtain a session token.

* GET /v1/catalog lists allowed platforms, families and symptoms.
* POST /v1/guides accepts application/json with {"platform":"android","model":"Samsung","topic":"system"} and returns ranked guide records with id, note, limit, url, passed, total and rank.
* POST /v1/retest accepts the same fields plus "guide" with a returned id and "passed" with a boolean. Each request increments the count. Do not retry automatically.

SQLite stores aggregate counts only. Do not enter identifiers. Server access stays on loopback. No credentials or setup for the main shop server are needed.
