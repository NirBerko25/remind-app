const request = require('supertest');
const app = require('../../src/index');
const { getDb } = require('../../src/db/database');

const PATIENT_ID = 'demo-patient-1';

afterEach(() => {
  // Clean up photos created during tests
  const db = getDb();
  db.prepare("DELETE FROM photos WHERE patient_id = ? AND description LIKE '%[test]%'").run(PATIENT_ID);
});

describe('GET /api/photos/:patientId', () => {
  it('returns an array for a valid patient', async () => {
    const res = await request(app).get(`/api/photos/${PATIENT_ID}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('returns 404 for unknown patient', async () => {
    const res = await request(app).get('/api/photos/no-such-patient');
    expect(res.status).toBe(404);
  });
});

describe('POST /api/photos/:patientId', () => {
  it('creates a photo with imageUrl in body', async () => {
    const res = await request(app)
      .post(`/api/photos/${PATIENT_ID}`)
      .send({
        imageUrl: 'https://example.com/photo.jpg',
        description: 'Wedding day [test]',
        contextKeywords: JSON.stringify(['wedding', 'family']),
        isCrisisApproved: 'false',
      });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      imageUrl: 'https://example.com/photo.jpg',
      description: 'Wedding day [test]',
      contextKeywords: ['wedding', 'family'],
      isCrisisApproved: false,
    });
    expect(res.body.id).toBeDefined();
  });

  it('creates a crisis-approved photo', async () => {
    const res = await request(app)
      .post(`/api/photos/${PATIENT_ID}`)
      .send({
        imageUrl: 'https://example.com/crisis.jpg',
        description: 'Childhood home [test]',
        contextKeywords: JSON.stringify(['home', 'childhood']),
        isCrisisApproved: 'true',
      });
    expect(res.status).toBe(201);
    expect(res.body.isCrisisApproved).toBe(true);
  });

  it('returns 400 when neither file nor imageUrl provided', async () => {
    const res = await request(app)
      .post(`/api/photos/${PATIENT_ID}`)
      .send({ description: 'No image [test]' });
    expect(res.status).toBe(400);
  });

  it('returns 404 for unknown patient', async () => {
    const res = await request(app)
      .post('/api/photos/no-such-patient')
      .send({ imageUrl: 'https://example.com/x.jpg', description: '[test]' });
    expect(res.status).toBe(404);
  });
});

describe('GET /api/photos/:patientId/crisis', () => {
  it('returns only crisis-approved photos', async () => {
    // Seed one crisis and one non-crisis photo
    const db = getDb();
    const { v4: uuidv4 } = require('uuid');
    db.prepare(`INSERT INTO photos (id, patient_id, image_url, description, context_keywords, is_crisis_approved)
      VALUES (?, ?, ?, ?, ?, ?)`).run(uuidv4(), PATIENT_ID, '/img/a.jpg', 'Crisis photo [test]', '[]', 1);
    db.prepare(`INSERT INTO photos (id, patient_id, image_url, description, context_keywords, is_crisis_approved)
      VALUES (?, ?, ?, ?, ?, ?)`).run(uuidv4(), PATIENT_ID, '/img/b.jpg', 'Normal photo [test]', '[]', 0);

    const res = await request(app).get(`/api/photos/${PATIENT_ID}/crisis`);
    expect(res.status).toBe(200);
    expect(res.body.every(p => p.isCrisisApproved === true)).toBe(true);
  });
});

describe('PATCH /api/photos/:patientId/:photoId', () => {
  it('updates description and isCrisisApproved', async () => {
    const db = getDb();
    const { v4: uuidv4 } = require('uuid');
    const id = uuidv4();
    db.prepare(`INSERT INTO photos (id, patient_id, image_url, description, context_keywords, is_crisis_approved)
      VALUES (?, ?, ?, ?, ?, ?)`).run(id, PATIENT_ID, '/img/c.jpg', 'Old desc [test]', '[]', 0);

    const res = await request(app)
      .patch(`/api/photos/${PATIENT_ID}/${id}`)
      .send({ description: 'New desc [test]', isCrisisApproved: true });

    expect(res.status).toBe(200);
    expect(res.body.description).toBe('New desc [test]');
    expect(res.body.isCrisisApproved).toBe(true);
  });

  it('returns 404 for unknown photo', async () => {
    const res = await request(app)
      .patch(`/api/photos/${PATIENT_ID}/nonexistent-id`)
      .send({ description: 'X [test]' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/photos/:patientId/:photoId', () => {
  it('deletes a photo', async () => {
    const db = getDb();
    const { v4: uuidv4 } = require('uuid');
    const id = uuidv4();
    db.prepare(`INSERT INTO photos (id, patient_id, image_url, description, context_keywords, is_crisis_approved)
      VALUES (?, ?, ?, ?, ?, ?)`).run(id, PATIENT_ID, '/img/del.jpg', 'To delete [test]', '[]', 0);

    const res = await request(app).delete(`/api/photos/${PATIENT_ID}/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const check = db.prepare('SELECT id FROM photos WHERE id = ?').get(id);
    expect(check).toBeUndefined();
  });

  it('returns 404 for unknown photo', async () => {
    const res = await request(app).delete(`/api/photos/${PATIENT_ID}/nonexistent-id`);
    expect(res.status).toBe(404);
  });
});

describe('GET /api/photos/:patientId/random', () => {
  it('returns 404 when no photos exist for patient', async () => {
    // Use a fresh patient with no photos
    const db = getDb();
    const { v4: uuidv4 } = require('uuid');
    const pid = `test-patient-${uuidv4()}`;
    db.prepare('INSERT INTO patients (id, name) VALUES (?, ?)').run(pid, 'Temp');

    const res = await request(app).get(`/api/photos/${pid}/random`);
    expect(res.status).toBe(404);

    db.prepare('DELETE FROM patients WHERE id = ?').run(pid);
  });
});
