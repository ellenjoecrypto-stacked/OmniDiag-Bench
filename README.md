# OmniDiag Bench — mobile repair intelligence

Windows setup requires Node.js 24 LTS from https://nodejs.org/. Extract the ZIP, run Install-Bench.cmd and keep the terminal open. If the browser stays closed, visit the printed loopback address. Reopen with %LOCALAPPDATA%\\OmniDiagBench\\Start-Bench.cmd. Stop with Ctrl+C. Removing the installed folder erases local counts; back up the database first if needed.

## Phone workbench
- Choose iPhone (Apple / USB-C / Lightning) or Android (Samsung, Pixel, Other). The family is a guide filter, not proof of hardware identity or exact repair compatibility.
- Complete the physical safety intake. Unknown condition, liquid, unusual heat, swelling, and damage stop normal phone checks and recording. The tool cannot inspect a device; this is technician-attested.
- Choose the symptom: power, boot, display, storage, crashes, USB, audio, camera, Wi-Fi/data, cellular, battery, official firmware and parts/service preparation.
- Each detailed mobile guide provides non-invasive checks, a decision route, explicit retest conditions, limits and official vendor references. Use the exact manufacturer's model manual before service. Never mark unavailable or incomplete checks as passing.
- The workbench intentionally makes no device commands, no scan of files, no account/lock bypass, no automatic repairs, and no network/cloud calls. It can guide manufacturer-approved service; technician must actually conduct that service.
- Confirm actual completed retest; record passed only if **all** listed criteria passed. An unconfirmed save uses the same receipt rather than increasing the learning count twice.
- The ranking is local Beta(2,2) smoothing: (passes + 2) / (retests + 4). It is not proof a guide is effective or that a particular part is broken. Results stay in a local SQLite DB, grouped by platform/family/topic/guide with opaque receipt IDs.

## Local developer API (v1)
Run `node bench/server.mjs --developer` from the extracted folder. Use the printed base URL and Authorization header `Bearer <session token>` only on a trusted local workstation. Any local user able to access the page can obtain a session token.

- GET /v1/catalog lists allowed models, topics by platform and safety intake statuses.
- POST /v1/guides accepts application/json mobile example:
  `{"platform":"android","model":"Samsung","topic":"display","hazard":"none"}`.
  Mobile requests require an explicitly attested hazard status. Non-mobile requests omit hazard.
- POST /v1/retest accepts the same fields plus `guide` (returned guide ID), `passed` boolean, `completed:true`, and unique UUIDv4 `receipt`. Retrying the exact receipt is idempotent. Changing its context/guide/outcome returns 409. Unknown/hazardous phone intake returns 409 with a hold reason; no learning record.
- The older five-field retest request is intentionally rejected, so unconfirmed duplicate deliveries cannot silently increment a result. Historical aggregate rows remain intact. No personally identifying fields are accepted.

## Test
Node.js 24: `node --test tests/*.test.mjs`. Tests use fresh temporary local databases and synthetic bench cases, not actual devices. Windows installation and physical-device behavior still require validation. External references require internet.

## Optional USB host snapshot
The local Check connected USB devices button requests a read-only Windows PnP (`Get-PnpDevice -PresentOnly`) or Linux sysfs snapshot. It reports only low-level vendor and product IDs and coarse host status for Apple, Samsung or Google vendor entries. It does not identify the exact phone, distinguish modes, count physical devices, prove a fault or authenticate an owner; those vendors also make non-phone devices. No instance/serial strings, contents, raw logs, USB commands or device writes are returned or stored. No polling. On unsupported hosts or errors, use the manufacturer's supported diagnostics; a charge-only cable can yield no data enumeration. The endpoint requires a local session token and POST `/v1/usb` with {"confirm":true,"hazard":"none"} after safety intake. Primary references: https://learn.microsoft.com/en-us/powershell/module/pnpdevice/get-pnpdevice ; https://docs.kernel.org/admin-guide/abi-testing.html ; https://usb-ids.gowdy.us/read/UD . Windows execution and physical-device scanning remain unverified.

## Expert team
Jade now routes the selected symptom to a local specialist roster covering iPhone, Android, power/hardware, connectivity, official software recovery, verification and PCs. Every matching phone guide is visible, with role labels and its original vendor reference; PC results remain capped at three. The roles are rule-based, not separately hosted LLMs. See [expert team and release gates](docs/EXPERT-TEAM.md). Physical testing and customer authorization remain essential.

## Repair resource library
The bench now includes curated first-party manuals, diagnostic utilities, supported service and privacy-preparation references with review dates and boundaries. Source priority depends on selected platform, manufacturer family and symptom. Motorola, Lenovo and OnePlus Android families, plus Lenovo PC and Surface, now have separate resource routes. These are direct links and original summaries, not scraped vendor instructions or automatic vendor-tool integrations. An independent iFixit reference is link-only; see [resource review](docs/RESOURCE-REVIEW.md).

Developer API: POST `/v1/resources` accepts the same validated context as `/v1/guides`, requires the same local bearer token, and enforces phone safety intake. It only returns stored reference metadata, without opening URLs, executing tools, or writing learning results.
