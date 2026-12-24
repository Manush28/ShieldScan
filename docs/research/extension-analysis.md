# ShieldScan 1.0 — Chrome Extension Architecture and Security Analysis

## 1. Document Information

| Field | Value |
| :--- | :--- |
| **Project** | ShieldScan |
| **Version** | 1.0 |
| **Research Baseline** | v1.0.0 |
| **Baseline Commit** | `3681552` |
| **Analysis Date** | 24 December 2026 |
| **Contributor** | Vineet |
| **Component** | Chrome Extension and Frontend |
| **Analysis Method** | Static Source Code Review |

## 2. Objective

This static review follows a scan from the Chrome tab event to the popup and warning page. It examines extension findings SS-14 through SS-24 and shares two definitions with the backend review. **SS-02** covers the mandatory backend dependency. **SS-07** covers limited webpage context. **SS-17** covers excessive URL information sharing.

The review identifies code paths and possible consequences. No browser trial or performance benchmark was conducted for this document. The backend scoring illustration is a separate offline exercise.

## 3. Existing Extension Architecture

The Manifest V3 extension delegates classification to a Python service on the same computer. The worker receives a URL, requests a verdict, schedules a storage write and updates the browser action. The popup reads the shared result independently. The following diagram shows the control flow for ordinary response objects. Section 17 covers exceptions.

```mermaid
flowchart TD
    A["Tab update"] --> B{"Eligible completed page?"}
    B -->|No| C["Ignore event"]
    B -->|Yes| D["Send URL to local FastAPI"]
    D --> E{"Fetch and JSON parsing succeed?"}
    E -->|No| F["Log error and retain previous result"]
    E -->|Yes| G["Request write to shared result key"]
    G --> H{"Response label"}
    G -.-> I["Popup reads latest stored result"]
    H -->|SAFE| J["Green badge setting"]
    H -->|SUSPICIOUS| K["Orange badge setting"]
    H -->|Other or missing| L["Red badge setting and redirect"]
```

A successful JSON parse can still yield an error object. Badge text is scoped to the tab, while the colour setting is global. Storage completion is not awaited.

## 4. Technology Stack

| Layer | Technology / API | Notes |
| :--- | :--- | :--- |
| **Extension Standard** | Chrome Manifest V3 (`manifest_version: 3`) | Service worker background model (`background.js`). |
| **Background Runtime** | Chrome Extension APIs (`chrome.tabs`, `chrome.storage`, `chrome.action`, `chrome.runtime`) | Uses standard `fetch()` for local HTTP communication. |
| **Frontend Markup & Styling** | HTML5, CSS3 (`popup.html`, `styles.css`, `block.html`) | Vanilla HTML/CSS with no frontend framework or bundler. |
| **Frontend Scripting** | Vanilla JavaScript (ES6+, `async/await`) | Direct DOM manipulation in `popup.js` and an inline `onclick` handler in `block.html`. |
| **Local Backend Interface** | HTTP/JSON over loopback (`http://127.0.0.1:8000`) | Communicates with the local FastAPI service (`backend/main.py`). |

## 5. File Responsibilities

| File | Primary Responsibility | Key Interfaces / Symbols |
| :--- | :--- | :--- |
| `extension/manifest.json` | Declares extension metadata, MV3 service worker, popup entrypoint, API permissions, and host permissions. | `permissions`, `host_permissions`, `background.service_worker`, `action.default_popup` |
| `extension/background.js` | Observes tab completion events, queries the local `/detect` API, stores the latest result, updates action badges, and redirects blocked tabs. | `chrome.tabs.onUpdated.addListener`, `fetch`, `chrome.storage.local.set`, `chrome.action.setBadgeText`, `chrome.action.setBadgeBackgroundColor`, `chrome.tabs.update` |
| `extension/popup.html` | Defines the popup DOM structure for status, URL, risk progress bar, score/confidence, reasons, and explanation. | `#status`, `#url`, `#riskBar`, `#score`, `#reasons`, `#explanation` |
| `extension/popup.js` | Fetches stored scan results on popup open, subscribes to storage changes, and formats risk tiers and textual explanations into the DOM. | `updateUI(res)`, `chrome.storage.local.get`, `chrome.storage.onChanged.addListener` |
| `extension/styles.css` | Provides dark-mode styling (`320px` popup width) and CSS width transitions for the risk bar. | `body`, `.bar`, `#riskBar` |
| `extension/block.html` | Static interstitial page displayed when a tab is redirected away from a flagged URL. | `history.back()` inline button handler |

