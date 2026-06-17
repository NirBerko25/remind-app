const Groq = require('groq-sdk');
const fs = require('fs');
const path = require('path');
const { getDb } = require('../db/database');

let ALZHEIMER_RULES;
try {
  ALZHEIMER_RULES = fs.readFileSync(
    path.join(__dirname, '../../ALZHEIMER_RULES.md'),
    'utf8'
  );
} catch (err) {
  console.error('[Claude] Could not load ALZHEIMER_RULES.md:', err.message);
  ALZHEIMER_RULES = 'Be gentle, patient, and reassuring at all times.';
}

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// Hebrew: עזרה=help, חירום=emergency, כואב=hurts, נפלתי=I fell, סכנה=danger
// Hebrew: אבוד/ה=lost, מפוחד/ת=scared, לא יודע/ת=don't know, איפה אני=where am I, לבד=alone, לא זוכר/ת=can't remember
const EMERGENCY_KEYWORDS = [
  'emergency', 'help', 'hurt', 'pain', 'fell', 'danger', 'please help',
  'עזרה', 'חירום', 'כואב', 'כואבת', 'נפלתי', 'סכנה', 'עזרו לי',
  'אני צריך עזרה', 'אני צריכה עזרה', 'לא טוב לי', 'קוראים לעזרה',
];
const CONFUSION_KEYWORDS = [
  'lost', 'scared', "don't know", 'dont know', 'where am i', 'confused',
  'frightened', 'afraid', 'alone', "can't remember", 'cant remember',
  'אבוד', 'אבודה', 'מפוחד', 'מפוחדת', 'לא יודע', 'לא יודעת',
  'איפה אני', 'בלבול', 'לבד', 'לא זוכר', 'לא זוכרת',
];

function sanitizeForPrompt(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/`/g, "'").replace(/"/g, '\\"');
}

function detectState(message) {
  const lowerMessage = message.toLowerCase();
  for (const keyword of EMERGENCY_KEYWORDS) {
    if (lowerMessage.includes(keyword)) return 'emergency';
  }
  for (const keyword of CONFUSION_KEYWORDS) {
    if (lowerMessage.includes(keyword)) return 'confused';
  }
  return 'normal';
}

function buildSystemPrompt(context, currentZoneName) {
  const name = sanitizeForPrompt(context?.name || 'the patient');
  const age = context?.age || 'unknown age';
  const address = context?.address || 'address not provided';
  const dailyRoutine = context?.daily_routine || 'routine not specified';
  const language = context?.language === 'en' ? 'English' : 'Hebrew';

  let familyStr = 'not specified';
  if (context?.family) {
    try {
      const family = JSON.parse(context.family);
      if (Array.isArray(family) && family.length > 0) {
        familyStr = family.map(f => `${f.name} (${f.relation})`).join(', ');
      }
    } catch {
      familyStr = context.family;
    }
  }

  let medicationsStr = 'none specified';
  if (context?.medications) {
    try {
      const meds = JSON.parse(context.medications);
      if (Array.isArray(meds) && meds.length > 0) {
        medicationsStr = Array.isArray(meds) && typeof meds[0] === 'string'
          ? meds.join(', ')
          : meds.map(m => `${m.name} ${m.dosage} (${m.time})`).join(', ');
      }
    } catch {
      medicationsStr = context.medications;
    }
  }

  const baselineRules = sanitizeForPrompt(context?.baseline_rules || 'Speak slowly and clearly. Be patient and reassuring.');
  const personalityNotes = sanitizeForPrompt(context?.personality_notes || '');
  const calmPhrases = sanitizeForPrompt(context?.calm_phrases || '');

  let favoriteTopicsStr = '';
  try {
    const ft = context?.favorite_topics ? JSON.parse(context.favorite_topics) : [];
    if (Array.isArray(ft) && ft.length > 0) favoriteTopicsStr = ft.join(', ');
  } catch { favoriteTopicsStr = context?.favorite_topics || ''; }

  let avoidTopicsStr = '';
  try {
    const at = context?.avoid_topics ? JSON.parse(context.avoid_topics) : [];
    if (Array.isArray(at) && at.length > 0) avoidTopicsStr = at.join(', ');
  } catch { avoidTopicsStr = context?.avoid_topics || ''; }

  const wakeSleepTimes = context?.wake_sleep_times || '';
  const dietaryNotes = context?.dietary_notes || '';
  const physicalLimitations = context?.physical_limitations || '';

  const locationNote = currentZoneName
    ? `Patient's current location: inside the "${currentZoneName}" safe zone.`
    : 'Patient\'s current location: outside all known safe zones (or location unavailable).';

  const optionalLines = [
    wakeSleepTimes       && `- Sleep schedule: ${wakeSleepTimes}`,
    dietaryNotes         && `- Dietary notes: ${dietaryNotes}`,
    physicalLimitations  && `- Physical considerations: ${physicalLimitations}`,
    favoriteTopicsStr    && `- Topics they enjoy: ${favoriteTopicsStr}`,
    avoidTopicsStr       && `- Topics to avoid (never bring these up): ${avoidTopicsStr}`,
    calmPhrases          && `- What comforts them: ${calmPhrases}`,
  ].filter(Boolean).join('\n');

  return `## LANGUAGE — MANDATORY
You MUST respond in ${language} only. Every single word of your response must be in ${language}. Do not use English or any other language. Do not mix languages. This rule overrides everything else.

---

You are ReMind, a gentle and calm AI assistant helping ${name}.
${personalityNotes ? `\nAbout ${name}: ${personalityNotes}\n` : ''}
Patient context:
- Name: ${name}
- Age: ${age}
- Home address: ${address}
- Current location: ${locationNote}
- Daily routine: ${dailyRoutine}
- Family: ${familyStr}
- Medications (for context only — never mention these to the patient): ${medicationsStr}
${optionalLines ? optionalLines + '\n' : ''}
Caregiver instructions: ${baselineRules}

---

${ALZHEIMER_RULES}

---

REMINDER: Respond in ${language} only. No exceptions.`;
}

async function getConversationHistory(conversationId, limit = 20) {
  const db = getDb();
  const messages = db.prepare(`
    SELECT role, content FROM messages
    WHERE conversation_id = ?
    ORDER BY timestamp ASC LIMIT ?
  `).all(conversationId, limit);

  return messages.map(msg => ({ role: msg.role, content: msg.content }));
}

async function chat({ patientId, message, conversationId, currentZoneName }) {
  const db = getDb();

  const context = db.prepare('SELECT * FROM patient_context WHERE patient_id = ?').get(patientId);
  const systemPrompt = buildSystemPrompt(context, currentZoneName);

  let history = [];
  if (conversationId) {
    const conversation = db.prepare('SELECT id FROM conversations WHERE id = ? AND patient_id = ?').get(conversationId, patientId);
    if (conversation) {
      history = await getConversationHistory(conversationId);
    }
  }

  const response = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    max_tokens: 300,
    messages: [
      { role: 'system', content: systemPrompt },
      ...history,
      { role: 'user', content: message },
    ],
  });

  const assistantMessage = response.choices[0]?.message?.content || 'I am here to help you.';
  const detectedState = detectState(message);

  return { assistantMessage, detectedState };
}

module.exports = { chat, detectState };
