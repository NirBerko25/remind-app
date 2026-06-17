const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { requireCaregiver, authenticate, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL_S = 30 * 24 * 60 * 60; // 30 days in seconds
const PAIRING_CODE_TTL_S = 10 * 60; // 10 minutes

function generateTokens(user) {
  const accessToken = jwt.sign(
    { sub: user.id, email: user.email, type: 'access' },
    JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_TTL }
  );
  const refreshToken = uuidv4();
  const expiresAt = Math.floor(Date.now() / 1000) + REFRESH_TOKEN_TTL_S;

  const db = getDb();
  db.prepare(
    'INSERT INTO refresh_tokens (token, user_id, expires_at) VALUES (?, ?, ?)'
  ).run(refreshToken, user.id, expiresAt);

  return { accessToken, refreshToken };
}

// POST /auth/register
router.post('/register', async (req, res) => {
  try {
    const { email, password, name, phone } = req.body;
    if (!email || !password || !name) {
      return res.status(400).json({ error: 'email, password, and name are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase().trim());
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = uuidv4();
    db.prepare(
      'INSERT INTO users (id, email, password_hash, name, phone) VALUES (?, ?, ?, ?, ?)'
    ).run(userId, email.toLowerCase().trim(), passwordHash, name.trim(), phone?.trim() || null);

    const user = { id: userId, email: email.toLowerCase().trim() };
    const { accessToken, refreshToken } = generateTokens(user);

    return res.status(201).json({ accessToken, refreshToken, userId, name: name.trim() });
  } catch (err) {
    console.error('[Auth] Register error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim());
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid email or password' });

    const { accessToken, refreshToken } = generateTokens(user);
    return res.json({ accessToken, refreshToken, userId: user.id, name: user.name });
  } catch (err) {
    console.error('[Auth] Login error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /auth/refresh
router.post('/refresh', (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ error: 'refreshToken is required' });

    const db = getDb();
    const now = Math.floor(Date.now() / 1000);

    // Atomically consume the token — prevents two concurrent requests from both
    // passing the validity check and each issuing a separate new refresh token.
    const consume = db.transaction(() => {
      const row = db.prepare(
        'SELECT * FROM refresh_tokens WHERE token = ? AND expires_at > ?'
      ).get(refreshToken, now);
      if (!row) return null;
      db.prepare('DELETE FROM refresh_tokens WHERE token = ?').run(refreshToken);
      return row;
    });
    const stored = consume();
    if (!stored) return res.status(401).json({ error: 'Invalid or expired refresh token' });

    const user = db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(stored.user_id);
    if (!user) return res.status(401).json({ error: 'User not found' });

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user);

    return res.json({ accessToken, refreshToken: newRefreshToken });
  } catch (err) {
    console.error('[Auth] Refresh error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /auth/logout
router.post('/logout', (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) {
      const db = getDb();
      db.prepare('DELETE FROM refresh_tokens WHERE token = ?').run(refreshToken);
    }
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /auth/me — get current caregiver info + their patients
router.get('/me', authenticate, requireCaregiver, (req, res) => {
  try {
    const db = getDb();
    const user = db.prepare('SELECT id, email, name, phone, created_at FROM users WHERE id = ?').get(req.caregiver.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const patients = db.prepare(`
      SELECT p.id, p.name, p.age, p.created_at, cp.role as caregiver_role
      FROM patients p
      JOIN caregiver_patients cp ON cp.patient_id = p.id
      WHERE cp.caregiver_id = ?
      ORDER BY p.created_at DESC
    `).all(req.caregiver.id);

    return res.json({ ...user, patients });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /auth/me — update caregiver profile (name, phone)
router.put('/me', authenticate, requireCaregiver, (req, res) => {
  try {
    const { name, phone } = req.body;
    const db = getDb();
    db.prepare(`
      UPDATE users SET
        name  = COALESCE(?, name),
        phone = COALESCE(?, phone)
      WHERE id = ?
    `).run(name ?? null, phone ?? null, req.caregiver.id);
    const updated = db.prepare('SELECT id, email, name, phone, created_at FROM users WHERE id = ?').get(req.caregiver.id);
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /auth/patients — create a new patient (caregiver only)
router.post('/patients', authenticate, requireCaregiver, (req, res) => {
  try {
    const { name, age } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });
    if (name.length > 200) return res.status(400).json({ error: 'Name too long' });

    const db = getDb();
    const patientId = uuidv4();

    const createPatient = db.transaction(() => {
      db.prepare('INSERT INTO patients (id, name, age) VALUES (?, ?, ?)').run(patientId, name.trim(), age ?? null);
      db.prepare('INSERT INTO patient_context (patient_id, name, age) VALUES (?, ?, ?)').run(patientId, name.trim(), age ?? null);
      db.prepare('INSERT INTO caregiver_patients (caregiver_id, patient_id, role) VALUES (?, ?, ?)').run(req.caregiver.id, patientId, 'owner');
    });
    createPatient();

    return res.status(201).json({ patientId, name: name.trim() });
  } catch (err) {
    console.error('[Auth] Create patient error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /auth/pair/generate — caregiver generates a 6-digit pairing code for a patient
router.post('/pair/generate', authenticate, requireCaregiver, (req, res) => {
  try {
    const { patientId } = req.body;
    if (!patientId) return res.status(400).json({ error: 'patientId is required' });

    const db = getDb();
    const link = db.prepare(
      'SELECT 1 FROM caregiver_patients WHERE caregiver_id = ? AND patient_id = ?'
    ).get(req.caregiver.id, patientId);
    if (!link) return res.status(403).json({ error: 'Access denied' });

    // Generate a unique 6-digit code — retry on collision, give up after 10 attempts
    let code = null;
    const now = Math.floor(Date.now() / 1000);
    for (let i = 0; i < 10; i++) {
      const candidate = String(Math.floor(100000 + Math.random() * 900000));
      const collision = db.prepare(
        'SELECT 1 FROM pairing_codes WHERE code = ? AND expires_at > ? AND used_at IS NULL'
      ).get(candidate, now);
      if (!collision) { code = candidate; break; }
    }
    if (!code) return res.status(503).json({ error: 'Could not generate a unique code, please try again' });

    const expiresAt = now + PAIRING_CODE_TTL_S;
    db.prepare(
      'INSERT OR REPLACE INTO pairing_codes (code, patient_id, expires_at) VALUES (?, ?, ?)'
    ).run(code, patientId, expiresAt);

    return res.json({ code, expiresAt, expiresInSeconds: PAIRING_CODE_TTL_S });
  } catch (err) {
    console.error('[Auth] Pair generate error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /auth/pair/redeem — patient device submits code, gets back device token
router.post('/pair/redeem', (req, res) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ error: 'code is required' });

    const db = getDb();
    const pairing = db.prepare(
      'SELECT * FROM pairing_codes WHERE code = ? AND expires_at > ? AND used_at IS NULL'
    ).get(String(code).trim(), Math.floor(Date.now() / 1000));

    if (!pairing) return res.status(400).json({ error: 'Invalid or expired code' });

    const patient = db.prepare('SELECT id, name FROM patients WHERE id = ?').get(pairing.patient_id);
    if (!patient) return res.status(404).json({ error: 'Patient not found' });

    const canonicalCode = String(code).trim();
    const deviceToken = uuidv4();
    const redeemPairing = db.transaction(() => {
      db.prepare('INSERT INTO device_tokens (token, patient_id) VALUES (?, ?)').run(deviceToken, patient.id);
      db.prepare('UPDATE pairing_codes SET used_at = ? WHERE code = ?').run(Math.floor(Date.now() / 1000), canonicalCode);
    });
    redeemPairing();

    return res.json({ deviceToken, patientId: patient.id, patientName: patient.name });
  } catch (err) {
    console.error('[Auth] Pair redeem error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /auth/invite — invite another caregiver to a patient by email
router.post('/invite', authenticate, requireCaregiver, (req, res) => {
  try {
    const { patientId, email } = req.body;
    if (!patientId || !email) return res.status(400).json({ error: 'patientId and email are required' });

    const db = getDb();
    const ownerLink = db.prepare(
      'SELECT 1 FROM caregiver_patients WHERE caregiver_id = ? AND patient_id = ? AND role = ?'
    ).get(req.caregiver.id, patientId, 'owner');
    if (!ownerLink) return res.status(403).json({ error: 'Only the owner can invite caregivers' });

    const invitee = db.prepare('SELECT id, name FROM users WHERE email = ?').get(email.toLowerCase().trim());
    if (!invitee) return res.status(404).json({ error: 'No account found with that email' });

    const existing = db.prepare(
      'SELECT 1 FROM caregiver_patients WHERE caregiver_id = ? AND patient_id = ?'
    ).get(invitee.id, patientId);
    if (existing) return res.status(409).json({ error: 'Caregiver already has access to this patient' });

    db.prepare(
      'INSERT INTO caregiver_patients (caregiver_id, patient_id, role) VALUES (?, ?, ?)'
    ).run(invitee.id, patientId, 'collaborator');

    return res.json({ success: true, inviteeName: invitee.name });
  } catch (err) {
    console.error('[Auth] Invite error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
