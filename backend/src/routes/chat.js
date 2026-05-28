const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { chat } = require('../services/claude');

const router = express.Router();

// POST /api/chat
router.post('/', async (req, res) => {
  try {
    const { patientId, message, conversationId, currentZoneName } = req.body;

    if (!patientId || !message) {
      return res.status(400).json({ error: 'patientId and message are required' });
    }

    if (message.length > 2000) {
      return res.status(400).json({ error: 'Message exceeds maximum length of 2000 characters' });
    }

    const db = getDb();

    // Verify patient exists
    const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(patientId);
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    // Get or create conversation
    let activeConversationId = conversationId;

    if (activeConversationId) {
      const existing = db.prepare(
        'SELECT id FROM conversations WHERE id = ? AND patient_id = ?'
      ).get(activeConversationId, patientId);

      if (!existing) {
        // Invalid conversation ID provided — create a new one
        activeConversationId = null;
      }
    }

    let photoContext = null;

    if (!activeConversationId) {
      activeConversationId = uuidv4();

      // Pick a random photo for daily memory stimulation on new conversations
      const stimPhoto = db.prepare(
        'SELECT * FROM photos WHERE patient_id = ? ORDER BY RANDOM() LIMIT 1'
      ).get(patientId);

      db.prepare(
        'INSERT INTO conversations (id, patient_id, stimulation_photo_id) VALUES (?, ?, ?)'
      ).run(activeConversationId, patientId, stimPhoto?.id || null);

      if (stimPhoto) {
        let keywords = [];
        try { keywords = JSON.parse(stimPhoto.context_keywords); } catch {}
        photoContext = { description: stimPhoto.description, contextKeywords: keywords };
      }
    } else {
      // Carry the photo context for the life of the conversation
      const conv = db.prepare(
        'SELECT stimulation_photo_id FROM conversations WHERE id = ?'
      ).get(activeConversationId);
      if (conv?.stimulation_photo_id) {
        const stimPhoto = db.prepare('SELECT * FROM photos WHERE id = ?').get(conv.stimulation_photo_id);
        if (stimPhoto) {
          let keywords = [];
          try { keywords = JSON.parse(stimPhoto.context_keywords); } catch {}
          photoContext = { description: stimPhoto.description, contextKeywords: keywords };
        }
      }
    }

    // Save user message
    const userMessageId = uuidv4();
    db.prepare(
      'INSERT INTO messages (id, conversation_id, role, content) VALUES (?, ?, ?, ?)'
    ).run(userMessageId, activeConversationId, 'user', message);

    // Get AI response
    const { assistantMessage, detectedState } = await chat({
      patientId,
      message,
      conversationId: activeConversationId,
      currentZoneName: currentZoneName || null,
      photoContext,
    });

    // Save assistant message
    const assistantMessageId = uuidv4();
    db.prepare(
      'INSERT INTO messages (id, conversation_id, role, content) VALUES (?, ?, ?, ?)'
    ).run(assistantMessageId, activeConversationId, 'assistant', assistantMessage);

    return res.json({
      response: assistantMessage,
      conversationId: activeConversationId,
      detectedState,
    });
  } catch (err) {
    console.error('[Chat] Error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
