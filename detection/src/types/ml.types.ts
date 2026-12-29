/**
 * ShieldScan 2.0
 * Machine Learning Interface Types
 *
 * Defines feature vectors, prediction requests,
 * model responses and export metadata.
 *
 * Feature schema: v0
 */

// ============================================
// Machine learning schema version
// ============================================

export const ML_SCHEMA = "v0" as const;

export type MLSchema = typeof ML_SCHEMA;

// ============================================
// Approved feature ordering
// ============================================

export const ML_FEATURE_NAMES = [
  "host_length",
  "digit_count",
  "hyphen_count",
  "is_ip",
] as const;

export type MLFeatureName =
  (typeof ML_FEATURE_NAMES)[number];

// ============================================
// Binary feature indicator
// ============================================

export type BinaryIndicator = 0 | 1;

// ============================================
// Machine learning feature vector
// ============================================

export type MLFeatureVector = readonly [
  hostLength: number,
  digitCount: number,
  hyphenCount: number,
  isIp: BinaryIndicator,
];

// ============================================
// Machine learning request
// ============================================

export interface MLRequest {
  readonly schema: MLSchema;

  readonly features: MLFeatureVector;
}

// ============================================
// Machine learning failure codes
// ============================================

export type MLFailureCode =
  | "model_unavailable"
  | "invalid_input"
  | "schema_mismatch"
  | "model_mismatch"
  | "inference_failed"
  | "invalid_output"
  | "inference_timeout";

// ============================================
// Successful prediction
// ============================================

export interface MLSuccessResponse {
  readonly schema: MLSchema;

  readonly model: string;

  readonly status: "ok";

  /**
   * Finite normalized model output between 0 and 1.
   * Runtime validation is required.
   */
  readonly score: number;
}

// ============================================
// Unavailable prediction
// ============================================

export interface MLUnavailableResponse {
  readonly schema: MLSchema;

  readonly status: "unavailable";

  readonly score: null;

  readonly reason: MLFailureCode;
}

// ============================================
// Combined machine learning response
// ============================================

export type MLResponse =
  | MLSuccessResponse
  | MLUnavailableResponse;

// ============================================
// Machine learning class labels
// ============================================

export type MLClassLabel = 0 | 1;

// ============================================
// Four-element model parameter vector
// ============================================

export type MLParameterVector = readonly [
  number,
  number,
  number,
  number,
];

// ============================================
// Standardization parameters
// ============================================

export interface StandardScalerParameters {
  readonly type: "standard-scaler";

  readonly mean: MLParameterVector;

  readonly scale: MLParameterVector;
}

// ============================================
// Logistic regression model export
// ============================================

export interface LogisticRegressionModel {
  readonly modelType: "logistic-regression";

  readonly modelVersion: string;

  readonly schema: MLSchema;

  readonly featureNames: typeof ML_FEATURE_NAMES;

  readonly classes: readonly [0, 1];

  readonly positiveClass: 1;

  readonly preprocessing: StandardScalerParameters;

  readonly weights: MLParameterVector;

  readonly intercept: number;
}

// ============================================
// Machine learning adapter
// ============================================

export interface MLAdapter {
  predict(request: MLRequest): Promise<MLResponse>;
}
