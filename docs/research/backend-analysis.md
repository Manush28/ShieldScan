# ShieldScan 1.0 — Backend Architecture and Detection Analysis

## 1. Document Information

| Field | Details |
|---|---|
| Project | ShieldScan |
| Version | 1.0 |
| Research Baseline | v1.0.0 |
| Baseline Commit | 3681552 |
| Analysis Date | 24 December 2026 |
| Contributor | Manush |
| Component | Backend and Detection Engine |
| Analysis Method | Static Source Code Review and Controlled Scoring Simulation |

## 2. Objective

The objective of this analysis is to examine the existing
ShieldScan phishing detection engine, understand its
classification methodology and identify limitations that
may contribute to false-positive and false-negative
classifications.

This analysis establishes the technical foundation for
the proposed ShieldScan 2.0 system.

## 3. Existing Backend Architecture

The Chrome extension submits a URL to a local FastAPI service. The order of checks in [main.py](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/main.py) determines whether scoring runs at all.

1. The service lowercases the entire input. This can change a case-sensitive path or query (SS-03).
2. It compares the extracted label against seven trusted names. The label excludes the suffix, so different registered sites can share it. A match returns SAFE immediately and skips all later checks (SS-04).
3. It searches the entire lowercased URL for any of three blocked strings. An unrelated page can contain a listed string in a query. A match returns MALICIOUS without checking the actual hostname boundary (SS-05).
4. For remaining requests, it computes four module scores, adds a conditional bonus, bounds the total and assigns a label. Section 12 describes this path.

The order matters. A trust match takes precedence even if the same URL also contains a blocked string. The lists are defined in [config.py](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/config.py).

## 4. Technology Stack

| Technology | Purpose |
|---|---|
| Python | Backend programming language |
| FastAPI | API development |
| Uvicorn | Application server |
| NumPy | Mathematical operations |
| tldextract | Domain extraction |
| Requests | Webpage retrieval |
| BeautifulSoup | HTML parsing |
| python-whois | Domain registration analysis |
| Pydantic | Request validation |

## 5. Existing Backend Modules

| Module | Responsibility |
|---|---|
| main.py | Detection coordination |
| feature_extractor.py | URL feature extraction |
| heuristics.py | Rule-based risk analysis |
| content_analyzer.py | HTML content analysis |
| domain_analyzer.py | Domain registration analysis |
| typo_detector.py | Brand similarity detection |
| scorer.py | Final classification |
| config.py | Trusted and banned domain configuration |
| requirements.txt | Dependency management |

## 6. Existing API Endpoints

### GET /health

Checks whether the backend service is responding.

### POST /detect

Receives a website URL and returns the calculated
risk assessment.

Example request:

```json
{
  "url": "https://example.org"
}
```

The response generally contains the URL, classification,
risk score, confidence, reasons, explanation and extracted
features.

The request model requires a string but imposes no explicit scheme or destination restriction (SS-01). Both early returns omit `features` and `explanation` and set `confidence` to `100%`. Only the scored path calculates `confidence` from the risk score. The popup assumes an explanation is present on all paths.

## 7. Feature Extraction

The existing system extracts the following characteristics:

- URL length
- Number of dots
- Number of hyphens
- Special character count
- IP address pattern
- HTTPS indicator
- Shannon entropy
- Domain label
- Public suffix
- Alphabetic and numeric character combinations

The heuristic function uses length, hyphen count, entropy, the letter–digit flag and the domain label. Length, hyphens and entropy cover the whole URL. Paths and query parameters can therefore affect them. The IP-like pattern also searches the entire string. The HTTPS indicator is a prefix check. Neither indicator currently contributes to the heuristic score.

## 8. Heuristic Analysis

The existing heuristic engine applies manually
defined scoring rules.

| Detection Condition | Risk Contribution |
|---|---:|
| URL length greater than 75 characters | 0.20 |
| More than two hyphens | 0.20 |
| Entropy greater than four | 0.20 |
| Letters and digits in the domain label | 0.50 |
| Each distinct listed keyword found within the domain label | 0.30 |

The maximum heuristic module score is capped at 1.0.

The current implementation does not sufficiently
distinguish ordinary website characteristics from
independent indications of phishing.

## 9. Content Analysis

