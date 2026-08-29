const Database = require('better-sqlite3');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../remind.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function setupDatabase() {
  const database = getDb();

  database.exec(`
    CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      age INTEGER,
      created_at INTEGER DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      started_at INTEGER DEFAULT (unixepoch()),
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      timestamp INTEGER DEFAULT (unixepoch()),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    );

    CREATE TABLE IF NOT EXISTS patient_context (
      patient_id TEXT PRIMARY KEY,
      name TEXT,
      age INTEGER,
      family TEXT,
      daily_routine TEXT,
      medications TEXT,
      address TEXT,
      emergency_contacts TEXT,
      baseline_rules TEXT,
      notes TEXT,
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      expo_push_token TEXT NOT NULL,
      role TEXT NOT NULL,
      created_at INTEGER DEFAULT (unixepoch()),
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS sos_events (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      triggered_at INTEGER DEFAULT (unixepoch()),
      notifications_sent INTEGER DEFAULT 0,
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS safe_zones (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'circle',
      latitude REAL,
      longitude REAL,
      radius REAL DEFAULT 500,
      coordinates TEXT,
      created_at INTEGER DEFAULT (unixepoch()),
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS location_breaches (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      triggered_at INTEGER DEFAULT (unixepoch()),
      notifications_sent INTEGER DEFAULT 0,
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS photos (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      image_url TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      context_keywords TEXT NOT NULL DEFAULT '[]',
      is_crisis_approved INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER DEFAULT (unixepoch()),
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS caregiver_patients (
      caregiver_id TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      created_at INTEGER DEFAULT (unixepoch()),
      PRIMARY KEY (caregiver_id, patient_id),
      FOREIGN KEY (caregiver_id) REFERENCES users(id),
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS pairing_codes (
      code TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used_at INTEGER,
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS device_tokens (
      token TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL,
      created_at INTEGER DEFAULT (unixepoch()),
      FOREIGN KEY (patient_id) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER DEFAULT (unixepoch()),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);

  // Migrations — add columns that may not exist in older DBs
  function migrate(sql) {
    try {
      database.exec(sql);
    } catch (err) {
      if (/duplicate column/i.test(err.message)) return;
      console.warn('[DB] Migration warning:', err.message);
    }
  }

  migrate(`ALTER TABLE patient_context ADD COLUMN favorite_song TEXT`);
  migrate(`ALTER TABLE patient_context ADD COLUMN language TEXT DEFAULT 'he'`);
  migrate(`ALTER TABLE conversations ADD COLUMN tldr TEXT`);
  migrate(`ALTER TABLE conversations ADD COLUMN summary TEXT`);
  migrate(`ALTER TABLE sos_events ADD COLUMN resolved_at INTEGER`);
  migrate(`ALTER TABLE location_breaches ADD COLUMN resolved_at INTEGER`);
  migrate(`ALTER TABLE patients ADD COLUMN last_safe_at INTEGER DEFAULT 0`);
  migrate(`ALTER TABLE conversations ADD COLUMN stimulation_photo_id TEXT`);
  migrate(`ALTER TABLE patient_context ADD COLUMN home_cards TEXT`);
  migrate(`ALTER TABLE users ADD COLUMN phone TEXT`);
  migrate(`ALTER TABLE patient_context ADD COLUMN gender TEXT`);
  migrate(`ALTER TABLE patient_context ADD COLUMN wake_sleep_times TEXT`);
  migrate(`ALTER TABLE patient_context ADD COLUMN dietary_notes TEXT`);
  migrate(`ALTER TABLE patient_context ADD COLUMN physical_limitations TEXT`);
  migrate(`ALTER TABLE patient_context ADD COLUMN personality_notes TEXT`);
  migrate(`ALTER TABLE patient_context ADD COLUMN calm_phrases TEXT`);
  migrate(`ALTER TABLE patient_context ADD COLUMN favorite_topics TEXT`);
  migrate(`ALTER TABLE patient_context ADD COLUMN avoid_topics TEXT`);

  // Seed / refresh demo patient — always upserts so context stays up to date
  database.prepare(`
    INSERT INTO patients (id, name, age) VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, age = excluded.age
  `).run('demo-patient-1', 'Miriam Cohen', 78);

  database.prepare(`
    INSERT OR REPLACE INTO patient_context (
      patient_id, name, age, gender, language,
      family, daily_routine, wake_sleep_times, dietary_notes, physical_limitations,
      medications, address, emergency_contacts,
      personality_notes, calm_phrases, favorite_topics, avoid_topics,
      baseline_rules, notes, favorite_song, home_cards
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'demo-patient-1',
    'Miriam Cohen',
    78,
    'Female',
    'he',
    JSON.stringify([
      { name: 'Yael', relation: 'Daughter' },
      { name: 'David', relation: 'Son' },
      { name: 'Ron', relation: 'Grandson' },
    ]),
    'Wakes around 7:30. Morning tea and biscuits, then gets dressed. Likes to sit by the window with the radio on. Lunch around 1pm. Nap 2–3:30pm. Afternoon tea, some TV. Dinner at 7pm, in bed by 9:30.',
    'Wakes 7:30am, nap 2–3:30pm, bed by 9:30pm',
    'Low sodium. Soft foods preferred — dental issues. Chamomile tea every morning. No spicy food.',
    'Walks with a cane. Mild hearing loss — speak clearly and not too fast.',
    JSON.stringify([
      'Donepezil 10mg (morning)',
      'Amlodipine 5mg (morning, blood pressure)',
      'Vitamin D (morning)',
    ]),
    '14 HaYasmin Street, Ra\'anana',
    JSON.stringify([{ name: 'Yael', phone: '054-000-0000', relation: 'Daughter' }]),
    'Miriam was an elementary school teacher for 35 years. Originally from Haifa, sharp sense of humor, very proud of her family. Used to cook for the whole family every Friday night. Still lights Shabbat candles every week. Loves Arik Einstein and old Israeli folk music.',
    'Talking about her grandchildren — especially Ron. Memories of Friday night dinners, her kitchen, her garden. Humming old songs together.',
    JSON.stringify(['Grandchildren', 'Cooking & recipes', 'Her school days', 'Shabbat', 'Haifa in the old days']),
    JSON.stringify(['Her late husband Moshe', 'Driving (license taken away)', 'Money']),
    'Use short, simple sentences. If she seems confused, gently redirect to a good memory — ask about Ron or Friday dinners. Never correct her if she mixes up names. Always end warmly.',
    '',
    'Shir LaShalom — Arik Einstein',
    JSON.stringify({ medications: true, family: true, routine: true, notes: false })
  );

  console.log('[DB] Demo patient ready: Miriam Cohen (demo-patient-1)');

  // Link any registered demo accounts to demo-patient-1
  const demoEmails = ['nirberko2@gmail.com'];
  for (const email of demoEmails) {
    const demoUser = database.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (demoUser) {
      const linked = database.prepare(
        'SELECT 1 FROM caregiver_patients WHERE caregiver_id = ? AND patient_id = ?'
      ).get(demoUser.id, 'demo-patient-1');
      if (!linked) {
        database.prepare(
          'INSERT INTO caregiver_patients (caregiver_id, patient_id, role) VALUES (?, ?, ?)'
        ).run(demoUser.id, 'demo-patient-1', 'owner');
        console.log(`[DB] Linked demo caregiver ${email} → demo-patient-1`);
      }
    }
  }

  console.log('[DB] Database initialized at', DB_PATH);
}

module.exports = { getDb, setupDatabase };
