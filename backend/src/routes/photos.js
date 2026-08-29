const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { requireDevice, requirePatientAccess } = require('../middleware/auth');

const router = express.Router();

const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic'];
    const rawExt = path.extname(file.originalname).toLowerCase();
    const ext = ALLOWED_EXTS.includes(rawExt) ? rawExt : '.jpg';
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'), false);
  },
});

// GET /api/photos/:patientId
router.get('/:patientId', requireDevice, requirePatientAccess, (req, res) => {
  const db = getDb();
  const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(req.params.patientId);
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  const photos = db.prepare(
    'SELECT * FROM photos WHERE patient_id = ? ORDER BY created_at DESC'
  ).all(req.params.patientId);

  return res.json(photos.map(parsePhoto));
});

// GET /api/photos/:patientId/crisis
router.get('/:patientId/crisis', requireDevice, requirePatientAccess, (req, res) => {
  const db = getDb();
  const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(req.params.patientId);
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  const photos = db.prepare(
    'SELECT * FROM photos WHERE patient_id = ? AND is_crisis_approved = 1 ORDER BY created_at DESC'
  ).all(req.params.patientId);

  return res.json(photos.map(parsePhoto));
});

// GET /api/photos/:patientId/random
router.get('/:patientId/random', requireDevice, requirePatientAccess, (req, res) => {
  const db = getDb();
  const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(req.params.patientId);
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  const photo = db.prepare(
    'SELECT * FROM photos WHERE patient_id = ? ORDER BY RANDOM() LIMIT 1'
  ).get(req.params.patientId);

  if (!photo) return res.status(404).json({ error: 'No photos found' });
  return res.json(parsePhoto(photo));
});

// POST /api/photos/:patientId
router.post('/:patientId', requireDevice, requirePatientAccess, upload.single('image'), (req, res) => {
  const db = getDb();
  const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(req.params.patientId);
  if (!patient) return res.status(404).json({ error: 'Patient not found' });

  const { description = '', contextKeywords, isCrisisApproved } = req.body;

  let keywords = [];
  if (contextKeywords) {
    try {
      keywords = typeof contextKeywords === 'string' ? JSON.parse(contextKeywords) : contextKeywords;
    } catch {
      keywords = String(contextKeywords).split(',').map(k => k.trim()).filter(Boolean);
    }
  }

  let imageUrl;
  if (req.file) {
    imageUrl = `/uploads/${req.file.filename}`;
  } else if (req.body.imageUrl) {
    const rawUrl = req.body.imageUrl;
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      return res.status(400).json({ error: 'imageUrl must start with http:// or https://' });
    }
    imageUrl = rawUrl;
  } else {
    return res.status(400).json({ error: 'Image file or imageUrl is required' });
  }

  const id = uuidv4();
  db.prepare(`
    INSERT INTO photos (id, patient_id, image_url, description, context_keywords, is_crisis_approved)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.params.patientId,
    imageUrl,
    description,
    JSON.stringify(keywords),
    isCrisisApproved === 'true' || isCrisisApproved === true ? 1 : 0
  );

  const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(id);
  return res.status(201).json(parsePhoto(photo));
});

// PATCH /api/photos/:patientId/:photoId
router.patch('/:patientId/:photoId', requireDevice, requirePatientAccess, (req, res) => {
  const db = getDb();
  const photo = db.prepare(
    'SELECT * FROM photos WHERE id = ? AND patient_id = ?'
  ).get(req.params.photoId, req.params.patientId);

  if (!photo) return res.status(404).json({ error: 'Photo not found' });

  const allowed = { description: null, context_keywords: null, is_crisis_approved: null };
  const updates = {};

  if (req.body.description !== undefined) {
    updates.description = String(req.body.description);
  }
  if (req.body.contextKeywords !== undefined) {
    const kw = req.body.contextKeywords;
    updates.context_keywords = JSON.stringify(Array.isArray(kw) ? kw : String(kw).split(',').map(k => k.trim()).filter(Boolean));
  }
  if (req.body.isCrisisApproved !== undefined) {
    updates.is_crisis_approved = req.body.isCrisisApproved ? 1 : 0;
  }

  if (Object.keys(updates).length === 0) return res.json(parsePhoto(photo));

  // Whitelist-only fields — safe against injection
  const setClauses = Object.keys(updates)
    .filter(k => k in allowed || k === 'description' || k === 'context_keywords' || k === 'is_crisis_approved')
    .map(k => `${k} = ?`)
    .join(', ');

  db.prepare(`UPDATE photos SET ${setClauses} WHERE id = ?`)
    .run(...Object.values(updates), req.params.photoId);

  const updated = db.prepare('SELECT * FROM photos WHERE id = ?').get(req.params.photoId);
  return res.json(parsePhoto(updated));
});

// DELETE /api/photos/:patientId/:photoId
router.delete('/:patientId/:photoId', requireDevice, requirePatientAccess, (req, res) => {
  const db = getDb();
  const photo = db.prepare(
    'SELECT * FROM photos WHERE id = ? AND patient_id = ?'
  ).get(req.params.photoId, req.params.patientId);

  if (!photo) return res.status(404).json({ error: 'Photo not found' });

  if (photo.image_url.startsWith('/uploads/')) {
    const filePath = path.join(__dirname, '../../', photo.image_url);
    try { fs.unlinkSync(filePath); } catch {}
  }

  db.prepare('DELETE FROM photos WHERE id = ?').run(req.params.photoId);
  return res.json({ success: true });
});

function parsePhoto(photo) {
  let keywords = [];
  try { keywords = JSON.parse(photo.context_keywords); } catch {}
  return {
    id: photo.id,
    patientId: photo.patient_id,
    imageUrl: photo.image_url,
    description: photo.description,
    contextKeywords: keywords,
    isCrisisApproved: photo.is_crisis_approved === 1,
    createdAt: photo.created_at,
  };
}

module.exports = router;
module.exports.parsePhoto = parsePhoto;