The backend independently retrieves website HTML
and examines form-related elements.

| Condition | Risk Contribution |
|---|---:|
| Password input detected | 0.10 |
| HTML form detected | 0.10 |
| Password input and form detected | 0.30 |
| Content retrieval failure | 0.10 |

The two element searches run independently. The password input can be outside the form. Finding both yields 0.50, even for an ordinary sign-in page. A retrieval exception returns 0.10 instead. The code does not check the response status before parsing HTML, so a server error page may be scored as ordinary content.

Limitations include:

- Legitimate authentication forms receive risk points.
- The backend performs an additional webpage request.
- Dynamically rendered content may be unavailable.
- Authentication context is not adequately evaluated.
- Failed content retrieval increases the risk score.
- Independent URL retrieval requires stronger
  destination validation and request restrictions.

## 10. Domain Intelligence

The existing domain analyzer retrieves registration
information through WHOIS.

| Condition | Risk Contribution |
|---|---:|
| Domain younger than 30 days | 0.50 |
| Domain at least 30 days old | 0.00 |
| WHOIS lookup failure | 0.20 |

Missing registration information may increase the
risk score even when no malicious evidence exists.

The code passes the URL network location, potentially including a port, to WHOIS. If a list of registration dates is returned, it takes the first date. Lookup and date-processing errors caught inside this module yield 0.20. The separate handler in `main.py` uses 0.10 only if an exception escapes the module. These are alternative paths.

## 11. Brand Impersonation Detection

The existing implementation uses:

- Levenshtein distance
- Character substitution normalization
- Brand keyword matching
- Numeric character detection

The system contains eight recognized brands.

| Condition | Returned Score |
|---|---:|
| Exact known brand | 0.00 |
| Edit distance of two or less | 0.90 |
| Brand keyword detected | 0.80 |
| Numeric character fallback | 0.60 |

The function stops at the first matching brand in list order. It compares cleaned and normalized spellings and can return before evaluating later brands. A match here contributes only the typo module score. The earlier trust check can bypass scoring entirely.

The numeric fallback rule can incorrectly associate
ordinary numeric domain names with brand impersonation.

## 12. Existing Risk Calculation

The final score is calculated using the following
weighted combination.

```
Final Score =
    (0.40 × URL Heuristic Score)
  + (0.30 × Content Score)
  + (0.20 × Domain Score)
  + (0.35 × Typo Score)
```

An additional score of 0.30 is applied when both
the content score and typo score exceed 0.30.

The final result is restricted to the range 0–1.

The weights sum to 1.25 before the bonus. The implementation contains no calibration procedure. A score of 0.90 cannot be interpreted as a 90% probability that a page is phishing.

## 13. Existing Classification Thresholds

| Score Range | Classification |
|---|---|
| Below 0.30 | SAFE |
| 0.30 to below 0.65 | SUSPICIOUS |
| 0.65 and above | MALICIOUS |

The system does not provide a separate classification
for insufficient evidence or incomplete assessments.

## 14. Preliminary False-Positive Case Study

The scoring replay used `https://shop24.com` as an offline input string. Domain extraction was simulated with label `shop24` and suffix `com`. The content and domain-age functions were replaced with fixed scores of 0.50 and 0.20. The original heuristic, typo, weighting and classification logic ran on those inputs. No live page was inspected, and no claim is made about this site's actual status.

| Detection Component | Weighted Contribution |
|---|---:|
| Alphabetic and numeric combination | 0.20 |
| Login form analysis | 0.15 |
| WHOIS failure | 0.04 |
| Numeric substitution fallback | 0.21 |
| Additional combined pattern bonus | 0.30 |
| Total | 0.90 |

**Final classification — MALICIOUS.** The first two digit-related checks alone yield 0.40 × 0.50 + 0.35 × 0.60 = 0.41. With the form and a zero domain-age score, the total rises to 0.86. The simulated WHOIS failure adds the last 0.04. The blocking threshold was crossed before the lookup penalty.

| Same label, different simulated observations | Score | Classification |
|---|---:|---|
| No form, zero domain-age score | 0.41 | SUSPICIOUS |
| Ordinary login form, zero domain-age score | 0.86 | MALICIOUS |
| Ordinary login form, failed lookup | 0.90 | MALICIOUS |

