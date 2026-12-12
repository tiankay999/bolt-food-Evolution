import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';

import { createApp } from '../src/app';
import { restaurants } from '../src/seed/data';
import { MENU_PHOTOS, RESTAURANT_PHOTOS } from '../src/seed/photos';

const publicDir = path.join(__dirname, '..', 'public');
const onDisk = (url: string) => fs.existsSync(path.join(publicDir, url.replace(/^\/static\//, '')));

describe('seeded food photos', () => {
  it('every menu item and restaurant has a photo file on disk', () => {
    for (const r of restaurants) {
      expect(onDisk(RESTAURANT_PHOTOS[r.key] ?? 'missing')).toBe(true);
      for (const item of r.menu) {
        expect({ item: item.name, ok: onDisk(MENU_PHOTOS[item.name] ?? 'missing') }).toEqual({ item: item.name, ok: true });
      }
    }
  });

  it('serves photos at /static without auth', async () => {
    const res = await request(createApp()).get(MENU_PHOTOS.Kelewele);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/image\/jpeg/);
  });

  it('does not expose uploads or other server files', async () => {
    const app = createApp();
    expect((await request(app).get('/static/../package.json')).status).toBe(404);
    expect((await request(app).get('/static/')).status).toBe(404);
  });
});
