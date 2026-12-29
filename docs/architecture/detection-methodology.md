# ShieldScan 2.0 — Detection Methodology

## 1. Document Information

- Project: ShieldScan 2.0
- Module: Detection Engine
- Responsible Developer: Manush
- Branch: feature/detection
- Document Version: 0.1
- Date: 28 December 2026
- Status: Proposed architecture
- Implementation Language: TypeScript
- Execution Environment: Browser extension
- Research Baseline: ShieldScan v1.0.0

---

## 2. Objective

The objective of ShieldScan 2.0 is to develop a lightweight,
privacy-preserving and explainable phishing detection system
capable of operating locally within a web browser.

The proposed system aims to reduce false positives while
maintaining phishing detection recall and supporting dynamic
website interactions.

The effectiveness of the proposed methodology will be
established through controlled experiments.

---

## 3. Research Problem

The original ShieldScan implementation contains several
limitations that may affect detection reliability.

These include:

- Duplicate contributions from correlated evidence.
- Excessive dependence on individual URL characteristics.
- Incorrect interpretation of legitimate authentication forms.
- Domain identity verification limitations.
- Unconditional trust in selected domain names.
- Risk penalties caused by unavailable external services.
- Limited support for dynamically generated login forms.
- Lack of explicit uncertainty handling.
- Uncalibrated risk and confidence measurements.
- Dependence on a continuously running backend service.

The proposed architecture addresses these limitations through
structured evidence evaluation and contextual risk assessment.

---

## 4. Research Question

Can a privacy-preserving, context-aware phishing detection
system reduce false warnings on legitimate websites while
maintaining phishing detection recall during dynamic
authentication interactions?

---

## 5. Proposed Research Hypotheses

### H1 — Evidence Grouping

Grouping overlapping security evidence will reduce false
positive classifications compared with independently adding
correlated heuristic contributions.

### H2 — Contextual Authentication Analysis

Evaluating authentication forms together with domain identity
and destination relationships will improve classification
compared with treating login forms as independent threats.

### H3 — Uncertainty Handling

Explicitly representing unavailable evidence will reduce
incorrect classifications caused by incomplete observations.

Decision coverage and missed phishing cases must also be
measured to prevent misleading improvements.

### H4 — Hybrid Detection

Combining structured heuristic analysis with a lightweight
machine learning model may improve detection performance
compared with using either approach independently.

### H5 — Dynamic Reassessment

Reassessing relevant website changes after initial page load
will improve detection coverage for delayed authentication
interfaces.

All hypotheses require experimental validation.

---

## 6. System Architecture

ShieldScan 2.0 consists of three primary development modules.

### 6.1 Detection Engine — Manush

Responsibilities:

- URL normalization.
- Domain identity analysis.
- Brand similarity detection.
- Evidence grouping.
- Contextual analysis.
- Risk score calculation.
- Machine learning integration.
- Final classification.
- Decision explanation.

### 6.2 Browser Extension — Vineet

Responsibilities:

- Browser navigation monitoring.
- Dynamic webpage observation.
- Authentication form detection.
- Privacy-preserving signal collection.
- Per-tab scan management.
- User interface.
- Warning and interruption mechanisms.
- Browser integration testing.

### 6.3 Machine Learning and Evaluation — Namra

Responsibilities:

- Dataset preparation.
- Feature engineering.
- Model training.
- Model comparison.
- Browser-compatible model export.
- Statistical evaluation.
- Research performance measurements.

---

## 7. Detection Pipeline

The proposed detection pipeline follows these stages.

1. Receive validated browser observations.
2. Parse and normalize the website address.
3. Identify the hostname and registrable domain.
4. Extract relevant URL characteristics.
5. Evaluate domain identity.
6. Evaluate potential brand impersonation.
7. Analyse authentication context.
8. Group overlapping evidence.
9. Obtain optional machine learning predictions.
10. Evaluate evidence availability.
11. Calculate the applicable risk score.
12. Generate a classification and explanation.
13. Return the result to the browser extension.
14. Reassess when relevant website observations change.

The browser extension remains responsible for user-facing
actions and confirming that results belong to the current
document.

---

## 8. URL Normalization

Proposed module: detection/src/urlNormalizer.ts

The URL normalization module will perform consistent parsing
before feature extraction.

Responsibilities:

- Validate supported URL schemes.
- Extract hostname and protocol.
- Normalize hostname capitalization.
- Handle internationalized domain representations.
- Identify IP address literals.
- Handle explicit port numbers.
- Identify malformed URL inputs.
- Preserve meaningful path capitalization when applicable.
- Exclude unnecessary sensitive URL components from storage.

