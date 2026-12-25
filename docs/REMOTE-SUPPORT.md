# Attended remote assistance — OmniDiag
## Selected tool: DWService
DWService's official commercial-use FAQ describes a no-cost tier limited to 6 Mbps. It supports browser access and a temporary run-only agent on supported Windows and Mac computers. No guaranteed throughput or availability. Its paid API is not integrated and no account or payment is required by OmniDiag. TeamViewer free is not licensed for commercial repair work; do not misrepresent shop work as personal use.

## Customer-initiated flow
1. Verify the customer's identity, authorization, requested device and limited repair scope out of band; confirm the technician identity with the customer.
2. Use the new Remote support panel to open the provider's official download or portal after attesting the agreed support request. Customer obtains the official agent directly and chooses **Run**, not permanent installation. Unattended access must stay off. No automatic enrollment, background service, code capture, or embedded API.
3. Customer confirms the specific temporary session in the provider interface. The technician uses only the provider portal. Never put temporary session credentials, passwords, device IDs, private screen content or file paths in OmniDiag's learning database or chat records.
4. Prefer view-only; obtain the customer's separate permission before taking control. Limit action to the agreed task. Do not open private content, shell, transfer files, save passwords, record the screen, or modify security settings by default.
5. End the session, ask the customer to close the temporary agent, and verify the connection is gone. Do not leave persistent credentials or unattended access.
6. The new UI only opens official websites. It does not control remote hosts or assert a session is active, completed, secure, licensed, or tested. Review current provider terms, customer privacy requirements, and the actual provider confirmation before offering this commercially.

## Alternatives and remaining gaps
- Quick Assist is a Windows IT support alternative; Microsoft restricts its macOS version to Microsoft Support. Follow organization policy.
- RustDesk OSS is a potential self-hosted alternative, but infrastructure and maintenance would be required. No server is deployed or exposed.
- Next release gate: complete native Windows and Mac install receipts; connect a shop-owned Android and iPhone, compare each vendor diagnostic, validate genuine update availability and after-service version, and test a time-limited remote session with a consenting test user. Measure latency and disconnect behavior; no claims of superior performance or full device-repair parity until verified.
- Native iPhone automatic firmware writing, full phone backup/restore, deleted-data recovery, certified install/signing and physical repair testing remain outstanding. Official vendor-tool handoffs are not automated repairs.

## Official references (checked Dec. 24, 2026)
- https://docs.dwservice.net/docs/site/basic-definitions/commercial-use/
- https://docs.dwservice.net/docs/site/basic-definitions/run-the-agent/
- https://www.dwservice.net/en/terms-and-conditions.html
- https://www.dwservice.net/en/download.html
- https://www.teamviewer.com/en/global/support/knowledge-base/teamviewer-classic/licensing/personal-use/commercial-use-suspected/
- https://learn.microsoft.com/en-us/windows/client-management/client-tools/quick-assist
- https://support.microsoft.com/en-us/windows/apps/solve-pc-problems-remotely-using-quick-assist
