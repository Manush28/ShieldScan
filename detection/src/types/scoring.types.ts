/**
 * ShieldScan 2.0
 * Risk Scoring Types
 *
 * Defines scoring inputs, configurable weights,
 * classification thresholds and scoring results.
 */

import type {
  DetectionConfiguration,
} from "./detection.types";

import type {
  EvidenceCategory,
} from "./evidence.types";

import type {
  MLSuccessResponse,
} from "./ml.types";

// ============================================
// Heuristic category scores
// ============================================

export interface HeuristicScores {
  readonly url: number;

  readonly domain: number;

  readonly brand: number;

  readonly authentication: number;
}

// ============================================
// Heuristic scoring weights
// ============================================

export interface HeuristicWeights {
  readonly url: number;

  readonly domain: number;

  readonly brand: number;

  readonly authentication: number;
}

// ============================================
// Hybrid scoring weights
// ============================================

export interface HybridWeights
  extends HeuristicWeights {
  readonly machineLearning: number;
}

// ============================================
// Classification thresholds
// ============================================

export interface RiskThresholds {
  readonly reviewThreshold: number;

  readonly highRiskThreshold: number;
}

// ============================================
// Rules-only scoring input
// ============================================

export interface RulesOnlyScoringInput {
  readonly configuration: "rules-only";

  readonly scores: HeuristicScores;

  readonly weights: HeuristicWeights;

  readonly prediction?: never;
}

// ============================================
// Hybrid scoring input
// ============================================

export interface HybridScoringInput {
  readonly configuration: "hybrid";

  readonly scores: HeuristicScores;

  readonly weights: HybridWeights;

  readonly prediction: MLSuccessResponse;
}

// ============================================
// Combined scoring input
// ============================================

export type ScoringInput =
  | RulesOnlyScoringInput
  | HybridScoringInput;

// ============================================
// Individual score contribution
// ============================================

export interface ScoreContribution {
  readonly category: EvidenceCategory;

  readonly rawScore: number;

  readonly effectiveWeight: number;

  readonly weightedScore: number;
}

// ============================================
// Successful scoring result
// ============================================

export interface SuccessfulScoringResult {
  readonly status: "success";

  readonly configuration: DetectionConfiguration;

  /**
   * Final normalized risk score.
   * Must be finite and between 0 and 1.
   */
  readonly riskScore: number;

  readonly contributions:
    readonly ScoreContribution[];

  readonly rulesetVersion: string;
}

// ============================================
// Scoring failure codes
// ============================================

export type ScoringFailureCode =
  | "INVALID_CATEGORY_SCORE"
  | "INVALID_WEIGHT"
  | "INVALID_WEIGHT_SUM"
  | "INVALID_THRESHOLD"
  | "MISSING_REQUIRED_EVIDENCE"
  | "ML_PREDICTION_UNAVAILABLE"
  | "INVALID_ML_PREDICTION"
  | "INVALID_FINAL_SCORE"
  | "CALCULATION_FAILED";

// ============================================
// Unsuccessful scoring result
// ============================================

export interface FailedScoringResult {
  readonly status: "failed";

  readonly configuration: DetectionConfiguration;

  readonly riskScore: null;

  readonly failureCode: ScoringFailureCode;
}

// ============================================
// Final scoring result
// ============================================

export type ScoringResult =
  | SuccessfulScoringResult
  | FailedScoringResult;