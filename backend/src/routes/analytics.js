const express = require('express');
const { getDb } = require('../db/database');
const { requireDevice, requirePatientAccess } = require('../middleware/auth');

const router = express.Router();

const EMERGENCY_WORDS = ['help', 'hurt', 'pain', 'fell', 'danger', 'emergency', 'call', 'עזרה', 'חירום', 'כואב', 'נפלתי', 'סכנה'];
const CONFUSED_WORDS = ['lost', 'scared', "don't know", 'where am i', 'confused', 'forget', 'remember', 'who are you', 'אבוד', 'פחד', 'לא יודע', 'איפה אני', 'מי אתה'];

function detectState(content) {
  const lower = (content || '').toLowerCase();
  if (EMERGENCY_WORDS.some(w => lower.includes(w))) return 'emergency';
  if (CONFUSED_WORDS.some(w => lower.includes(w))) return 'confused';
  return 'normal';
}

// GET /api/analytics/:patientId
router.get('/:patientId', requireDevice, requirePatientAccess, (req, res) => {
  try {
    const { patientId } = req.params;
    const db = getDb();

    const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(patientId);
    if (!patient) return res.status(404).json({ error: 'Patient not found' });

    // Pull all conversations with their messages in one pass
    const rows = db.prepare(`
      SELECT c.id AS conv_id, c.started_at,
             m.role, m.content, m.timestamp
      FROM conversations c
      LEFT JOIN messages m ON m.conversation_id = c.id
      WHERE c.patient_id = ?
      ORDER BY c.started_at ASC, m.timestamp ASC
    `).all(patientId);

    // Group into conversations
    const convMap = new Map();
    for (const row of rows) {
      if (!convMap.has(row.conv_id)) {
        convMap.set(row.conv_id, { startedAt: row.started_at, messages: [] });
      }
      if (row.content) {
        convMap.get(row.conv_id).messages.push({
          role: row.role,
          content: row.content,
          timestamp: row.timestamp,
        });
      }
    }
    const convs = [...convMap.values()];

    const usageByHour = new Array(24).fill(0);
    const usageByDay = new Array(7).fill(0);
    const stateDistribution = { normal: 0, confused: 0, emergency: 0 };
    const dailyMap = {};

    let totalPatientMessages = 0;
    let totalDurationMs = 0;
    let validDurationCount = 0;

    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

    for (const conv of convs) {
      const patientMsgs = conv.messages.filter(m => m.role === 'user');
      totalPatientMessages += patientMsgs.length;

      if (conv.startedAt) {
        const d = new Date(conv.startedAt);
        if (!isNaN(d)) {
          usageByHour[d.getHours()]++;
          usageByDay[d.getDay()]++;

          const dateStr = d.toISOString().split('T')[0];
          if (!dailyMap[dateStr]) dailyMap[dateStr] = { sessions: 0, messages: 0, confused: 0, emergency: 0 };
          dailyMap[dateStr].sessions++;
          dailyMap[dateStr].messages += patientMsgs.length;
        }
      }

      // Session duration
      if (conv.messages.length >= 2) {
        const ts = conv.messages.map(m => new Date(m.timestamp).getTime()).filter(t => !isNaN(t));
        if (ts.length >= 2) {
          totalDurationMs += Math.max(...ts) - Math.min(...ts);
          validDurationCount++;
        }
      }

      // Per-message state
      for (const msg of patientMsgs) {
        const state = detectState(msg.content);
        stateDistribution[state]++;

        if (msg.timestamp) {
          const dateStr = new Date(msg.timestamp).toISOString().split('T')[0];
          if (dailyMap[dateStr]) {
            if (state === 'confused') dailyMap[dateStr].confused++;
            if (state === 'emergency') dailyMap[dateStr].emergency++;
          }
        }
      }
    }

    const avgSessionDurationMinutes = validDurationCount > 0
      ? Math.round(totalDurationMs / validDurationCount / 60000)
      : 0;

    const activeDaysLast30 = Object.keys(dailyMap)
      .filter(d => new Date(d).getTime() >= thirtyDaysAgo).length;

    // Last 14 days trend
    const stateOverTime = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now - i * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      stateOverTime.push({ date: d, ...(dailyMap[d] || { sessions: 0, messages: 0, confused: 0, emergency: 0 }) });
    }

    // Safety
    const sosEvents = db.prepare('SELECT triggered_at, resolved_at FROM sos_events WHERE patient_id = ?').all(patientId);
    const breaches = db.prepare('SELECT triggered_at, resolved_at FROM location_breaches WHERE patient_id = ?').all(patientId);

    const allAlertDates = [...sosEvents, ...breaches]
      .map(e => e.triggered_at)
      .filter(Boolean)
      .sort();
    const lastAlertDate = allAlertDates.length > 0 ? allAlertDates[allAlertDates.length - 1] : null;

    return res.json({
      summary: {
        totalConversations: convs.length,
        totalMessages: totalPatientMessages,
        avgSessionDurationMinutes,
        activeDaysLast30,
      },
      usageByHour: usageByHour.map((count, hour) => ({ hour, count })),
      usageByDayOfWeek: usageByDay.map((count, day) => ({ day, count })),
      stateDistribution,
      stateOverTime,
      safety: {
        totalSosEvents: sosEvents.length,
        unresolvedSos: sosEvents.filter(e => !e.resolved_at).length,
        totalBreaches: breaches.length,
        lastAlertDate,
      },
    });
  } catch (err) {
    console.error('[Analytics] Error:', err.message);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
