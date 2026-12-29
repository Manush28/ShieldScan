/**
 * ShieldScan 2.0
 * Detection adapter types
 *
 * Defines the internal communication boundary between
 * the browser integration and the detection engine.
 */

import type {
  BrowserDecisionResponse,
} from "./browser.types";

/**
 * Internal adapter failure categories.
 *
 * These codes must never contain sensitive browsing
 * information, raw exceptions or form contents.
 */
export type AdapterFailureCode =
  | "INVALID_REQUEST"
  | "INVALID_RESPONSE"
  | "TIMEOUT"
  | "ML_UNAVAILABLE_NO_FALLBACK"
  | "SCORING_FAILED"
  | "INTERNAL_ERROR";

/**
 * A successfully completed adapter operation.
 *
 * The response may contain an UNKNOWN verdict when
 * required evidence is genuinely unavailable.
 */
export interface AdapterSuccess {
  readonly status: "ok";
  readonly response: BrowserDecisionResponse;
  readonly failureCode?: never;
}

/**
 * An adapter operation that could not produce
 * a valid browser decision.
 */
export interface AdapterFailure {
  readonly status: "failed";
  readonly failureCode: AdapterFailureCode;
  readonly response?: never;
}

/**
 * A result must represent exactly one outcome.
 */
export type AdapterResult =
  | AdapterSuccess
  | AdapterFailure;

/**
 * Public interface of the local detection adapter.
 *
 * Incoming data remains unknown until runtime
 * validation has been completed.
 */
export interface DetectionAdapter {
  assess(
    input: unknown,
    signal?: AbortSignal,
  ): Promise<AdapterResult>;
}
