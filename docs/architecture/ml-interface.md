# ShieldScan 2.0 — Machine Learning Interface Specification

## 1. Document Information

- Project: ShieldScan 2.0
- Document Version: 0.1
- Interface Version: v0
- Date: 29 December 2026
- Detection Engine Developer: Manush
- Machine Learning Developer: Namra
- Browser Extension Developer: Vineet
- Status: Proposed for technical review
- Execution Environment: Local browser
- Training Environment: Python
- Detection Engine Language: TypeScript

---

## 2. Objective

This document defines the proposed communication interface
between the ShieldScan detection engine and the machine
learning module.

The primary objectives are:

- Enable independent development.
- Maintain consistent feature extraction.
- Support reproducible experiments.
- Enable local machine learning inference.
- Preserve browser privacy.
- Support operation without a continuously running server.
- Handle unavailable machine learning predictions.
- Prevent incompatible model integration.

The machine learning module provides supplementary evidence
to the detection engine.

The detection engine retains responsibility for final
classification and risk assessment.

---

## 3. Development Responsibilities

### 3.1 Manush — Detection Engine

Responsibilities:

- Hostname normalization.
- Production feature extraction.
- Feature validation.
- Machine learning adapter implementation.
- Model input preparation.
- Prediction validation.
- Hybrid risk calculation.
- Evidence correlation analysis.
- Final classification.
- Browser response generation.

### 3.2 Namra — Machine Learning

Responsibilities:

- Dataset acquisition and documentation.
- Dataset preprocessing.
- Feature engineering.
- Reference feature extraction in Python.
- Model training.
- Model comparison.
- Hyperparameter selection.
- Model export.
- Reference prediction generation.
- Experimental evaluation.
- Model documentation.

### 3.3 Vineet — Browser Extension

Responsibilities:

- Collect approved browser observations.
- Provide hostname and authentication context.
- Display validated detection results.
- Handle incomplete assessments.
- Verify packaged model operation.
- Measure browser execution performance.

The browser extension must not independently interpret
machine learning scores as final security decisions.

---

## 4. Proposed Execution Architecture

The machine learning model will be trained offline using
Python.

After training and evaluation, a compatible representation
of the selected model will be exported for local execution.

The browser extension will not require Python to be installed
on the end user's system.

The proposed execution pipeline is:

1. Browser observes an eligible webpage.
2. Browser sends approved observations to the detection engine.
3. Detection engine validates and normalizes the hostname.
4. Detection engine extracts numerical features.
5. Machine learning adapter validates the feature vector.
6. Local machine learning model generates a prediction.
7. Detection engine validates the prediction.
8. Detection engine evaluates heuristic and ML evidence.
9. Decision engine generates the final classification.
10. Browser receives the approved decision response.

---

## 5. Interface Design Principles

The interface must satisfy the following requirements:

- Deterministic feature extraction.
- Fixed feature ordering.
- Explicit data types.
- Versioned feature schemas.
- Consistent training and inference behavior.
- Local execution by default.
- Explicit failure handling.
- No dependency on remote prediction services.
- No collection of authentication credentials.
- No automatic model updates from unverified feedback.

---

## 6. Initial Feature Schema

The initial feature schema is identified as v0.

This schema establishes a minimum integration baseline.

The four initial features are experimental and do not
represent the final feature set.

| Index | Feature | Type | Description |
|---|---|---|---|
| 0 | host_length | Integer | Length of normalized hostname |
| 1 | digit_count | Integer | Number of ASCII digits |
| 2 | hyphen_count | Integer | Number of hyphens |
| 3 | is_ip | Integer | IP address indicator |

The feature order must remain identical during model training,
validation, export and browser inference.

Changing feature order requires a new schema version.

---

## 7. Hostname Normalization Requirements

Feature extraction must operate on a consistently normalized
hostname.

The normalization process must:

- Use validated browser hostname information.
- Convert hostname letters to lowercase.
- Use an agreed ASCII representation for internationalized domains.
- Exclude URL scheme.
- Exclude username and password components.
- Exclude explicit port numbers.
- Exclude URL paths.
- Exclude query parameters.
- Exclude fragments.
- Remove a single trailing DNS root dot.
- Reject empty or invalid hostnames.

The hostname includes applicable subdomains.

The hostname must not be confused with the registrable
domain alone.

Python and TypeScript implementations must produce identical
normalized values for the agreed test cases.

IP address representation and internationalized domain
normalization require dedicated compatibility tests.

---

## 8. Feature Definitions

### 8.1 Host Length

Feature name: host_length

Description:

The total number of characters in the normalized ASCII
hostname.

The calculation includes:

- Letters.
- Digits.
- Dots.
- Hyphens.
- Other valid characters in the agreed canonical representation.

Example:

Hostname: shop24.example

Expected value: 14

---

### 8.2 Digit Count

Feature name: digit_count

Description:

The number of ASCII numeric characters from 0 to 9
in the normalized hostname.

Example:

Hostname: shop24.example

Expected value: 2

Numeric characters do not independently establish
maliciousness.

---

### 8.3 Hyphen Count

Feature name: hyphen_count

Description:

The number of literal hyphen characters in the normalized
hostname.

Example:

Hostname: my-shop.example

Expected value: 1

Internationalized domain representations may contain
hyphens as part of their encoding.

This characteristic must be considered during evaluation.

---

### 8.4 IP Address Indicator

Feature name: is_ip

Description:

Indicates whether the normalized hostname represents
a valid IP address literal.

Allowed values:

- 0 — Hostname is not an IP address.
- 1 — Hostname is an IP address.

The implementation must use validated address parsing.

The presence of an IP address must not independently
authorize a malicious classification.

---

## 9. Reference Feature Vectors

The following synthetic examples establish initial testing
requirements.

| Hostname | host_length | digit_count | hyphen_count | is_ip |
|---|---:|---:|---:|---:|
| example.com | 11 | 0 | 0 | 0 |
| shop24.example | 14 | 2 | 0 | 0 |
| shop7.example | 13 | 1 | 0 | 0 |
| my-shop.example | 15 | 0 | 1 | 0 |
| example123.com | 14 | 3 | 0 | 0 |
| login.example.com | 17 | 0 | 0 | 0 |
| 192.0.2.1 | 9 | 6 | 0 | 1 |

These examples represent offline feature extraction tests.

They do not establish the security classification of any
website.

Additional test vectors must cover:

- Uppercase hostname normalization.
- Internationalized domain names.
- Trailing root dots.
- IPv6 address representation.
- Empty input.
- Invalid hostname input.
- Unsupported input types.

---

## 10. Machine Learning Request Format

### 10.1 Request Structure

```json
{
  "schema": "v0",
  "features": [14, 2, 0, 0]
}
```

### 10.2 Request Fields

| Field | Type | Required |
|---|---|---|
| schema | String | Yes |
| features | Array of numbers | Yes |

The features array must contain exactly four values
for schema v0.

Feature values must correspond to the defined feature order.

### 10.3 Input Validation

The adapter must validate:

- Supported schema version.
- Exact feature count.
- Correct feature ordering through schema compatibility.
- Integer values for schema v0.
- Finite numerical values.
- Non-negative counts.
- Positive hostname length.
- Valid binary IP indicator.
- Absence of unexpected fields.

The digit count and hyphen count must not individually
or collectively exceed the hostname length.

Invalid inputs must be rejected before inference.

Feature ordering cannot be verified from numerical values
alone. Schema and model metadata must also be checked.

---

## 11. Machine Learning Response Format

### 11.1 Successful Prediction

```json
{
  "schema": "v0",
  "model": "demo",
  "status": "ok",
  "score": 0.28
}
```

The score above is synthetic and is provided only to
illustrate the response structure.

### 11.2 Successful Response Requirements

| Field | Type | Description |
|---|---|---|
| schema | String | Supported feature schema |
| model | String | Approved model version identifier |
| status | String | Prediction status |
| score | Number | Normalized model output |

The score must be finite and within the inclusive range
from 0 to 1.

A higher score represents stronger model support for
the phishing class.

The score must not be presented as a calibrated probability
without independent calibration assessment.

---

## 12. Unavailable Prediction Format

If a prediction cannot be generated reliably, the machine
learning adapter must return an explicit unavailable result.

```json
{
  "schema": "v0",
  "status": "unavailable",
  "score": null,
  "reason": "model_unavailable"
}
```

### 12.1 Proposed Failure Codes

| Failure Code | Description |
|---|---|
| model_unavailable | Model is unavailable |
| invalid_input | Feature validation failed |
| schema_mismatch | Feature schema is incompatible |
| model_mismatch | Model metadata is incompatible |
| inference_failed | Prediction execution failed |
| invalid_output | Prediction is malformed |
| inference_timeout | Inference exceeded the approved limit |

All unavailable responses must contain a null score.

An unavailable prediction must not be replaced with an
arbitrary numerical risk value.

The adapter must handle failures without crashing the
complete detection pipeline.

---

## 13. Machine Learning Class Definitions

The proposed binary classification labels are:

| Label | Meaning |
|---|---|
| 0 | Legitimate |
| 1 | Phishing |

The model export must document:

- Class ordering.
- Positive class identifier.
- Feature schema version.
- Prediction output interpretation.
- Model version.
- Required preprocessing.

The detection engine must verify the positive class mapping
before interpreting model predictions.

Uncertain dataset labels must be excluded or documented
separately.