Unsupported or invalid inputs must produce an explicit
unavailable result.

The module must avoid transmitting complete browsing URLs
to external services by default.

---

## 9. Domain Identity Analysis

Proposed module: detection/src/domainAnalyzer.ts

The domain analysis module will identify the actual domain
associated with a website.

Responsibilities:

- Identify the registrable domain.
- Distinguish subdomains from registered domains.
- Apply public suffix information.
- Support multi-level domain suffixes.
- Compare domains against reviewed reference records.
- Distinguish exact matches from textual similarities.
- Prevent unconditional trust based on brand names.
- Document handling of shared hosting platforms.

A verified domain relationship may reduce uncertainty.

Domain recognition alone must not guarantee website safety.

---

## 10. Brand Impersonation Detection

Proposed module: detection/src/brandDetector.ts

The brand analysis module will evaluate potential
impersonation using multiple indicators.

Candidate techniques:

- Normalized edit distance.
- Character similarity.
- Unicode confusable analysis.
- Numeric character substitution analysis.
- Brand token identification.
- Verified brand-domain relationship comparison.

A numeric character alone must not establish impersonation.

Brand similarity must be evaluated together with domain
identity and available contextual evidence.

Similarity thresholds will be selected using validation data.

---

## 11. Evidence Grouping

Proposed module: detection/src/evidenceGrouper.ts

### 11.1 Motivation

Multiple detection rules may describe the same underlying
website characteristic.

Independent addition of these rules can inflate risk scores.

For example, a domain containing numbers may activate:

- Letter-number mixture detection.
- Numeric substitution detection.
- Suspicious domain structure detection.

These observations may represent overlapping evidence.

### 11.2 Proposed Evidence Structure

Each evidence record should contain:

- Evidence identifier.
- Evidence category.
- Underlying signal identifier.
- Normalized severity.
- Evidence availability.
- Human-readable explanation.
- Evidence source.

### 11.3 Preliminary Aggregation Method

For evidence originating from the same underlying signal,
retain the strongest applicable contribution as an initial
experimental strategy.

GroupedEvidence = max(E1, E2, ..., En)

Where:

- E represents an individual normalized evidence contribution.
- n represents the number of overlapping contributions.
- Each contribution is bounded between 0 and 1.

Independent observations may contribute separately when
their independence is justified.

The grouping method will be compared against additive
scoring and alternative aggregation strategies.

---

## 12. Authentication Context Analysis

Proposed module: detection/src/contextAnalyzer.ts

Authentication forms are a normal component of legitimate
websites.

The presence of a password field or login form must not
independently establish malicious behaviour.

The proposed module will evaluate:

- Authentication form presence.
- Authentication form visibility.
- Declared form destination relationship.
- Website identity.
- Potential brand impersonation.
- Relevant dynamic website changes.
- Availability of supporting evidence.

Cross-origin authentication may be legitimate when websites
use external identity providers.

A cross-origin relationship must therefore be interpreted
using additional evidence.

The declared form destination does not establish the actual
network destination of JavaScript-controlled submissions.

### Privacy Restrictions

The detection engine must not collect:

- Password values.
- One-time passwords.
- Authentication tokens.
- Session cookies.
- Keystrokes.
- Personal form values.
- Complete browsing history.

---

## 13. Proposed Risk Scoring Model

Proposed module: detection/src/riskScorer.ts

The preliminary scoring model contains five categories.

| Category | Symbol | Initial Weight |
|---|---|---:|
| URL characteristics | U | 0.15 |
| Domain identity | D | 0.20 |
| Brand impersonation | B | 0.25 |
| Authentication context | C | 0.25 |
| Machine learning prediction | M | 0.15 |

Each available category produces a normalized value between
0 and 1.

### 13.1 Hybrid Risk Calculation

R = 0.15U + 0.20D + 0.25B + 0.25C + 0.15M

Where:

- R represents the combined risk score.
- U represents URL characteristic risk.
- D represents domain identity risk.
- B represents brand impersonation risk.
- C represents authentication context risk.
- M represents the machine learning prediction.

The resulting score is bounded between 0 and 1.

### 13.2 Rules-Only Configuration

A separate rules-only configuration will be evaluated
without requiring a machine learning model.

Preliminary rules-only calculation:

R_rules = (0.15U + 0.20D + 0.25B + 0.25C) / 0.85

This formula applies when all four rule categories are
available.

The rules-only configuration must be independently validated.

### 13.3 Weight Selection

The proposed weights are experimental starting values.

They have not been statistically optimized or validated.