## 6. Manifest V3 Configuration

The manifest declares version 1.0 and Manifest V3. Chrome starts `background.js` as a classic service worker. The toolbar action opens `popup.html`. There are no declared content scripts, custom icons or custom extension-page security policy. The worker constructs the packaged warning-page URL using `chrome.runtime.getURL`. A browser test should confirm that the warning page opens and its controls work.

## 7. Extension Permissions Analysis

Chrome distinguishes access to tab metadata from the ability to call tab methods. Matching host permissions can also expose the URL of a matching tab. See the [Chrome Tabs reference](https://developer.chrome.com/docs/extensions/reference/api/tabs).

| Declaration | Role in this version | Review conclusion |
|---|---|---|
| `tabs` | Permits reading sensitive tab properties such as the URL. | The event listener and update method alone do not establish a need for this permission. Evaluate metadata access alongside host permissions. |
| `activeTab` | Can grant temporary access after a user gesture. | No scan path in the baseline relies on a user gesture for access. |
| `storage` | Supports the shared scan result. | Needed for the current storage calls. |
| `http://127.0.0.1:8000/*` | Covers the local HTTP endpoint. | Overlaps the broader host declaration. |
| `<all_urls>` | Covers a broad range of hosts and can provide metadata access. | The worker only fetches the local endpoint. No code inspects a site's DOM directly. |

**SS-20** concerns overlapping access. Test the minimum permissions for manual and continuous modes separately, including access denial. Avoid inferring actual collection from permission declarations alone.

## 8. Browser Navigation Detection

The worker listens for `chrome.tabs.onUpdated`. It returns unless the status changes to `complete` and Chrome supplies a URL. It then excludes `chrome-extension://` and `chrome://` prefixes.

- **SS-15.** A page can run scripts before this scan begins. The extension cannot prevent the initial request on this path.
- **Scheme handling.** Other schemes can reach the request code if Chrome supplies a URL and a matching completion event. The implementation does not restrict this path to HTTP and HTTPS.
- **SS-18.** There is no independent observer for page structure, frame contents or history-state changes. A change without another eligible completion event may receive no new assessment.

## 9. Communication with FastAPI Backend

The service worker asynchronously sends JSON to `http://127.0.0.1:8000/detect` using HTTP POST. It awaits the response without pausing navigation. It then calls `res.json()` without checking the HTTP status.

The application depends on a local service (SS-02). There is no call to `/health` and no extension-side classifier. A stopped service and an internet outage are different test conditions. With the service still running, local URL rules may operate even if remote lookups fail (SS-24).

## 10. Request and Response Structure

### Request Payload (`background.js` -> `backend/main.py`)
```json
{
  "url": "https://example.com/login"
}
```
The worker sends the URL string that Chrome supplies. The backend lowercases the entire string before processing and returning it. The displayed URL can therefore differ from the one submitted (SS-03).

### Expected Response Schema (`backend/main.py` -> `background.js` / `popup.js`)

| Field | Type | Consumed By | Notes |
| :--- | :--- | :--- | :--- |
| `url` | `string` | `popup.js` | Rendered into `#url` via `innerText`. |
| `label` | `string` | `background.js`, `popup.js` | Expected values: `"SAFE"`, `"SUSPICIOUS"`, `"MALICIOUS"`. |
| `score` | `number` | `popup.js` | Float in `[0, 1]` used to compute percentage and risk tier. |
| `confidence` | `string` | `popup.js` | Formatted percentage string (e.g., `"100%"`). |
| `reasons` | `string[]` | `popup.js` | Iterated with `.forEach()` to render bullet items. |
| `explanation` | `string` | `popup.js` | Rendered into `#explanation`. Omitted on both early returns. The popup supplies no fallback text. |
| `features` | `object` | Storage only | Returned on the scored path. Omitted on early returns. |

## 11. Scan Result Storage

Scan results are persisted in `extension/background.js` using:

```js
chrome.storage.local.set({ result: data });
```

Observed architectural properties:
- **Single Global Key:** All scan results overwrite the same `result` key in `chrome.storage.local`.
- **No Tab or URL Indexing:** Results are not stored in a map keyed by `tabId` or normalized `url`.
- **No Expiration or Eviction:** There is no timestamp, TTL, or `chrome.tabs.onRemoved` cleanup handler.
- **Unawaited Write:** `chrome.storage.local.set` is invoked without `await`, so storage completion is not synchronized with subsequent badge updates or tab redirections.

## 12. Popup Interface and Risk Visualization

`extension/popup.html`, `extension/styles.css`, and `extension/popup.js` implement a `320px`-wide dark-themed status panel:

- **Initialization and Reactivity:** On popup open, `popup.js` reads `chrome.storage.local.get("result")` and calls `updateUI(data.result)`. It also registers a `chrome.storage.onChanged` listener to update the DOM if `changes.result` changes while the popup is open.
- **Risk Tier Thresholds (`popup.js`):**
  - `res.score < 0.3`: `"LOW RISK"` (green text and progress bar)
  - `0.3 <= res.score < 0.65`: `"MEDIUM RISK"` (orange text and progress bar)
  - `res.score >= 0.65`: `"HIGH RISK"` (red text and progress bar)
- **Visualization Elements:** Displays `res.label` alongside the computed risk tier, `Math.round(res.score * 100)%`, `res.confidence`, an animated `#riskBar` width (`${res.score * 100}%`), a bulleted list of `res.reasons`, and `res.explanation`.
- **Missing UI States:** The popup has no loading indicator, no empty state before the first scan, no error banner when the backend is offline, and no user feedback or allowlist controls (**SS-22**).

## 13. Website Blocking Mechanism

The action depends on the label, independently of the popup’s numeric tier.

| Parsed response | Worker behavior |
|---|---|
| Object with SAFE | Sets a check mark for the tab and green as the badge background. |
| Object with SUSPICIOUS | Sets an exclamation mark and orange as the background. |
| Object with MALICIOUS, another label or no label | Sets a cross and red as the background, then requests a redirect to `block.html`. |

**SS-16.** An HTTP error with a parseable object such as `{"detail":"Unavailable"}` can reach the redirect branch. Invalid JSON follows the exception path instead. A parsed null causes the label access to throw after the storage write has been requested.

**SS-21.** The sole button in `block.html` uses the inline handler `onclick="history.back()"`. Chrome’s [default extension-page policy](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy) disallows inline JavaScript. The expected failure should be confirmed by clicking the button in a test profile and checking the console. The warning page itself gives no site-specific explanation.

## 14. Multiple Tab Handling

The extension exhibits two distinct multi-tab defects in its source code:

1. **Global Storage Overwrite (`SS-14`):** Because `background.js` stores only `{ result: data }` and `popup.js` reads `result` without querying the active tab (`chrome.tabs.query({ active: true, currentWindow: true })`), opening the popup on Tab A displays the scan result of whichever tab (e.g., Tab B) most recently completed a scan.
2. **Global Badge Background Color (`SS-14`):** While `chrome.action.setBadgeText({ text, tabId })` scopes the badge symbol (`✓`, `!`, `✕`) to a specific `tabId`, `chrome.action.setBadgeBackgroundColor({ color })` omits `tabId`. Consequently, every scan updates the badge background color globally across all open tabs, causing visual mismatches (e.g., a `"✓"` tab displaying a red background triggered by a different tab).

## 15. Asynchronous Communication and Race Conditions

Because `chrome.tabs.onUpdated` is invoked independently for each tab and `fetch("http://127.0.0.1:8000/detect")` is asynchronous, concurrent tab activity introduces race conditions (**SS-23**):

- **Out-of-Order Resolution:** If Tab 1 initiates a scan (e.g., triggering a slow WHOIS or content fetch in `backend/main.py`) and Tab 2 initiates a faster scan (e.g., hitting `TRUSTED_DOMAINS`), Tab 2 writes `result` first, and Tab 1 subsequently overwrites `result` and the global badge color when its `fetch` resolves—even if Tab 2 is the currently active tab.
- **No Request Cancellation or Sequence Guards:** There is no `AbortController`, request ID, or URL verification after `await fetch(...)` to check whether `tabId` is still on the same URL (or still open) before applying the badge update or calling `chrome.tabs.update(tabId, ...)`. A slow response for a previous URL could therefore redirect a tab *after* the user has already navigated to a different, legitimate site.

## 16. Privacy Analysis

**SS-17 — URL handling.** The extension sends each eligible scan URL over HTTP loopback to a process on the same computer. If present in the URL supplied by Chrome, paths, queries or fragments can contain personal identifiers. The last response, including the lowercased URL, remains in local storage until replaced or cleared. The implementation does not upload a complete browser-history database.

**SS-07 — Limited webpage context.** The browser sends no rendered form structure. On the full scoring path, Python independently requests the page and attempts a WHOIS lookup using the URL network location. WHOIS does not receive the entire page URL from this code. The separate page request does not inherit the browser session and may return different content. Early trust and block decisions skip both lookups.

## 17. Error Handling and Reliability

- **Transport and parsing failures (SS-19).** A rejected fetch or invalid JSON reaches the logging handler before the new storage write. An older result can remain visible. The extension has no explicit fetch deadline or error badge.
- **Status and schema errors (SS-16).** The worker does not validate the status or response schema. A parseable error object may cause an incorrect redirect. Track this as an enforcement error separately from a detector classification.
- **Popup rendering.** A missing or non-array `reasons` value can break iteration. The backend’s early returns omit the explanation and the popup supplies no default.
- **Availability (SS-24).** If the local service is unreachable, the extension cannot produce a new independent verdict. Test loss of internet access separately.

## 18. Dynamic Webpage Detection Limitations

The worker cannot directly observe changes to rendered forms (SS-18). A script can reveal a login panel after the initial page request. A single-page application can change the route without another completed page load. The extension does not separately inspect frame contents.

A URL rule may still flag such a page. The gap is missing evidence about later page states. Test with harmless local fixtures that reveal a form after a click, switch views or contain an inaccessible frame. Record which states were observed, the delay and whether an earlier label persisted.

## 19. Existing Security and Architectural Gaps

The IDs match the backend review. Impacts below are hypotheses for testing.

| ID | Finding | Source observation | Possible impact |
|---|---|---|---|
| SS-02 | Mandatory backend dependency | Local endpoint is hardcoded. | A stopped service prevents a new classification. |
| SS-07 | Limited webpage context | Python requests a separate copy of the page. | Rendered and assessed forms may differ. |
| SS-14 | Incorrect multi-tab results | Shared result key and global colour. | A tab can show another visit’s outcome. |
| SS-15 | Delayed detection | Scanning waits for completion. | Interaction may precede a warning. |
| SS-16 | Unexpected response blocking | Catch-all redirect for unexpected labels. | An error object can trigger a false block. |
| SS-17 | Excessive URL information sharing | Full eligible URLs reach the local process and the response persists. | Sensitive URL components may be retained unnecessarily. |
| SS-18 | Missing dynamic monitoring | No rendered form or route observer. | Later changes may go unassessed. |
| SS-19 | Stale scan results | Fetch failure leaves old state in place. | The popup may present obsolete information. |
| SS-20 | Excessive extension permissions | Overlapping host and metadata permissions. | Access may exceed operational needs. |
| SS-21 | Warning page navigation issue | Inline handler conflicts with the default policy. | The exit control may fail. |
| SS-22 | Missing feedback mechanism | No correction or rescan controls. | Users cannot report an incorrect assessment in the popup. |
| SS-23 | Concurrent scan race conditions | No document or revision check after fetch. | An old result may interrupt a newer page. |
| SS-24 | Missing offline protection | No independent extension fallback. | Service outages lack a visible degraded state. |

## 20. Proposed ShieldScan 2.0 Improvements

These changes are proposals for a standalone browser build. Python remains available for training and comparison.

1. **Bind results to visits.** Store a minimal session summary keyed by tab and document, with a revision for changed page states. Recheck identity before updating the badge or redirecting. Scope both text and colour to the tab. Clear obsolete records on navigation and close.
2. **Observe meaningful changes.** Use [navigation events](https://developer.chrome.com/docs/extensions/reference/api/webNavigation) for route changes and a content script for relevant form structure. Do not read field values. Distinguish observing navigation from preventing it. Use [declarative request rules](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest) for early interruption only when a reviewed rule matches its intended scope.
3. **Minimize data.** Evaluate core evidence on device with FastAPI stopped. Discard private URL components after parsing. A recognized brand or provider clears only its specific identity concern. Show incomplete coverage when required evidence is unavailable.
4. **Validate results.** Reject malformed responses and show UNKNOWN with a rescan option. Provide a packaged warning-page script, a neutral exit, a reason and a local mistake-report control. Test each permission against its intended mode.

## 21. Planned Experimental Evaluation

Use the same labelled visits, observation windows and browser versions across builds. Record first warning time, final classification, actual interruption and missing evidence separately. Keep measurements from synthetic browser fixtures separate from estimates on independent labelled data.

| Outcome | Planned measurement |
|---|---|
| False-positive rate | Benign visits labelled SUSPICIOUS or MALICIOUS, or the corresponding V2 warning or high-risk classes, divided by eligible benign visits. |
| False-block rate | Benign visits automatically interrupted divided by eligible benign visits. Count erroneous redirects from invalid responses separately within this total. |
| Recall and coverage | Divide flagged phishing visits by all phishing visits. Report valid decisions divided by eligible visits, including unavailable scans in the denominator. |
| Detection latency | Use the same external test clock for both builds. Measure from navigation start and separately from form appearance to a visible verdict. Report median, 95th percentile and missed deadlines. |
| Tab consistency | Replay two simultaneous tabs and two consecutive documents in one tab. Count wrong badges, stale popups and incorrect redirects. |
| Dynamic reassessment | Count visits with a timely reassessment after a relevant change. Also count duplicate warnings per visit. |
| Resource use | Compare CPU, memory and storage growth with the same workload, with and without the extension. Include the Python process when reporting total baseline cost. |
| Offline operation | Test server running or stopped crossed with external network available or unavailable. Keep loopback available. Record completed checks and status shown. |
| Privacy | Use synthetic markers in URL components. Check extension-initiated traffic, local messages and persistent storage for retained markers. |

No browser results are reported here. Before testing, define the acceptable recall loss and the response window. Retain raw counts and group repeated visits by site when calculating uncertainty.

## 22. Research Hypothesis

The primary hypothesis is that context-aware reassessment reduces false warnings on legitimate multi-step sign-ins while maintaining phishing recall within a predefined margin. Compare initial-only and event-driven assessments on the same visits.

Separately test whether document identity checks reduce stale redirects and whether local processing reduces URL disclosure. Measure resource cost and undecided cases to identify trade-offs. Do not attribute a change to a single mechanism unless a comparison isolates it.

## 23. Conclusion

The baseline ties an asynchronous decision to a tab without checking the current document. Its popup also reads one shared result across tabs. These observations motivate separate tests of classification quality and browser enforcement. The proposed changes require controlled evaluation before any claim of improvement.

## 24. Source References

Project links use the `v1.0.0` baseline. Chrome documentation describes the platform behavior used to interpret these files. Record the actual browser version during evaluation.

- `extension/manifest.json`: https://github.com/Manush28/ShieldScan/blob/v1.0.0/extension/manifest.json
- `extension/background.js`: https://github.com/Manush28/ShieldScan/blob/v1.0.0/extension/background.js
- `extension/popup.html`: https://github.com/Manush28/ShieldScan/blob/v1.0.0/extension/popup.html
- `extension/popup.js`: https://github.com/Manush28/ShieldScan/blob/v1.0.0/extension/popup.js
- `extension/styles.css`: https://github.com/Manush28/ShieldScan/blob/v1.0.0/extension/styles.css
- `extension/block.html`: https://github.com/Manush28/ShieldScan/blob/v1.0.0/extension/block.html
- `backend/main.py`: https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/main.py

- [Chrome action API and per-tab state](https://developer.chrome.com/docs/extensions/reference/api/action)
- [Content retrieval](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/content_analyzer.py)
- [Registration lookup](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/domain_analyzer.py)
