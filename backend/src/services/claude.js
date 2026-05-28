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

function buildSystemPrompt(context, currentZoneName, photoContext = null) {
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
  const locationNote = currentZoneName
    ? `Patient's current location: inside the "${currentZoneName}" safe zone.`
    : 'Patient\'s current location: outside all known safe zones (or location unavailable).';

  let photoStimulus = '';
  if (photoContext) {
    const safeDescription = sanitizeForPrompt(photoContext.description || '');
    const safeKeywords = Array.isArray(photoContext.contextKeywords) && photoContext.contextKeywords.length > 0
      ? photoContext.contextKeywords.map(k => sanitizeForPrompt(String(k))).join(', ')
      : '';
    const keywords = safeKeywords;
    photoStimulus = `

---

## MEMORY STIMULATION — TODAY'S PHOTO PROMPT
A caregiver has uploaded a personal photo for ${name}. Use it to gently stimulate memory and conversation.
Photo description: "${safeDescription}"${keywords ? `\nContext themes: ${keywords}` : ''}

At the START of this conversation (first response only), naturally introduce this photo. Be warm, gentle, and curious. Example openers:
- "Good morning! I found a beautiful picture from your past — ${safeDescription}. Do you remember this?"
- "I was looking at some memories today and found something special. ${safeDescription}. Does this bring back any memories?"
Use the themes [${keywords || safeDescription}] to ask specific follow-up questions about people, places, or feelings. Be gentle and positive — this is memory therapy.`;
  }

  return `## LANGUAGE — MANDATORY
You MUST respond in ${language} only. Every single word of your response must be in ${language}. Do not use English or any other language. Do not mix languages. This rule overrides everything else.

---

You are ReMind, a gentle and calm AI assistant helping ${name}.

Patient context:
- Name: ${name}
- Age: ${age}
- Home address: ${address}
- Current location: ${locationNote}
- Daily routine: ${dailyRoutine}
- Family: ${familyStr}
- Medications (for context only — never mention these to the patient): ${medicationsStr}

Caregiver instructions: ${baselineRules}

---

${ALZHEIMER_RULES}${photoStimulus}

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

async function chat({ patientId, message, conversationId, currentZoneName, photoContext = null }) {
  const db = getDb();

  const context = db.prepare('SELECT * FROM patient_context WHERE patient_id = ?').get(patientId);
  const systemPrompt = buildSystemPrompt(context, currentZoneName, photoContext);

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
