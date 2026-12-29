# Browser privacy and access

**Scan now** reads one top-level HTTP(S) page after the user opens the extension.
**Monitor this page** starts a scan and watches form changes in that document.
Turn it off to disconnect and clear the record. Full navigation or closing
the tab ends monitoring. A route change expires a manual result and triggers
reassessment only while monitoring. No persistent site allowlist is created.

- activeTab grants temporary access after a user gesture. scripting injects
  the packaged observer into the selected document only. Denial produces
  an incomplete result before any detector request.
- webNavigation supplies navigation events and document identity for stale
  result checks. Chrome can supply full URLs to this API. The extension
  keeps no browsing history. storage holds minimal session state per tab.
- The loopback host grant permits the temporary HTTP adapter. It sends
  the origin (scheme, hostname and port) to 127.0.0.1:8000/detect. Chrome
  host patterns do not restrict ports. The backend may make external
  requests. This path is not the proposed offline browser-v0 detector.
- Only exit.html is web-accessible so a verified document can leave via
  a local page. No remote scripts, fonts or analytics are loaded.
- The observer never reads input values. Only structural summaries enter
  messages. No raw URL, hostname, form data or reasons from the server
  are retained in session records. Browsing history is never stored.

The extension CSP limits connections to the loopback /detect endpoint on
port 8000. The legacy backend may independently contact other services.

## Verification

Run `CHROME_BIN=/opt/helium-browser-bin/helium node tests/extension/privacy.chrome.mjs`
from the repository root with a Chromium build that supports unpacked
extensions. The test copies the extension into a disposable profile and
substitutes an ephemeral loopback port in both the adapter and CSP.
It drives the worker from the packaged popup page using synthetic messages.

The Helium run verified no scan on page load, manual versus monitored form
changes, exactly two origin-only requests for two user actions, no marker
in storage or POST bodies, and session cleanup on stop and navigation.
The same fixture using 127.0.0.2 without a grant yielded UNKNOWN and no POST.
This does not test the actual toolbar gesture, revoking an existing grant
through browser settings, the real detector or the backend's network traffic.
