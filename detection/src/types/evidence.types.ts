/**
 * ShieldScan 2.0
 * Security Evidence Types
 *
 * Defines security observations, evidence availability,
 * evidence grouping and duplicate contribution tracking.
 */

// ============================================
// Evidence categories
// ============================================

export type EvidenceCategory =
  | "URL"
  | "DOMAIN"
  | "BRAND"
  | "AUTHENTICATION"
  | "MACHINE_LEARNING";

// ============================================
// Evidence sources
// ============================================

export type EvidenceSource =
  | "URL_ANALYZER"
  | "DOMAIN_ANALYZER"
  | "BRAND_ANALYZER"
  | "CONTEXT_ANALYZER"
  | "ML_ADAPTER";

// ============================================
// Underlying evidence signals
// ============================================

export type EvidenceSignal =
  | "HOST_LENGTH"
  | "HOST_DIGITS"
  | "HOST_HYPHENS"
  | "IP_ADDRESS"
  | "DOMAIN_IDENTITY"
  | "DOMAIN_STRUCTURE"
  | "BRAND_SIMILARITY"
  | "UNICODE_CONFUSABLE"
  | "AUTHENTICATION_FORM"
  | "FORM_DESTINATION"
  | "ML_PREDICTION";

// ============================================
// Evidence availability
// ============================================

export type EvidenceAvailability =
  | "OBSERVED"
  | "ABSENT"
  | "UNAVAILABLE"
  | "NOT_APPLICABLE";

// ============================================
// Common evidence properties
// ============================================

interface EvidenceBase {
  readonly id: string;

  readonly category: EvidenceCategory;

  readonly source: EvidenceSource;

  readonly signal: EvidenceSignal;

  readonly explanation: string;
}

// ============================================
// Observed evidence
// ============================================

export interface ObservedEvidence extends EvidenceBase {
  readonly availability: "OBSERVED";

  /**
   * Normalized contribution between 0 and 1.
   * Runtime validation is required.
   */
  readonly severity: number;
}

// ============================================
// Confirmed absence of evidence
// ============================================

export interface AbsentEvidence extends EvidenceBase {
  readonly availability: "ABSENT";

  readonly severity: 0;
}

// ============================================
// Unavailable evidence
// ============================================

export interface UnavailableEvidence extends EvidenceBase {
  readonly availability: "UNAVAILABLE";

  readonly severity: null;
}

// ============================================
// Evidence that does not apply
// ============================================

export interface NotApplicableEvidence extends EvidenceBase {
  readonly availability: "NOT_APPLICABLE";

  readonly severity: null;
}

// ============================================
// Combined security evidence type
// ============================================

export type SecurityEvidence =
  | ObservedEvidence
  | AbsentEvidence
  | UnavailableEvidence
  | NotApplicableEvidence;

// ============================================
// Evidence aggregation strategy
// ============================================

export type AggregationStrategy =
  | "MAX"
  | "ADDITIVE_CAPPED";

// ============================================
// Grouped evidence
// ============================================

export interface EvidenceGroup {
  readonly signal: EvidenceSignal;

  readonly contributingEvidence: readonly ObservedEvidence[];

  readonly suppressedEvidence: readonly ObservedEvidence[];

  readonly aggregationStrategy: AggregationStrategy;

  /**
   * Final normalized group contribution.
   */
  readonly groupedSeverity: number;
}

// ============================================
// Evidence grouping summary
// ============================================

export interface EvidenceSummary {
  readonly totalEvidence: number;

  readonly observedCount: number;

  readonly absentCount: number;

  readonly unavailableCount: number;

  readonly notApplicableCount: number;

  readonly suppressedCount: number;

  readonly groupCount: number;
}

// ============================================
// Final evidence collection
// ============================================

export interface EvidenceCollection {
  readonly evidence: readonly SecurityEvidence[];

  readonly groups: readonly EvidenceGroup[];

  readonly summary: EvidenceSummary;
}