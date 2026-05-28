const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { requireCaregiver, requireDevice, requirePatientAccess } = require('../middleware/auth');

const router = express.Router();

// GET /api/patients — returns only patients belonging to the authenticated caregiver
router.get('/', requireCaregiver, (req, res) => {
  try {
    const db = getDb();
    const patients = db.prepare(`
      SELECT p.id, p.name, p.age, p.created_at, cp.role as caregiver_role
      FROM patients p
      JOIN caregiver_patients cp ON cp.patient_id = p.id
      WHERE cp.caregiver_id = ?
      ORDER BY p.created_at DESC
    `).all(req.caregiver.id);

    return res.json(patients.map(p => ({
      id: p.id,
      name: p.name,
      age: p.age,
      createdAt: p.created_at,
      caregiverRole: p.caregiver_role,
    })));
  } catch (err) {
    console.error('[Patients] GET Error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/patients
// NOTE: Patient creation is also available via POST /api/auth/patients (preferred — links to caregiver).
router.post('/', requireCaregiver, (req, res) => {
  try {
    const { name, age } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'name is required' });
    }

    if (name.length > 200) {
      return res.status(400).json({ error: 'name exceeds maximum length of 200 characters' });
    }

    const db = getDb();
    const patientId = uuidv4();

    // Create the patient
    db.prepare(
      'INSERT INTO patients (id, name, age) VALUES (?, ?, ?)'
    ).run(patientId, name, age ?? null);

    // Create empty context for the patient
    db.prepare(`
      INSERT INTO patient_context (patient_id, name, age)
      VALUES (?, ?, ?)
    `).run(patientId, name, age ?? null);

    console.log(`[Patients] Created patient: ${patientId} (${name})`);

    return res.status(201).json({
      patientId,
      name,
    });
  } catch (err) {
    console.error('[Patients] POST Error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/patients/:patientId/caregiver-contact — patient device fetches their caregiver's name+phone
router.get('/:patientId/caregiver-contact', requireDevice, requirePatientAccess, (req, res) => {
  try {
    const db = getDb();
    const caregiver = db.prepare(`
      SELECT u.name, u.phone
      FROM users u
      JOIN caregiver_patients cp ON cp.caregiver_id = u.id
      WHERE cp.patient_id = ? AND cp.role = 'owner'
      LIMIT 1
    `).get(req.params.patientId);
    if (!caregiver) return res.status(404).json({ error: 'No caregiver found' });
    return res.json({ name: caregiver.name, phone: caregiver.phone || null });
  } catch (err) {
    console.error('[Patients] Caregiver contact error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
