/**
 * ShieldScan 2.0
 * Browser and Detection Engine Communication Types
 *
 * Interface version: browser-v0
 *
 * Defines the communication contract between the
 * browser extension and the local detection engine.
 */

// ============================================
// Interface version
// ============================================

export const BROWSER_SCHEMA = "browser-v0" as const;

export type BrowserSchema = typeof BROWSER_SCHEMA;

// ============================================
// Supported website protocols
// ============================================

export type SupportedScheme = "http" | "https";

// ============================================
// Authentication form destination relationship
// ============================================

export type ActionRelation =
  | "same-origin"
  | "cross-origin"
  | "absent"
  | "unsupported";

// ============================================
// Browser observation request
// ============================================

export interface BrowserObservation {
  readonly schema: BrowserSchema;
  readonly requestId: string;
  readonly host: string;
  readonly scheme: SupportedScheme;
  readonly formVisible: boolean;
  readonly passwordFieldPresent: boolean;
  readonly actionRelation: ActionRelation;
}

// ============================================
// Supported detection verdicts
// ============================================

export type DetectionVerdict =
  | "LOW_RISK"
  | "REVIEW"
  | "HIGH_RISK"
  | "UNKNOWN";

// ============================================
// Supported browser actions
// ============================================

export type BrowserAction =
  | "ALLOW"
  | "WARN"
  | "INTERRUPT"
  | "INFORM";

// ============================================
// Approved explanation codes
// ============================================

export type ReasonCode =
  | "CHECK_DESTINATION"
  | "DOMAIN_MISMATCH";

// ============================================
// Missing evidence codes
// ============================================

export type MissingEvidenceCode =
  | "HOST_CHECK"
  | "FORM_CHECK";

// ============================================
// Non-empty array helper
// ============================================

export type NonEmptyReadonlyArray<T> =
  readonly [T, ...T[]];

// ============================================
// Common response properties
// ============================================

interface BrowserResponseBase {
  readonly schema: BrowserSchema;
  readonly requestId: string;
}

// ============================================
// Low-risk response
// ============================================

export interface LowRiskResponse
  extends BrowserResponseBase {
  readonly verdict: "LOW_RISK";
  readonly action: "ALLOW";
  readonly reasons: readonly [];
  readonly missing: readonly [];
}

// ============================================
// Review response
// ============================================

export interface ReviewResponse
  extends BrowserResponseBase {
  readonly verdict: "REVIEW";
  readonly action: "WARN";
  readonly reasons: NonEmptyReadonlyArray<ReasonCode>;
  readonly missing: readonly [];
}

// ============================================
// High-risk response
// ============================================

export interface HighRiskResponse
  extends BrowserResponseBase {
  readonly verdict: "HIGH_RISK";
  readonly action: "INTERRUPT";
  readonly reasons: NonEmptyReadonlyArray<ReasonCode>;
  readonly missing: readonly [];
}

// ============================================
// Unknown response
// ============================================

export interface UnknownResponse
  extends BrowserResponseBase {
  readonly verdict: "UNKNOWN";
  readonly action: "INFORM";
  readonly reasons: readonly [];
  readonly missing:
    NonEmptyReadonlyArray<MissingEvidenceCode>;
}

// ============================================
// Final browser response
// ============================================

export type BrowserDecisionResponse =
  | LowRiskResponse
  | ReviewResponse
  | HighRiskResponse
  | UnknownResponse;