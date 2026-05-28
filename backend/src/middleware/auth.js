const jwt = require('jsonwebtoken');
const { getDb } = require('../db/database');

const JWT_SECRET = process.env.JWT_SECRET || 'remind-dev-secret-change-in-production';

// Attach req.caregiver or req.patientDevice from Authorization header.
// Does NOT reject — call requireCaregiver or requireDevice after this.
function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return next();

  const token = header.slice(7);

  // Try JWT first (caregiver)
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.type === 'access') {
      req.caregiver = { id: payload.sub, email: payload.email };
      return next();
    }
  } catch {}

  // Try device token (patient)
  try {
    const db = getDb();
    const device = db.prepare(
      'SELECT patient_id FROM device_tokens WHERE token = ?'
    ).get(token);
    if (device) {
      req.patientDevice = { patientId: device.patient_id };
      return next();
    }
  } catch {}

  next();
}

function requireCaregiver(req, res, next) {
  if (!req.caregiver) return res.status(401).json({ error: 'Authentication required' });
  next();
}

function requireDevice(req, res, next) {
  if (!req.patientDevice && !req.caregiver) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
}

// Verify caregiver owns the patient (via caregiver_patients table)
function requirePatientAccess(req, res, next) {
  const patientId = req.params.patientId || req.body.patientId || req.query.patientId;

  if (req.patientDevice) {
    // Patient device can only access its own data
    if (req.patientDevice.patientId !== patientId) {
      return res.status(403).json({ error: 'Access denied' });
    }
    return next();
  }

  if (req.caregiver) {
    const db = getDb();
    const link = db.prepare(
      'SELECT 1 FROM caregiver_patients WHERE caregiver_id = ? AND patient_id = ?'
    ).get(req.caregiver.id, patientId);
    if (!link) return res.status(403).json({ error: 'Access denied' });
    return next();
  }

  return res.status(401).json({ error: 'Authentication required' });
}

module.exports = { authenticate, requireCaregiver, requireDevice, requirePatientAccess, JWT_SECRET };