Training labels must not be derived from ShieldScan's
existing heuristic predictions.

---

## 14. Candidate Machine Learning Models

The following models will be investigated.

### 14.1 Dummy Classifier

Purpose:

- Establish a simple experimental baseline.
- Identify misleading accuracy caused by class imbalance.

### 14.2 Logistic Regression

Purpose:

- Establish a lightweight classification baseline.
- Support interpretable model coefficients.
- Enable compact browser-compatible export.

### 14.3 Random Forest

Purpose:

- Evaluate nonlinear relationships between features.
- Compare predictive performance with Logistic Regression.
- Investigate computational and model-size trade-offs.

The selected production model will depend on measured
performance and browser compatibility.

The model with the highest accuracy is not automatically
the most suitable deployment candidate.

---

## 15. Model Export Requirements

The selected machine learning model must support local
browser inference.

### 15.1 Logistic Regression Export

A proposed JSON representation contains:

```json
{
  "modelType": "logistic-regression",
  "modelVersion": "demo-0.1",
  "schema": "v0",
  "featureNames": [
    "host_length",
    "digit_count",
    "hyphen_count",
    "is_ip"
  ],
  "classes": [0, 1],
  "positiveClass": 1,
  "preprocessing": {
    "type": "standard-scaler",
    "mean": [0, 0, 0, 0],
    "scale": [1, 1, 1, 1]
  },
  "weights": [0, 0, 0, 0],
  "intercept": 0
}
```

All numerical values above are placeholders.

This example must not be used as a trained production model.

Actual parameters must be exported from the approved
trained model.

### 15.2 Alternative Model Export

Random Forest or other model families require compatible
representations and inference implementations.

A tree-based model must not be converted into an unrelated
linear model representation.

Any alternative runtime must be evaluated for:

- Browser compatibility.
- Package size.
- Inference latency.
- Memory consumption.
- Extension policy compatibility.
- Offline execution.
- Prediction consistency.

---

## 16. Logistic Regression Inference

For a selected Logistic Regression model using standardized
features, the browser implementation must reproduce the
training pipeline.

### 16.1 Feature Standardization

Z(i) = (X(i) - Mean(i)) / Scale(i)

Where:

- X represents the input feature.
- Mean represents the fitted training mean.
- Scale represents the fitted training scale.
- Z represents the standardized feature.

### 16.2 Weighted Calculation

L = Intercept + Sum(Weight(i) × Z(i))

### 16.3 Sigmoid Function

M = 1 / (1 + exp(-L))

Where M represents the model output for the positive class
when the exported class ordering supports this interpretation.

The implementation must use numerically stable calculations.

Actual preprocessing must exactly match the trained model.

Invalid or zero scale values in exported metadata must
be rejected.

---

## 17. Hybrid Detection Integration

The machine learning prediction is one component of the
proposed detection methodology.

Preliminary hybrid calculation:

R = 0.15U + 0.20D + 0.25B + 0.25C + 0.15M

Where:

- U represents URL characteristic risk.
- D represents domain identity risk.
- B represents brand impersonation risk.
- C represents authentication context risk.
- M represents machine learning output.

These weights are provisional experimental parameters.

The integration must investigate overlapping evidence
between machine learning and heuristic features.

For example, digit count may contribute to both a heuristic
rule and a machine learning prediction.

The experimental evaluation must determine whether combining
these signals creates unnecessary duplicate contributions.

The machine learning model cannot independently authorize
a browser interruption.

---

## 18. Fallback Behaviour

The detection engine must support the following configurations.

### 18.1 Hybrid Configuration

Requirements:

- Required heuristic evidence is available.
- Model is loaded.
- Feature schema is compatible.
- Model metadata is valid.
- Prediction is successfully generated.
- Hybrid configuration has been validated.

### 18.2 Rules-Only Configuration

Used when machine learning is unavailable or intentionally
disabled and the rules-only configuration is independently
validated.

Preliminary calculation:

R_rules = (0.15U + 0.20D + 0.25B + 0.25C) / 0.85

This configuration requires all applicable rule categories
to be available.

### 18.3 Incomplete Assessment

If required observations are unavailable and no approved
fallback configuration exists, the assessment must be
treated as incomplete.

The browser must receive an appropriate incomplete result
or adapter failure according to the browser contract.

Machine learning unavailability must never automatically
produce a LOW_RISK classification.

An ML-specific missing evidence code requires a coordinated
browser contract update before use.

---

## 19. Model Versioning

Every approved model must have a unique identifier.

Proposed naming examples:

- logistic-regression-v0.1
- logistic-regression-v0.2
- random-forest-v0.1

Each model release must document:

