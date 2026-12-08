import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { MulterError } from 'multer';

import { HttpError } from '../utils/httpError';

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ error: { code: 'not_found', message: `No route for ${req.method} ${req.path}` } });
}

/** Every error leaves the API as `{ error: { code, message, details? } }`. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: { code: err.code ?? 'error', message: err.message, details: err.details },
    });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
    return res.status(400).json({ error: { code: 'validation_failed', message: 'Invalid data', details } });
  }

  if (err instanceof MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'The photo is too large (max 8 MB).' : `Upload failed: ${err.message}`;
    return res.status(400).json({ error: { code: 'upload_failed', message } });
  }

  if (err instanceof mongoose.Error.VersionError) {
    return res.status(409).json({ error: { code: 'conflict', message: 'This order just changed. Please try again.' } });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: { code: 'bad_id', message: `Invalid ${err.path}` } });
  }

  // Malformed JSON body from express.json()
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: { code: 'bad_json', message: 'Request body is not valid JSON' } });
  }

  if (typeof err === 'object' && err && (err as { code?: number }).code === 11000) {
    return res.status(409).json({ error: { code: 'conflict', message: 'Already exists' } });
  }

  console.error(err);
  res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong' } });
}