The scenario demonstrates how correlated indicators
and unavailable information can collectively produce
a high-risk classification.

This is an illustrative scoring simulation and does
not establish the real-world false-positive rate.

The scenario will require reproducible regression
testing during the experimental phase.

## 15. Identified Limitations

| ID | Limitation |
|---|---|
| SS-01 | Insufficient URL validation |
| SS-02 | Mandatory backend dependency |
| SS-03 | Incorrect URL normalization |
| SS-04 | Excessive trusted-domain assumptions |
| SS-05 | Incorrect blocklist substring matching |
| SS-06 | Excessive heuristic sensitivity |
| SS-07 | Limited webpage context |
| SS-08 | Missing information increases risk |
| SS-09 | Excessive typo detection sensitivity |
| SS-10 | Uncalibrated scoring algorithm |
| SS-11 | Duplicate evidence counting |
| SS-12 | Misleading confidence calculation |
| SS-13 | Missing uncertainty classification |

These findings are preliminary observations from
source-code analysis. Their practical impact requires
experimental validation.

## 16. Additional Engineering Limitations

- Dependencies are not pinned to specific versions.
- Broad exception handling reduces diagnostic clarity.
- External lookups introduce additional latency.
- Early-return responses have inconsistent schemas.
- The scored response displays a rescaled risk score as confidence. The early returns always show 100%.
- The reviewed baseline does not include a labelled benchmark or a replay script.

## 17. Proposed Research Improvements

ShieldScan 2.0 will investigate the following methods:

1. Context-aware risk assessment.
2. Independent evidence grouping.
3. Duplicate evidence reduction.
4. Structured hostname validation.
5. Verified domain ownership analysis.
6. Uncertainty-aware classification.
7. Privacy-preserving local processing.
8. Lightweight machine learning classification.
9. Experimentally evaluated decision thresholds.
10. Explainable security assessments.

## 18. Planned Evaluation Metrics

Report one outcome per labelled visit within a predefined time window. Distinguish the backend label from the browser action. For example, the extension can redirect on a JSON error object with no valid label (SS-16).

| Measure | Definition |
|---|---|
| False-positive rate | Benign visits labelled SUSPICIOUS or MALICIOUS divided by all eligible benign visits. |
| False-block rate | Benign visits interrupted by the extension divided by all eligible benign visits. |
| Recall | Phishing visits flagged within the window divided by all eligible phishing visits, including undecided cases. |
| Precision | Confirmed phishing visits flagged divided by all flagged visits. |
| Coverage | Eligible visits receiving a valid decision divided by all eligible visits. Record missing decisions by reason. |
| Secondary outcomes | Report F1, confusion counts, median and 95th-percentile latency, memory and CPU use. Report accuracy among decided visits alongside coverage. |

Keep unavailable decisions separate in the raw data. Freeze train, validation and test groups by site and campaign before tuning. Use identical replay inputs for all scoring variants. Report controlled fixtures separately from real-world evaluation.

## 19. Research Hypothesis

Incorporating authentication context, grouping
correlated detection evidence and explicitly handling
missing information may reduce false-positive
classifications while maintaining phishing detection
effectiveness.

This hypothesis must be evaluated using independent
labelled datasets and controlled browser experiments.

## 20. Conclusion

ShieldScan 1.0 provides a modular baseline for
rule-based phishing detection.

The preliminary analysis identifies limitations in
evidence aggregation, domain identity validation,
content interpretation and uncertainty handling.

These limitations motivate the proposed development
and experimental evaluation of ShieldScan 2.0.

## 21. Source References

Repository:
https://github.com/Manush28/ShieldScan

Research baseline:
https://github.com/Manush28/ShieldScan/tree/v1.0.0/backend

The original implementation is preserved under
the Git tag v1.0.0 for future comparison.

### Implementation evidence

- [`feature_extractor.py`](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/feature_extractor.py)
- [`heuristics.py`](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/heuristics.py)
- [`content_analyzer.py`](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/content_analyzer.py)
- [`domain_analyzer.py`](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/domain_analyzer.py)
- [`typo_detector.py`](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/typo_detector.py)
- [`scorer.py`](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/scorer.py)
- [`requirements.txt`](https://github.com/Manush28/ShieldScan/blob/v1.0.0/backend/requirements.txt)
