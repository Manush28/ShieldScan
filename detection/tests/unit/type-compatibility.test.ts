import { expect, test } from "vitest";
import { BROWSER_SCHEMA } from "../../src/types/browser.types";
import { ML_FEATURE_NAMES, ML_SCHEMA } from "../../src/types/ml.types";
import type { BrowserDecisionResponse, BrowserObservation } from "../../src/types/browser.types";
import type { DetectionAssessment } from "../../src/types/detection.types";
import type { SecurityEvidence, EvidenceGroup } from "../../src/types/evidence.types";
import type { MLRequest, MLResponse } from "../../src/types/ml.types";
import type { ScoringInput, ScoringResult } from "../../src/types/scoring.types";
import type { AdapterResult, DetectionAdapter } from "../../src/types/adapter.types";

// Vitest checks the actual values exported by the modules.
test("browser schema matches the extension contract", () => {
  expect(BROWSER_SCHEMA).toBe("browser-v0");
});

test("ML schema and feature order match the model contract", () => {
  expect(ML_SCHEMA).toBe("v0");
  expect(ML_FEATURE_NAMES).toEqual([
    "host_length", "digit_count", "hyphen_count", "is_ip",
  ]);
});

// Only tsc checks this function. It is intentionally never called.
// Each @ts-expect-error must correspond to a rejected assignment.
// If a forbidden combination starts compiling, tsc reports TS2578.
function checkContracts(adapter: DetectionAdapter) {
  const base = { schema: BROWSER_SCHEMA, requestId: "fixture-1" } as const;
  const observation = {
    ...base, host: "portal.example", scheme: "https",
    formVisible: true, passwordFieldPresent: true, actionRelation: "same-origin",
  } as const satisfies BrowserObservation;
  const result: Promise<AdapterResult> = adapter.assess(observation);
  // @ts-expect-error Only HTTP and HTTPS are supported.
  const badScheme: BrowserObservation = { ...observation, scheme: "file" };
  // @ts-expect-error A string cannot stand in for a boolean.
  const badFlag: BrowserObservation = { ...observation, formVisible: "true" };

  const low = { ...base, verdict: "LOW_RISK", action: "ALLOW", reasons: [], missing: [] } as const;
  const review = { ...base, verdict: "REVIEW", action: "WARN", reasons: ["CHECK_DESTINATION"], missing: [] } as const;
  const high = { ...base, verdict: "HIGH_RISK", action: "INTERRUPT", reasons: ["DOMAIN_MISMATCH"], missing: [] } as const;
  const unknown = { ...base, verdict: "UNKNOWN", action: "INFORM", reasons: [], missing: ["FORM_CHECK"] } as const;
  const valid: readonly BrowserDecisionResponse[] = [low, review, high, unknown];
  // @ts-expect-error A high-risk verdict cannot allow navigation.
  const badPair: BrowserDecisionResponse = { ...high, action: "ALLOW" };
  // @ts-expect-error A warning needs an explanation.
  const noReason: BrowserDecisionResponse = { ...review, reasons: [] };
  // @ts-expect-error An unknown verdict must identify a missing check.
  const noMissing: BrowserDecisionResponse = { ...unknown, missing: [] };
  // @ts-expect-error An incomplete observation cannot be classified as low risk.
  const falseAllow: BrowserDecisionResponse = { ...low, missing: ["HOST_CHECK"] };

  const meta = {
    configuration: "rules-only",
    metadata: { rulesetVersion: "fixture", modelVersion: null, processingTimeMs: 1 },
  } as const;
  const complete = { ...meta, status: "complete", riskScore: 0, decision: low } as const satisfies DetectionAssessment;
  const incomplete = {
    ...meta, status: "incomplete", riskScore: null,
    failureCode: "INSUFFICIENT_EVIDENCE", decision: unknown,
  } as const satisfies DetectionAssessment;
  // @ts-expect-error A completed assessment cannot return UNKNOWN.
  const badComplete: DetectionAssessment = { ...complete, decision: unknown };
  // @ts-expect-error A missing assessment score is not zero.
  const badIncomplete: DetectionAssessment = { ...incomplete, riskScore: 0 };

  const signal = {
    id: "e1", category: "URL", source: "URL_ANALYZER",
    signal: "HOST_DIGITS", explanation: "Synthetic fixture",
  } as const;
  const observed = { ...signal, availability: "OBSERVED", severity: 0.2 } as const satisfies SecurityEvidence;
  const absent = { ...signal, availability: "ABSENT", severity: 0 } as const satisfies SecurityEvidence;
  const unavailable = { ...signal, availability: "UNAVAILABLE", severity: null } as const satisfies SecurityEvidence;
  const group = {
    signal: signal.signal, contributingEvidence: [observed], suppressedEvidence: [],
    aggregationStrategy: "MAX", groupedSeverity: 0.2,
  } as const satisfies EvidenceGroup;
  // @ts-expect-error Unavailable evidence must keep a null severity.
  const badSeverity: SecurityEvidence = { ...unavailable, severity: 0 };
  // @ts-expect-error Only observed evidence can contribute to a group.
  const badGroup: EvidenceGroup = { ...group, contributingEvidence: [absent] };

  const request: MLRequest = { schema: ML_SCHEMA, features: [9, 6, 0, 1] };
  // @ts-expect-error The IP flag is binary.
  const badIp: MLRequest = { ...request, features: [9, 6, 0, 2] };
  // @ts-expect-error The model requires exactly four features.
  const shortVector: MLRequest = { ...request, features: [9, 6, 0] };
  const prediction = { schema: ML_SCHEMA, status: "ok", model: "fixture", score: 0.4 } as const satisfies MLResponse;
  const missingModel = {
    schema: ML_SCHEMA, status: "unavailable", reason: "model_unavailable", score: null,
  } as const satisfies MLResponse;
  // @ts-expect-error Model unavailability cannot be encoded as zero risk.
  const badPrediction: MLResponse = { ...missingModel, score: 0 };

  const scores = { url: 0, domain: 0, brand: 0, authentication: 0 };
  const weights = { url: 0.25, domain: 0.25, brand: 0.25, authentication: 0.25 };
  const rules = { configuration: "rules-only", scores, weights } as const satisfies ScoringInput;
  const hybrid = {
    configuration: "hybrid", scores, prediction,
    weights: { ...weights, url: 0.15, machineLearning: 0.1 },
  } as const satisfies ScoringInput;
  // @ts-expect-error Rules-only input excludes model predictions.
  const mixed: ScoringInput = { ...rules, prediction };
  // @ts-expect-error Hybrid scoring requires a successful prediction.
  const badHybrid: ScoringInput = { ...hybrid, prediction: missingModel };
  const failed = {
    status: "failed", configuration: "hybrid", riskScore: null,
    failureCode: "ML_PREDICTION_UNAVAILABLE",
  } as const satisfies ScoringResult;
  // @ts-expect-error Failed calculations cannot produce a numeric score.
  const badScore: ScoringResult = { ...failed, riskScore: 0 };

  const ok: AdapterResult = { status: "ok", response: incomplete.decision };
  const failure: AdapterResult = { status: "failed", failureCode: "ML_UNAVAILABLE_NO_FALLBACK" };
  // @ts-expect-error Adapter failures cannot return a browser verdict.
  const contradictory: AdapterResult = { ...failure, response: low };
  // @ts-expect-error Adapter successes cannot carry internal failure codes.
  const badSuccess: AdapterResult = { ...ok, failureCode: "TIMEOUT" };
}
