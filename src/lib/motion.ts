/**
 * CRaTe Motion Language Tokens
 * Grounded in Apple Fluid Interface principles:
 * - Critically damped springs (bounce: 0) by default for calm, precise settle.
 * - Slight bounce reserved strictly for momentum-driven/drawer interactions.
 * - Compositor-only properties (transform, opacity).
 */

export const MOTION_EASE = [0.22, 1, 0.36, 1] as const;

export const MOTION_DURATION = {
  fast: 0.16,
  standard: 0.28,
  slow: 0.5,
  page: 0.34,
} as const;

export const SPRING_SETTLE = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.38,
};

export const SPRING_SNAPPY = {
  type: "spring" as const,
  bounce: 0,
  duration: 0.26,
};

export const SPRING_SHEET = {
  type: "spring" as const,
  bounce: 0.08,
  duration: 0.36,
};

export const VIEWPORT_ONCE = {
  once: true,
  amount: "some" as const,
};
