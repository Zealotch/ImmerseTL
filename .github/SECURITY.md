# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `2.8.x` | Supported |
| `< 2.8.0` | Unsupported |

## Security & Privacy Guarantees

- **Strict Safe DOM Architecture:** Runtime scripts use 100% pure DOM APIs (`0 innerHTML`, `0 DOMParser`, `0 eval`, `0 new Function`) and ship unminified with zero obfuscation for straightforward code review.
- **Zero Telemetry & No Accounts:** ImmerseTL does not collect personal data, browsing history, or analytics, and never requires accounts or API keys. See [PRIVACY.md](PRIVACY.md) for full network and storage details.
- **Scoped Page Bridge (`world: "MAIN"`):** `content/yt-track-bridge.js` and `src/captions/track-hygiene.js` run in YouTube's main world solely to read active caption track metadata and synchronize YouTube player caption selection via JSON-serialized events across the isolated content-script boundary.

## Reporting a Vulnerability

Please **do not** open a public GitHub Issue for security vulnerabilities.

Instead, report security issues privately using **GitHub Private Vulnerability Reporting**:
1. Open the **Security** tab of this repository.
2. Click **Report a vulnerability** and provide reproduction steps, affected browser/version, and impact details.

We aim to acknowledge new reports within **72 hours** and coordinate a fix before public disclosure.
