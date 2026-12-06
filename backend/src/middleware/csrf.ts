import { Request, Response, NextFunction } from 'express';

/**
 * CSRF Protection middleware verifying Origin/Referer headers on state-changing requests.
 */
export const csrfProtection = (req: Request, res: Response, next: NextFunction): void => {
  // Safe HTTP methods do not change state
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  // Determine allowed origin from environment (default to FRONTEND_URL or local Vite dev)
  const allowedOrigin = process.env.FRONTEND_URL || 'http://localhost:5173';
  const originHeader = req.headers.origin || req.headers.referer;

  // In non-browser API clients (curl, automated tests) without Origin/Referer headers, allow if in development
  if (!originHeader) {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({
        success: false,
        error: 'CSRF validation failed: Missing origin/referer header.',
      });
      return;
    }
    return next();
  }

  try {
    const originUrl = new URL(originHeader);
    const expectedUrl = new URL(allowedOrigin);
    const isProduction = process.env.NODE_ENV === 'production';
    const isLocalDevHost =
      !isProduction && (originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1');
    const matchesAllowed =
      originUrl.protocol === expectedUrl.protocol && originUrl.host === expectedUrl.host;
    if (!matchesAllowed && !isLocalDevHost) {
      res.status(403).json({
        success: false,
        error: 'CSRF validation failed: Request origin not allowed.',
      });
      return;
    }
  } catch {
    res.status(403).json({
      success: false,
      error: 'CSRF validation failed: Invalid origin format.',
    });
    return;
  }

  next();
};
