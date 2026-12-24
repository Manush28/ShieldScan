# ShieldScan 1.0 — Combined security gap analysis

**Status:** Draft for team review · 24 December 2026  
**Baseline:** [v1.0.0](https://github.com/Manush28/ShieldScan/tree/v1.0.0) · **Review snapshot:** [960a68d](https://github.com/Manush28/ShieldScan/tree/960a68d44d44fa2344dbf2289f9d1e81042b92a4/docs/research)

## 1. Research question

Can ShieldScan reduce false warnings on legitimate sign-ins while maintaining phishing recall when forms appear after page load?

The [backend review](https://github.com/Manush28/ShieldScan/blob/960a68d44d44fa2344dbf2289f9d1e81042b92a4/docs/research/backend-analysis.md) and [extension review](https://github.com/Manush28/ShieldScan/blob/960a68d44d44fa2344dbf2289f9d1e81042b92a4/docs/research/extension-analysis.md) describe 24 distinct findings. SS-02 and SS-07 occur in both documents and each counts once. They include design limitations and testable risks. Their frequency and severity in real browsing remain unmeasured.

### Why distinguish a verdict from a browser action?

A legitimate visit can be interrupted for at least three reasons. The detector can classify it incorrectly, the extension can interpret an error object as a block, or a correct verdict can arrive after the user has changed pages. Record the backend label, the intended document and the actual browser action separately.

| Controlled case | What the baseline suggests | Evidence to collect |
|---|---|---|
| Ordinary login, digits in label | SS-11 can make two rules count the same digits. | Module scores, reasons and decision threshold. |
| JSON error with no label | SS-16 can send the tab to the warning page. | Response category, validation result and redirect count. |
| Delayed result from a previous page | SS-23 can apply an old decision to a new document. | Synthetic document IDs and event order. |

**Scoring check.** The earlier offline replay produced 0.41 from two digit-related rules. Adding an ordinary form contributed 0.15 and triggered a 0.30 bonus, reaching 0.86. A simulated WHOIS failure added 0.04, reaching 0.90. The 0.65 block threshold was already crossed before the lookup penalty. This is one controlled example, not a measured false-positive rate.

## 2. Priorities and responsibilities

These priorities describe proposed work order. They are not vulnerability severity ratings.

- **P1** — Address first because an error can misdirect enforcement, expose data or distort the primary experiment.
- **P2** — Validate before the pilot release because the issue affects reliability, interpretation or availability.
- **P3** — Improve the feedback process after the pilot can produce trustworthy observations.

Manush leads backend scoring and measurement. Vineet leads browser behavior and interface testing. For shared items, Manush defines the evidence returned by the detector and Vineet verifies what the browser displays or does. All checks below are planned unless explicitly identified as a prior simulation.

## 3. Input, identity and service dependency

### SS-01 — Insufficient URL validation

**P1 · Manush.** main.py accepts a string without scheme or destination checks. A backend request may reach an unintended destination.

- **Proposed change.** Validate inputs before processing. Keep production page inspection local.
- **Verification.** Reject invalid and unsupported inputs before any mock network call.

### SS-02 — Mandatory backend dependency

**P2 · Both.** background.js requires the loopback API for each eligible scan. Without it, there is no independent verdict.

- **Proposed change.** Move core decisions into the extension. Keep Python for research.
- **Verification.** Stop FastAPI with internet available. A local fixture still receives a local verdict.

### SS-03 — Incorrect URL normalization

**P2 · Manush.** main.py lowercases the whole URL. A case-sensitive path or query can change meaning.

- **Proposed change.** Normalize only the host for identity checks.
- **Verification.** Compare two case-distinct paths. Preserve their spelling and return the same host identity.

### SS-04 — Excessive trusted-domain assumptions

**P1 · Manush.** main.py trusts a bare label before evaluating other evidence. Unrelated sites can share a label.

- **Proposed change.** Verify complete registered sites and limit exceptions to the specific identity concern.
- **Verification.** Compare reviewed and unlisted suffixes sharing a label. Neither bypasses unrelated checks.

### SS-05 — Incorrect blocklist substring matching

**P1 · Manush.** main.py searches for a banned string across the full URL. Search text can cause a block.

- **Proposed change.** Apply explicit hostname or exact URL scope.
- **Verification.** Put a listed host in a query, then use it as the actual host. Only the second should match a host rule.

### SS-06 — Excessive heuristic sensitivity

**P2 · Manush.** heuristics.py sums length, hyphens and randomness over the whole URL. Ordinary parameters can inflate risk.

- **Proposed change.** Separate host and path signals and validate their contribution.
- **Verification.** Replay one benign site with short and long query strings. Query length alone must not trigger a block.

## 4. Page evidence and scoring

### SS-07 — Limited webpage context

**P1 · Both.** content_analyzer.py fetches separate HTML and counts a password input and any form. The page the user sees may differ.

- **Proposed change.** Inspect form structure locally and recognize reviewed authentication providers.
- **Verification.** Compare a normal form, unrelated input and approved provider. No warning should follow from form presence alone.

### SS-08 — Missing information increases risk

**P1 · Manush.** Failed page or registration checks add risk. Service availability can change the verdict.

- **Proposed change.** Track missing evidence independently and distinguish required from optional checks.
- **Verification.** Replay identical evidence with an optional lookup unavailable. The failure adds zero risk.

### SS-09 — Excessive typo detection sensitivity

**P1 · Manush.** typo_detector.py assigns 0.60 to unmatched labels containing digits. The reason implies an unproven brand substitution.

- **Proposed change.** Require a specific brand comparison. Include regional and numeric controls.
- **Verification.** A numeric control alone produces no imitation reason. A reviewed synthetic lookalike still triggers a similarity signal.

### SS-10 — Uncalibrated scoring algorithm

**P1 · Manush.** The hand-weighted score and thresholds have no documented validation. Their operating trade-off is unknown.

- **Proposed change.** Freeze a rules baseline and tune alternatives only on validation groups.
- **Verification.** Publish held-out counts and intervals at the frozen settings. Record false warnings and recall together.

### SS-11 — Duplicate evidence counting

**P1 · Manush.** Digit mixing and the numeric fallback can combine with a form bonus to inflate risk.

- **Proposed change.** Group correlated indicators before applying contextual rules.
- **Verification.** Replay the 0.90 scenario and a control. Repeating an identical signal must not change the new action.

### SS-12 — Misleading confidence calculation

**P2 · Both.** The scored path rescales risk as confidence. Early returns always show 100%. The popup displays both.

- **Proposed change.** Show evidence coverage and reasons. Suppress uncalibrated confidence.
- **Verification.** Inspect scored and early-return cases. No display labels raw risk as statistical certainty.

### SS-13 — Missing uncertainty classification

**P1 · Both.** scorer.py has three states. Missing essential checks have no dedicated representation.

- **Proposed change.** Define UNKNOWN for insufficient required evidence. List unavailable checks.
- **Verification.** A missing required check with no actionable finding must show UNKNOWN. Track it in the coverage denominator.

## 5. Browser decisions and privacy

### SS-14 — Incorrect multi-tab results

**P1 · Vineet.** One result key and a global badge colour let unrelated tabs influence each other.

- **Proposed change.** Scope the result and both badge properties to the current tab and document.
- **Verification.** Finish two tabs in reverse order. In each tab, badge and popup must agree with its own result.

### SS-15 — Delayed detection

**P1 · Vineet.** background.js waits for completed loading. The page may already be interactive.

- **Proposed change.** Separate reviewed pre-request rules from later contextual warnings.
- **Verification.** Record request, completion and warning times. Verify early protection only for scoped test rules.

### SS-16 — Unexpected response blocking

**P1 · Vineet.** A catch-all branch redirects on a parsed response object missing a recognized label.

- **Proposed change.** Validate HTTP status and response shape before acting.
- **Verification.** Test missing label, invalid JSON, HTTP error and valid high-risk object. Only the valid authorized decision may interrupt.

### SS-17 — Excessive URL information sharing

**P1 · Vineet.** The full eligible URL goes to the local process and a copy of the response persists. Sensitive URL components may be retained.

- **Proposed change.** Minimize messages and retain only session-scoped evidence.
- **Verification.** Place dummy markers in a local fixture query. Confirm none appear in extension messages, stored summaries or exports.

### SS-18 — Missing dynamic monitoring

**P1 · Vineet.** No observer follows rendered form or route changes. Later login states may go unassessed.

- **Proposed change.** Reassess relevant state changes and suppress duplicates.
- **Verification.** Reveal a form, change routes and mutate unrelated text. Record delay and ensure unrelated changes do not repeat warnings.

## 6. Recovery and user controls

### SS-19 — Stale scan results

**P2 · Vineet.** Fetch or parse errors leave an earlier result visible.

- **Proposed change.** Invalidate old results on navigation and display pending or unavailable states.
- **Verification.** Complete a scan, navigate and simulate a failure. The earlier verdict must disappear.

### SS-20 — Excessive extension permissions

**P2 · Vineet.** Broad host access overlaps with tab metadata permissions.

- **Proposed change.** Document the minimum permission set for each scan mode.
- **Verification.** Test granted and denied site access. Missing permission produces a clear scope limitation.

### SS-21 — Warning page navigation issue

**P2 · Vineet.** block.html relies on an inline handler that conflicts with the default extension policy.

- **Proposed change.** Use a packaged listener and a neutral exit.
- **Verification.** In a disposable profile, verify the control works by keyboard and mouse without revisiting the blocked fixture.

### SS-22 — Missing feedback mechanism

**P3 · Vineet.** The popup provides no mistake-report mechanism. Misclassifications are hard to document.

- **Proposed change.** Add opt-in local reporting and a reviewed queue.
- **Verification.** Report and delete a synthetic case. No automatic model or trust change may occur.

### SS-23 — Concurrent scan race conditions

**P1 · Vineet.** An old asynchronous reply may redirect a newer page in the same tab.

- **Proposed change.** Check document identity and revision immediately before acting.
- **Verification.** Deliver a late warning after same-tab navigation. Zero changes to the new page or badge are expected.

### SS-24 — Missing offline protection

**P2 · Both.** The extension has no independent fallback or clear degraded status. Internet loss and service failure can look alike.

- **Proposed change.** Run the core locally and report incomplete checks separately.
- **Verification.** Cross internet on/off with FastAPI on/off using local fixtures. Record available checks and verdict in all four conditions.

## 7. Experiment and review checklist

1. Freeze a visit window, a decision deadline and an acceptable recall loss before testing. Use identical input sequences across versions. Keep labels independent of the detector.
2. Compare the original rules with grouped evidence, then add authentication context, event-driven reassessment and an explicit unknown state one at a time. Retain the original Python baseline for comparison and measure a browser implementation with identical rules to separate migration effects.
3. Use offline URL strings for scoring and inert local fixtures for browser actions. Use no real credentials or live phishing sites. Keep sites and related campaigns in one dataset split. Record build, platform, fixture version and run ID.
4. Count a visit once per outcome. Divide benign flagged visits and benign interrupted visits separately by all eligible benign visits. Divide detected phishing visits by all eligible phishing visits, including unknowns. Report coverage as valid decisions divided by all eligible visits. Report missed deadlines separately from median and 95th-percentile delay.
5. Preserve paired results by site, report uncertainty and inspect regressions. Report simulated results separately from independent labelled benchmarks. Treat novelty as an open question until the literature review.

### Sign-off before implementation

- [ ] Manush checks SS-01 through SS-13 against [backend source](https://github.com/Manush28/ShieldScan/tree/v1.0.0/backend).
- [ ] Vineet checks SS-14 through SS-24 against [extension source](https://github.com/Manush28/ShieldScan/tree/v1.0.0/extension).
- [ ] Both agree on priority, shared responsibilities and which tests distinguish classification mistakes from incorrect browser actions.