Final weights will be selected using training and validation
data without accessing the held-out test set.

The evaluation will investigate:

- Sensitivity to weight changes.
- Correlation between evidence categories.
- False-positive and false-negative trade-offs.
- Contribution of individual categories.
- Performance with and without machine learning.

### 13.4 Correlated Machine Learning Evidence

The machine learning model may use characteristics that
already contribute to heuristic scores.

Combining these predictions without analysis may introduce
additional evidence duplication.

The hybrid configuration will be evaluated against:

- Rules-only detection.
- Machine-learning-only detection.
- Combined detection.

The hybrid configuration will be retained only if supported
by experimental evidence.

---

## 14. Uncertainty and Missing Evidence

Unavailable information must not automatically increase
or decrease maliciousness.

Potential causes include:

- Missing browser permissions.
- Unsupported website schemes.
- Invalid input.
- Unavailable machine learning model.
- Missing authentication observations.
- Incomplete domain information.
- Processing failures.

Each category must distinguish between:

1. Observed evidence.
2. Observed absence of a characteristic.
3. Unavailable evidence.
4. Evidence that is not applicable.

Unavailable evidence must not silently become a zero-risk
score.

The decision engine will determine whether an independently
validated fallback configuration is applicable.

If insufficient evidence remains, the result will be UNKNOWN.

Evidence availability and maliciousness must be represented
separately.

---

## 15. Decision Engine

Proposed module: detection/src/decisionEngine.ts

### 15.1 Preliminary Classification Thresholds

| Risk Score | Classification |
|---|---|
| R < 0.30 | LOW_RISK |
| 0.30 <= R < 0.65 | REVIEW |
| R >= 0.65 | HIGH_RISK |
| Insufficient evidence | UNKNOWN |

The thresholds are provisional and require validation.

A high numerical score alone must not authorize automatic
interruption without satisfying the approved evidence and
action policy.

### 15.2 Classification Behaviour

LOW_RISK:

- No sufficiently strong risk evidence was identified.
- Do not guarantee absolute safety.

REVIEW:

- Potentially suspicious evidence requires user attention.
- Provide understandable supporting reasons.

HIGH_RISK:

- Strong supporting evidence indicates elevated risk.
- Recommend interruption only when the action policy permits.

UNKNOWN:

- The assessment could not be completed reliably.
- Explain unavailable checks.
- Do not represent incomplete analysis as a safe result.

---

## 16. Explainable Detection

The detection engine will return understandable explanations
for its decisions.

Each assessment should identify:

- Primary risk factors.
- Supporting observations.
- Grouped or suppressed duplicate evidence.
- Unavailable checks.
- Applicable detection configuration.
- Model and ruleset versions.

A risk score must not be described as a calibrated probability
unless calibration has been experimentally established.

The interface must avoid misleading confidence percentages.

---

## 17. Browser and Detection Engine Interface

### 17.1 Interface Identification

- Schema: browser-v0
- Communication: Local browser adapter
- Browser adapter owner: Vineet
- Detection engine owner: Manush
- Machine learning owner: Namra
- Status: Proposed for integration review

The detection engine maintains a detailed internal assessment
and exposes a restricted response to the browser extension.

The browser extension must not independently recalculate
risk scores or classification thresholds.

### 17.2 Browser Observation Request

```json
{
  "schema": "browser-v0",
  "requestId": "demo-001",
  "host": "portal.example",
  "scheme": "https",
  "formVisible": true,
  "passwordFieldPresent": true,
  "actionRelation": "same-origin"
}
```

All seven fields are required.

Supported schemes:

- http
- https

Supported action relationships:

- same-origin
- cross-origin
- absent
- unsupported

The hostname must exclude credentials, ports, paths,
query parameters and fragments.

The hostname is processed transiently in memory.

The detector validates all request fields before processing.

Additional fields and invalid field types are rejected.

Browser-provided observations are treated as untrusted input.

### 17.3 Internal Detection Assessment

The internal assessment may contain:

- Normalized hostname.
- Registrable domain.
- Individual evidence records.
- Grouped evidence records.
- Category scores.
- Machine learning prediction.
- Evidence availability.
- Final risk score.
- Classification.
- Detection configuration.
- Ruleset version.
- Decision explanation.

Sensitive identifiers must not be persisted.

Internal diagnostic information must not automatically
be exposed to the browser interface.

### 17.4 Browser Decision Response

```json
{
  "schema": "browser-v0",
  "requestId": "demo-001",
  "verdict": "REVIEW",
  "action": "WARN",
  "reasons": [
    "CHECK_DESTINATION"
  ],
  "missing": []
}
```

