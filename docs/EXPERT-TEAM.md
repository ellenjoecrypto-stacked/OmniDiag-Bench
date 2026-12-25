# OmniDiag expert team — local repair bench

**Purpose:** Jade coordinates specialist work and presents evidence-linked alternatives to the technician. In this version, role allocation is deterministic and local; descriptions are not claims of independent LLM execution, device access, automated repair or a new Empire general. Qrows can implement these roles when a capable hosted agent environment is available.

| Specialist | Responsibility | Required evidence | Stop or escalate |
| --- | --- | --- | --- |
| iPhone | Model-aware Apple symptom differential and source review | exact model/software, repeatable baseline, relevant official reference | liquid/swelling/unsafe ports; unsupported devices; data or account risk |
| Android | Separate platform/vendor/model, accessory, software and hardware signals | exact model/software, one variable at a time, manufacturer documentation | unsafe battery, uncertain support, unresolved owner authorization |
| Power & hardware | Non-invasive condition and accessory checks | dry and intact intake, known-good compatible accessory, actual symptom | unusual heat, swollen case, smoke, moisture, exposed conductors |
| Connectivity | Separate host transport, cable, device and service routing | explicit read-only snapshot or technician observation, never a model/ownership inference | unknown USB status, damage or incompatible transport |
| Software & recovery | Prioritize non-destructive options and manufacturer handoffs | owner consent, confirmed exact model and backup/data priority | erase/restore risk, unsupported modification or unresolved access |
| Verification | Require reproducible baseline, explicit retest criteria and one receipt | actual technician-attested completed test, same context, original result | ambiguous evidence, conflicting receipt or failed retest |
| PC | Preserve existing manufacturer-specific PC checks | device-specific supported test | unstable storage or missing model support |

## Control flow

1. Technician selects platform, family and symptom. Device family is not a physical detection result.
2. For phone cases, stop on unknown or hazardous intake before returning normal repair paths or recording retests. Resolve physical safety with appropriate qualified support.
3. Jade returns all matching, sourced phone guides with role labels. Model-specific routes are restricted to selected family. PC ranking remains capped at the original three.
4. Technician establishes baseline, selects the least invasive appropriate check, and reviews the exact vendor reference. Changes to software, accounts, firmware or hardware require separate authorization and appropriate procedures; no device commands are executed here.
5. Compare actual post-service behavior with the agreed retest criteria. Record passed or issue persists only after completion. A UUID receipt permits retries without duplicate learning; conflicting reuse is blocked.
6. Local outcome counts update future sorting. No live training, confidence guarantee or automatic policy changes. Source updates must be reviewed, tested in isolation, and versioned before changing guidance.

## Release gates

- Verify every new guide's first-party source, applicability, safe stop condition and reproducible retest criteria.
- Unique stable guide IDs and explicit vendor filters. Do not infer exact damage from host VID/PID or history.
- Test local-only request/origin guards, unsafe/missing intake, conflicting/duplicate retests, restart persistence, USB parser redaction, and installer dependency manifest.
- Manual Windows/macOS/Linux browser/hardware validation remains separate: known-good cable, charge-only cable, disconnect, supported devices, unsupported host and failed operation. Do not claim device repair from synthetic tests.
- Agent output is guidance; technician and owner retain decision and authorization. No credential extraction, account lock bypass, or arbitrary device commands. Do not upload private customer records, serials or diagnostics without explicit consent and redaction.

## Learning and review

Keep aggregate outcome counts only for coarse platform/family/topic/guide, use smoothed ranking, and preserve failed retests. A high score cannot override safety, exact-device compatibility or customer consent. Do not interpret historical data as a verified causal result. Repeated identical failures warrant escalation rather than looping.
