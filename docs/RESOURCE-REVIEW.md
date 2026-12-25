# Repair resource intake and review

Research pass: 2026-12-24 UTC. `shared/repairResources.ts` is a discoverable reference register, not a scraped dataset. Resources are sorted for the selected platform/family and symptom, with OEM guidance before independent references. Each record names its provider, applicability, purpose, limitations and review date; no remote calls are performed by the local bench when finding references.

## Bench priorities

1. Start with exact-device manufacturer instructions and an actual reproducible symptom. For phones, active hazards or unknown exterior condition stop ordinary diagnostics and reference recommendations.
2. Prefer official diagnostics and supported parts/service references that provide a before/after check. Do not treat a generic manual as part compatibility or an automated repair authorization.
3. Independently verify consequential claims before adding a rule. Third-party tools and repair communities are useful but their statements are not proof of physical repair or API availability. Do not execute a tool advertised in a source page.
4. Treat documentation as a link and original summary unless rights are separately confirmed. [iFixit content licensing](https://www.ifixit.com/Info/Licensing) restricts commercial reuse of its published guides; no guide text, screenshots or database are mirrored in OmniDiag.
5. Privacy is part of repair readiness. Vendor software may collect customer data or identifiers; any uploads, credentials or device-writing operations require separate owner consent. A tool that offers multiple modes must not be blindly automated.
6. Preserve an explicit receipt and retest by technician. Report what actually worked rather than claiming a certification, model training, or auto-repair outcome.

## Research-derived product backlog

[Phonecheck's device certification](https://www.phonecheck.com/device-certification) and [diagnostic feature descriptions](https://www.phonecheck.com/diagnostics) describe repeatable component tests, structured history reports and exports. Those are vendor claims, not independently validated performance or evidence of a licensed API for OmniDiag. The useful design pattern is standardized, device-specific baseline and retest records with a separate proof of completion. Future pilot: compare technician time and repeatability against a manual checklist with shop-owned devices; record pass, fail, unavailable and not applicable separately. A cloud report must never include serials or customer data until a separate policy, consent and access-control review is complete. No Phonecheck API or software was imported, purchased or executed.

## Refresh cycle

Discover candidate first-party updates manually or by scheduled public research. Note source URL, check date, applicable device/OS, what changed, limitations, and any rights restrictions. Stage new original records; run compatibility, model-routing, hazard, local HTTP and duplicate-retest regressions before promoting a new version. Never auto-install a tool, deploy an unreviewed change or rewrite source content merely because a source page changed.