This example demonstrates the response format only.

The response contains exactly six fields.

The schema and request identifier must match the original
request.

Additional diagnostic fields must remain internal.

### 17.5 Supported Decision Pairs

| Verdict | Action |
|---|---|
| LOW_RISK | ALLOW |
| REVIEW | WARN |
| HIGH_RISK | INTERRUPT |
| UNKNOWN | INFORM |

PENDING is maintained exclusively by the browser extension.

The detection engine must not return PENDING as a final
classification.

Only approved verdict and action combinations are valid.

### 17.6 Initial Reason Codes

| Code | Meaning |
|---|---|
| CHECK_DESTINATION | The authentication destination requires review. |
| DOMAIN_MISMATCH | The observed domain differs from an established expected domain. |

Reason codes must be unique within each response.

REVIEW and HIGH_RISK require at least one supported reason.

LOW_RISK must contain no warning reasons.

The initial vocabulary is intentionally limited.

Additional reason codes require coordinated interface
updates and browser support before use.

The engine must never invent an unrelated reason to satisfy
the response format.

### 17.7 Missing Evidence Codes

| Code | Meaning |
|---|---|
| HOST_CHECK | Required hostname analysis was unavailable. |
| FORM_CHECK | Required form analysis was unavailable. |

Every UNKNOWN/INFORM response must contain a non-empty
array of unique, supported missing evidence codes.

The following validation requirements apply:

- The missing array must contain at least one supported code
  for every UNKNOWN/INFORM response.
- Duplicate missing evidence codes are prohibited.
- Unsupported missing evidence codes are prohibited.
- All other verdicts require an empty missing array.
- Missing evidence codes must accurately represent the
  checks that could not be completed.
- Fabricated missing evidence codes are prohibited.

An UNKNOWN response with an empty missing array is invalid.

An UNKNOWN response containing repeated missing evidence
codes is invalid.

Invalid responses must produce an incomplete browser state
without authorizing interruption.

---

### 17.8 Authentication Form Handling

The initial interface supports zero or one associated form
within a permitted top-level document.

A page with no form and no password input is represented by:

- formVisible: false
- passwordFieldPresent: false
- actionRelation: absent

Multiple forms and unassociated password inputs require an
incomplete assessment until a suitable representation is
approved.

Evidence belonging to different forms must never be combined.

The presence of a hidden or disabled password input does not
independently establish malicious behaviour.

Denied access must not be interpreted as an observed absence
of authentication fields.

### 17.9 Request Lifecycle and Timeout

The proposed initial adapter timeout is 2000 milliseconds.

This value is an experimental engineering parameter and must
be evaluated using measured execution latency.

The browser extension is responsible for:

- Generating unique request identifiers.
- Associating requests with browser documents.
- Tracking observation revisions.
- Managing pending requests.
- Rejecting expired responses.
- Rejecting duplicate responses.
- Preventing stale browser actions.

The detection engine is responsible for:

- Validating observations.
- Preserving request identifiers.
- Performing risk assessment.
- Returning valid decision structures.
- Reporting unavailable evidence.

Timeouts must never automatically authorize website blocking.

### 17.10 Machine Learning Integration

Machine learning predictions are optional during initial
development.

The browser interface remains independent of the model
input representation.

The detection engine will provide approved numerical
features to the local machine learning module.

The machine learning module returns a prediction or an
explicit unavailable status.

The machine learning module must not independently authorize
warnings, redirects or interruptions.

If machine learning is unavailable, an independently
validated rules-only configuration may be used.

If no validated fallback configuration is available and
a required hostname or form check is unavailable, the
detector may return UNKNOWN/INFORM with the corresponding
supported missing evidence codes.

If machine learning is unavailable, no validated fallback
configuration exists, and both hostname and form checks
have completed successfully, browser-v0 must treat the
assessment as an adapter failure.

In this situation:

- No fabricated missing evidence code may be generated.
- No UNKNOWN response with an empty missing array may
  be emitted.
- The browser must display an incomplete assessment.
- The browser must not interrupt navigation.
- The browser must not restore a previous verdict.
- The assessment must not be classified as LOW_RISK.

An ML-specific missing evidence code requires a coordinated
and versioned browser interface update before use.

The model communication specification will be maintained
separately.

---

### 17.11 Privacy Requirements

The interface must exclude:

- Passwords.
- OTP values.
- Session cookies.
- Authentication tokens.
- Personal form values.
- Browser history.
- Full browsing URLs.
- Raw webpage contents.
- Keystrokes.

No external communication is required for the proposed
core detection pipeline.

