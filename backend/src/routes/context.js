const express = require('express');
const { getDb } = require('../db/database');
const { requireDevice, requireCaregiver, requirePatientAccess } = require('../middleware/auth');

const router = express.Router();

// GET /api/context/:patientId
router.get('/:patientId', requireDevice, requirePatientAccess, (req, res) => {
  try {
    const { patientId } = req.params;
    const db = getDb();

    // Verify patient exists
    const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(patientId);
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const context = db.prepare('SELECT * FROM patient_context WHERE patient_id = ?').get(patientId);

    if (!context) {
      // Return empty context structure if none exists yet
      return res.json({
        patientId,
        name: null,
        age: null,
        family: null,
        dailyRoutine: null,
        medications: null,
        address: null,
        emergencyContacts: null,
        baselineRules: null,
        notes: null,
      });
    }

    // Parse JSON fields
    const parseJ = (raw, fallback = null) => {
      if (!raw) return fallback;
      try { return JSON.parse(raw); } catch { return raw; }
    };

    return res.json({
      patientId: context.patient_id,
      name: context.name,
      age: context.age,
      gender: context.gender || null,
      family: parseJ(context.family),
      dailyRoutine: context.daily_routine,
      wakeSleepTimes: context.wake_sleep_times || null,
      dietaryNotes: context.dietary_notes || null,
      physicalLimitations: context.physical_limitations || null,
      medications: parseJ(context.medications),
      address: context.address,
      emergencyContacts: parseJ(context.emergency_contacts),
      personalityNotes: context.personality_notes || null,
      calmPhrases: context.calm_phrases || null,
      favoriteTopics: parseJ(context.favorite_topics, []),
      avoidTopics: parseJ(context.avoid_topics, []),
      baselineRules: context.baseline_rules,
      notes: context.notes,
      favoriteSong: context.favorite_song || null,
      language: context.language || 'he',
      homeCards: parseJ(context.home_cards),
    });
  } catch (err) {
    console.error('[Context] GET Error:', err.message);
    return res.status(500).json({ error: 'Internal server error', details: err.message });
  }
});

// PUT /api/context/:patientId
router.put('/:patientId', requireCaregiver, requirePatientAccess, (req, res) => {
  try {
    const { patientId } = req.params;
    const {
      name, age, gender,
      family, dailyRoutine, wakeSleepTimes, dietaryNotes, physicalLimitations,
      medications, address, emergencyContacts,
      personalityNotes, calmPhrases, favoriteTopics, avoidTopics,
      baselineRules, notes,
      favoriteSong, language, homeCards,
    } = req.body;

    const db = getDb();

    const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(patientId);
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const j = (v) => v !== undefined ? JSON.stringify(v) : null;

    const existing = db.prepare('SELECT patient_id FROM patient_context WHERE patient_id = ?').get(patientId);

    if (existing) {
      db.prepare(`
        UPDATE patient_context SET
          name = COALESCE(?, name),
          age = COALESCE(?, age),
          gender = COALESCE(?, gender),
          family = COALESCE(?, family),
          daily_routine = COALESCE(?, daily_routine),
          wake_sleep_times = COALESCE(?, wake_sleep_times),
          dietary_notes = COALESCE(?, dietary_notes),
          physical_limitations = COALESCE(?, physical_limitations),
          medications = COALESCE(?, medications),
          address = COALESCE(?, address),
          emergency_contacts = COALESCE(?, emergency_contacts),
          personality_notes = COALESCE(?, personality_notes),
          calm_phrases = COALESCE(?, calm_phrases),
          favorite_topics = COALESCE(?, favorite_topics),
          avoid_topics = COALESCE(?, avoid_topics),
          baseline_rules = COALESCE(?, baseline_rules),
          notes = COALESCE(?, notes),
          favorite_song = COALESCE(?, favorite_song),
          language = COALESCE(?, language),
          home_cards = COALESCE(?, home_cards)
        WHERE patient_id = ?
      `).run(
        name ?? null, age ?? null, gender ?? null,
        j(family), dailyRoutine ?? null,
        wakeSleepTimes ?? null, dietaryNotes ?? null, physicalLimitations ?? null,
        j(medications), address ?? null, j(emergencyContacts),
        personalityNotes ?? null, calmPhrases ?? null,
        j(favoriteTopics), j(avoidTopics),
        baselineRules ?? null, notes ?? null,
        favoriteSong ?? null, language ?? null, j(homeCards),
        patientId
      );
    } else {
      db.prepare(`
        INSERT INTO patient_context (
          patient_id, name, age, gender,
          family, daily_routine, wake_sleep_times, dietary_notes, physical_limitations,
          medications, address, emergency_contacts,
          personality_notes, calm_phrases, favorite_topics, avoid_topics,
          baseline_rules, notes, favorite_song, language, home_cards
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        patientId, name ?? null, age ?? null, gender ?? null,
        j(family), dailyRoutine ?? null,
        wakeSleepTimes ?? null, dietaryNotes ?? null, physicalLimitations ?? null,
        j(medications), address ?? null, j(emergencyContacts),
        personalityNotes ?? null, calmPhrases ?? null,
        j(favoriteTopics), j(avoidTopics),
        baselineRules ?? null, notes ?? null,
        favoriteSong ?? null, language ?? 'he', j(homeCards)
      );
    }

    return res.json({ success: true });
  } catch (err) {
    console.error('[Context] PUT Error:', err.message);
    return res.status(500).json({ error: 'Internal server error', details: err.message });
  }
});

module.exports = router;
