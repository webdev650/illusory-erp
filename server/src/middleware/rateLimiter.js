import rateLimit from 'express-rate-limit';

/**
 * General API rate limiter for standard authenticated or browsing endpoints.
 * 300 requests per 15 minutes window.
 */
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again after 15 minutes.',
  },
});

/**
 * Strict rate limiter for authentication routes to prevent brute-force attacks.
 * 15 attempts per 15 minutes window.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 100 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts from this IP. Please try again after 15 minutes.',
  },
});

/**
 * Public endpoint rate limiter for public forms (leads, careers).
 * 30 submissions per 15 minutes window.
 */
export const publicFormLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Submission limit reached. Please try again later.',
  },
});

/**
 * Limiter for sensitive-data reveal, document downloads, exports, ticket creation, and file uploads.
 * 40 requests per 15 minutes window.
 */
export const sensitiveActionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 200 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Rate limit exceeded for sensitive/export/upload actions. Please try again later.',
  },
});