### 17.12 Interface Validation Tests

The following test cases must be implemented before
integration approval.

- Valid browser request.
- Missing request fields.
- Unsupported schema.
- Incorrect field types.
- Unexpected additional fields.
- Invalid hostname.
- Unsupported scheme.
- Invalid action relationship.
- All four supported decision pairs.
- Unknown decision codes.
- Duplicate reason codes.
- Missing required evidence.
- Mismatched request identifiers.
- Expired responses.
- Machine learning unavailability.
- Multiple-form observations.
- Concurrent browser tab assessments.
- UNKNOWN response with an empty missing array.
- UNKNOWN response with duplicate missing evidence codes.
- UNKNOWN response with unsupported missing evidence codes.
- UNKNOWN response with valid unique missing evidence codes.
- Non-UNKNOWN response containing missing evidence codes.
- ML unavailable with a validated rules-only fallback.
- ML unavailable without a validated fallback and with
  successful hostname and form checks.
- Adapter failure resulting in an incomplete browser state.
- Prevention of browser interruption during adapter failure.
- Prevention of fabricated missing evidence codes.
- Prevention of previous verdict restoration after failure.

Browser lifecycle tests remain the responsibility of Vineet.

Detection validation tests remain the responsibility of
Manush.

Machine learning compatibility tests are shared between
Manush and Namra.

---

---

## 18. Experimental Evaluation

The proposed methodology will be evaluated through controlled
comparisons.

### Experiment A — Original Baseline

Evaluate ShieldScan v1.0.0 using reproducible offline inputs.

### Experiment B — Evidence Grouping

Introduce evidence grouping while keeping other applicable
conditions unchanged.

### Experiment C — Contextual Authentication

Introduce authentication context analysis.

### Experiment D — Uncertainty Handling

Evaluate explicit handling of unavailable observations.

### Experiment E — Dynamic Reassessment

Compare initial page assessment with event-driven assessment.

### Experiment F — Machine Learning

Compare heuristic-only, machine-learning-only and hybrid
configurations.

### Experiment G — Complete System

Evaluate the integrated ShieldScan 2.0 implementation.

Individual improvements must also be tested separately where
practical to identify their independent contributions.

---

## 19. Performance Metrics

The following metrics will be measured.

### Classification Metrics

- Precision.
- Recall.
- F1-score.
- False-positive rate.
- False-negative rate.
- Confusion matrix.
- Decision coverage.

### Browser Protection Metrics

- False-warning rate.
- Incorrect interruption rate.
- Dynamic authentication detection recall.
- Duplicate warning frequency.
- Stale decision frequency.
- Missed decision deadlines.

### Performance Metrics

- Median detection latency.
- 95th-percentile detection latency.
- Memory consumption.
- CPU utilization.
- Model size.
- Extension package size.

### Privacy Metrics

- Sensitive information transmitted.
- External network requests.
- Locally retained sensitive information.
- Required browser permissions.

Unknown and incomplete results must be reported explicitly.

---

## 20. Experimental Integrity

The project will follow these research practices.

- Preserve the original implementation.
- Maintain independent training and testing datasets.
- Prevent related domains and campaigns from crossing splits.
- Use independently established ground-truth labels.
- Record dataset sources and collection dates.
- Separate synthetic tests from real labelled benchmarks.
- Freeze evaluation thresholds before final testing.
- Record software versions and Git commit identifiers.
- Report unsuccessful experiments.
- Document limitations and measurement uncertainty.
- Avoid real credentials and live phishing interactions.

---

## 21. Proposed Research Contribution

The project investigates the combined effectiveness of:

- Structured evidence grouping.
- Context-aware authentication analysis.
- Explicit uncertainty handling.
- Privacy-preserving browser observations.
- Dynamic website reassessment.
- Explainable local risk assessment.
- Optional lightweight machine learning integration.

The research contribution will depend on the results of the
literature review and comparative experimental evaluation.

No claim of originality or performance superiority is made
at this stage.

---

## 22. Implementation Status

| Component | Status |
|---|---|
| Original baseline preservation | Completed |
| Backend architecture review | Completed |
| Extension architecture review | Completed |
| Preliminary security gap analysis | Completed |
| Preliminary literature comparison | Completed |
| Detection methodology | Draft |
| Interface specification | Pending |
| TypeScript implementation | Pending |
| Machine learning integration | Pending |
| Experimental validation | Pending |
| Research paper | Pending |

---

## 23. Related Documents

- ../research/backend-analysis.md
- ../research/extension-analysis.md
- ../research/security-gap-analysis.md
- ../research/literature-comparison.md