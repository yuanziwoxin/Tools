# Security Policy

## Supported versions

Each tool in this repository is versioned independently. Security fixes are
provided for the latest released version of each tool only.

| Tool | Supported version | Release tag pattern |
| --- | --- | --- |
| MindMap | latest release | `mind-map@v*` |
| JSON Toolkit | latest release | `json-toolkit@v*` |
| Schedule Manager | latest release | `schedule-manager@v*` |

Older tags are kept for reference and are not actively patched.

## Reporting a vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Use GitHub's private vulnerability reporting:

1. Open the **Security** tab of the repository.
2. Click **Report a vulnerability**.
3. Describe the issue with as much detail as possible.

If private reporting is not available, contact the maintainer at
**yuanziwoxin@gmail.com**.

Please include:

- The affected tool and version (for example `mind-map 1.0.0`).
- A description of the vulnerability and its impact.
- Steps to reproduce or a proof of concept.
- Any suggested mitigation.

## What to expect

- Acknowledgement of your report within a few days.
- An assessment of the issue and a plan for a fix.
- Credit in the release notes once a fix is published, unless you prefer to
  remain anonymous.

## Scope

All tools run locally in the browser with no backend service and no telemetry.
Typical security concerns in scope include cross-site scripting through
imported files, unsafe handling of untrusted content, and dependency or
workflow supply-chain issues in the repository tooling.