- Model identifier.
- Feature schema version.
- Training dataset version.
- Training configuration.
- Preprocessing parameters.
- Random seed.
- Evaluation metrics.
- Export date.
- Relevant Git commit.
- Known limitations.

Feature definitions must not change silently between
model versions.

A model trained using an incompatible feature schema
must be rejected.

---

## 20. Python and TypeScript Compatibility Testing

Namra will generate reference predictions using Python.

Manush will independently reproduce predictions using
the browser-compatible implementation.

Both implementations must receive identical feature vectors.

The proposed initial numerical tolerance is:

AbsoluteError <= 0.000001

Where:

AbsoluteError = |PythonScore - TypeScriptScore|

This tolerance is provisional for double-precision
implementations.

Additional tests must evaluate rounding differences near
classification thresholds.

Compatibility requirements:

- Identical normalized hostnames for agreed test cases.
- Identical feature ordering.
- Identical feature values.
- Identical preprocessing behavior.
- Correct class mapping.
- Equivalent prediction outputs within approved tolerance.
- No unexplained classification differences.
- Consistent failure handling.

Browser compatibility must not be claimed until the actual
browser implementation has passed the required tests.

---

## 21. Privacy and Model Integrity

The machine learning interface must not receive:

- Passwords.
- Authentication tokens.
- One-time passwords.
- Session cookies.
- Personal form values.
- Complete URLs.
- Browser history.
- Raw webpage contents.

The initial model receives only approved numerical features.

The production model must be packaged with the extension
or distributed through an approved update mechanism.

Model metadata must be validated before execution.

Unverified model artifacts must not be loaded.

User feedback must not automatically change model weights.

Raw training datasets must not be packaged with the
browser extension.

---

## 22. Experimental Evaluation

The following configurations will be compared:

1. Original ShieldScan v1.0.0.
2. Improved heuristic detection.
3. Machine learning only.
4. Hybrid heuristic and machine learning detection.
5. Complete integrated browser system.

Evaluation metrics include:

- Precision.
- Recall.
- F1-score.
- False-positive rate.
- False-negative rate.
- Decision coverage.
- Inference latency.
- Model size.
- Memory consumption.
- Browser execution performance.

Predictions must be evaluated using independently labelled
held-out data.

Related domains and campaigns must remain within the same
dataset partition.

Preprocessing parameters must be learned from training
data only.

Synthetic test cases and independently labelled evaluation
results must be reported separately.

The final model selection and thresholds must be frozen
before evaluating the held-out test set.

---

## 23. Independent Development Agreement

Manush may develop the machine learning adapter using
synthetic feature vectors and simulated model responses.

Namra may develop the training pipeline using documented
datasets and reference feature extraction.

Vineet may develop the browser interface using simulated
detection responses.

The three modules must conform to reviewed interface
specifications before integration.

Changes to a shared interface require:

1. Documentation update.
2. Compatibility review.
3. Updated test vectors.
4. Version update where applicable.
5. Integration testing.

Development may continue independently while proposed
interface changes are under review.

---

## 24. Initial Integration Checklist

- [ ] Feature definitions reviewed by Manush and Namra.
- [ ] Feature ordering confirmed.
- [ ] Hostname normalization rules confirmed.
- [ ] Python reference extraction implemented.
- [ ] TypeScript feature extraction implemented.
- [ ] Synthetic reference vectors verified.
- [ ] Model input validation implemented.
- [ ] Prediction response validation implemented.
- [ ] Failure handling implemented.
- [ ] Rules-only fallback evaluated.
- [ ] Model training completed.
- [ ] Model export completed.
- [ ] Python and TypeScript prediction parity verified.
- [ ] Browser inference verified.
- [ ] Offline operation verified.
- [ ] Performance testing completed.
- [ ] Comparative evaluation completed.
- [ ] Research limitations documented.

---

## 25. Current Status

| Component | Status |
|---|---|
| Initial feature schema | Proposed |
| ML request structure | Proposed |
| ML response structure | Proposed |
| Model export format | Proposed |
| Failure handling policy | Proposed |
| Python implementation | Pending verification |
| TypeScript implementation | Pending |
| Model selection | Pending |
| Model integration | Pending |
| Experimental validation | Pending |

---

## 26. Related Documents

- detection-methodology.md
- ../research/backend-analysis.md
- ../research/extension-analysis.md
- ../research/security-gap-analysis.md
- ../research/literature-comparison.md

---

## 27. Research Limitations

The initial four-feature schema is intended for interface
development and baseline experimentation.

Its ability to distinguish phishing websites from legitimate
websites has not been established.

The schema does not independently capture full brand identity,
authentication context or dynamic webpage behavior.

Additional features may be introduced after evaluating
their privacy implications, computational requirements,
availability and measurable contribution.

No claim of model superiority, research novelty or improved
detection accuracy is made before experimental validation.