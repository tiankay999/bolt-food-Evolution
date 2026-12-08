import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';

import multer from 'multer';

import { badRequest } from '../utils/httpError';

/**
 * Photos: proof of delivery (FR-3.3) and complaint evidence (FR-4.2). Stored on disk under
 * UPLOAD_DIR (default ./uploads) and never served statically: each GET route checks who is asking.
 */
export const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads'));
export const proofDir = path.join(uploadDir, 'proofs');
export const complaintDir = path.join(uploadDir, 'complaints');

const TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
};

function imageUpload(dir: string, maxFiles: number) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      // Random names: nothing from the client ends up in the path.
      filename: (_req, file, cb) => cb(null, `${randomBytes(16).toString('hex')}${TYPES[file.mimetype]}`),
    }),
    limits: { fileSize: 8 * 1024 * 1024, files: maxFiles },
    fileFilter: (_req, file, cb) => {
      if (TYPES[file.mimetype]) cb(null, true);
      else cb(badRequest('Photos must be JPEG, PNG, WebP or HEIC.'));
    },
  });
}

export const proofUpload = imageUpload(proofDir, 1);
export const complaintUpload = imageUpload(complaintDir, 3);

export const proofPath = (file: string) => path.join(proofDir, path.basename(file));
export const complaintPhotoPath = (file: string) => path.join(complaintDir, path.basename(file));

/** Deletes uploaded files after a request is refused, so we never keep orphan photos. */
export function discardFiles(files: { path: string }[] | undefined) {
  for (const f of files ?? []) fs.rm(f.path, { force: true }, () => undefined);
}
