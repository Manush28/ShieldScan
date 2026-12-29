/**
 * ShieldScan 2.0
 * Internal Detection Engine Types
 *
 * Defines normalized website information,
 * detection configurations and assessment results.
 */

import type {
  ActionRelation,
  BrowserDecisionResponse,
  SupportedScheme,
} from "./browser.types";

// ============================================
// Detection execution configuration
// ============================================

export type DetectionConfiguration =
  | "rules-only"
  | "hybrid";

// ============================================
// Normalized website information
// ============================================

export interface NormalizedWebsite {
  readonly hostname: string;
  readonly scheme: SupportedScheme;
  readonly isIpAddress: boolean;
  readonly hostLength: number;
  readonly digitCount: number;
  readonly hyphenCount: number;
}

// ============================================
// Domain identity information
// ============================================

export interface DomainIdentity {
  readonly hostname: string;
  readonly registrableDomain: string | null;
  readonly publicSuffix: string | null;
  readonly subdomain: string | null;
}

// ============================================
// Authentication context
// ============================================

export interface AuthenticationContext {
  readonly formVisible: boolean;
  readonly passwordFieldPresent: boolean;
  readonly actionRelation: ActionRelation;
}

// ============================================
// Detection input
// ============================================

export interface DetectionInput {
  readonly requestId: string;
  readonly website: NormalizedWebsite;
  readonly authentication: AuthenticationContext;
}

// ============================================
// Detection failure codes
// ============================================

export type DetectionFailureCode =
  | "INVALID_INPUT"
  | "INVALID_HOSTNAME"
  | "UNSUPPORTED_SCHEME"
  | "DOMAIN_ANALYSIS_FAILED"
  | "INSUFFICIENT_EVIDENCE"
  | "MODEL_UNAVAILABLE"
  | "SCORING_FAILED"
  | "INTERNAL_ERROR";

// ============================================
// Detection execution metadata
// ============================================

export interface DetectionMetadata {
  readonly rulesetVersion: string;
  readonly modelVersion: string | null;
  readonly processingTimeMs: number;
}

// ============================================
// Complete detection assessment
// ============================================

export interface CompleteDetectionAssessment {
  readonly status: "complete";

  readonly configuration: DetectionConfiguration;

  readonly riskScore: number;

  readonly decision: Exclude<
    BrowserDecisionResponse,
    { verdict: "UNKNOWN" }
  >;

  readonly metadata: DetectionMetadata;
}

// ============================================
// Incomplete detection assessment
// ============================================

export interface IncompleteDetectionAssessment {
  readonly status: "incomplete";

  readonly configuration: DetectionConfiguration;

  readonly riskScore: null;

  readonly failureCode: DetectionFailureCode;

  readonly decision: Extract<
    BrowserDecisionResponse,
    { verdict: "UNKNOWN" }
  >;

  readonly metadata: DetectionMetadata;
}

// ============================================
// Final internal detection assessment
// ============================================

export type DetectionAssessment =
  | CompleteDetectionAssessment
  | IncompleteDetectionAssessment;