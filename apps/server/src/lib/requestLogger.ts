import type { RequestHandler } from 'express';

import { logger } from './logger';

/** One line per request: method, path, status and time. Bodies and query strings are never logged. */
export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = performance.now();

  res.on('finish', () => {
    const milliseconds = Math.round(performance.now() - startedAt);

    logger.info(
      `${req.method} ${req.baseUrl}${req.path} ${res.statusCode} ${milliseconds}ms`,
    );
  });

  next();
};
