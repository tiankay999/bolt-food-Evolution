import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';

import multer from 'multer';

import { badRequest } from '../utils/httpError';

/**
 * Proof-of-delivery photos (FR-3.3). Stored on disk under UPLOAD_DIR (default ./uploads),
 * never served statically: GET /orders/:id/proof-photo checks who is asking.
 */
export const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'));
export const proofDir = path.join(uploadDir, 'proofs');

const TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
};

export const proofUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(proofDir, { recursive: true });
      cb(null, proofDir);
    },
    // Random names: nothing from the client ends up in the path.
    filename: (_req, file, cb) => cb(null, `${randomBytes(16).toString('hex')}${TYPES[file.mimetype]}`),
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (TYPES[file.mimetype]) cb(null, true);
    else cb(badRequest('The proof must be a JPEG, PNG, WebP or HEIC photo.'));
  },
});

export const proofPath = (file: string) => path.join(proofDir, path.basename(file));
