// LoopCampus Digital Studio — database layer
// sql.js (pure JavaScript/WASM SQLite) persistent storage.
// Database is saved to a .sqlite file in the data/ folder.

const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");

// sql.js v1.x: initSqlJs() returns a Promise resolving to the SQL module.
// The inline variant bundles the WASM so no locateFile is needed.
const initSqlJs = require("sql.js/dist/sql-wasm-inline.js");

const DB_DIR = path.join(__dirname, "..", "data");
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const DB_PATH = process.env.DB_PATH || path.join(DB_DIR, "loopcampus.sqlite");

let sql = null;
let db = null;
let initialized = false;
let initPromise = null;

// ── Helper wrappers around SQL statements (helpers take raw SQL strings) ──
function run(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.run(params);
  stmt.free();
}
function all(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}
function get(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);
  let row = null;
  if (stmt.step()) row = stmt.getAsObject();
  stmt.free();
  return row;
}

// ── Persist the in-memory database to disk ────────────────
function save() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

// ── Initialize schema ───────────────────────────────────────
async function init() {
  if (initialized) return db;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    sql = await initSqlJs();

    // Load existing database file if present, otherwise start fresh
    let existingBuffer = null;
    if (fs.existsSync(DB_PATH)) {
      try {
        existingBuffer = fs.readFileSync(DB_PATH);
      } catch (e) {
        console.warn("[DB] Could not read existing database file; starting fresh.");
      }
    }
    db = new sql.Database(existingBuffer);

    try { db.run("PRAGMA journal_mode = DELETE"); } catch (e) { /* ignore */ }
    try { db.run("PRAGMA foreign_keys = ON"); } catch (e) { /* ignore */ }

    // Site-wide settings (key-value store)
    run(`CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    // Revision history
    run(`CREATE TABLE IF NOT EXISTS revisions (
      id TEXT PRIMARY KEY,
      content_type TEXT NOT NULL,
      content_id TEXT,
      data TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    // Sessions table (kept for compatibility / future use)
    run(`CREATE TABLE IF NOT EXISTS sessions (
      sid TEXT PRIMARY KEY,
      sess TEXT NOT NULL,
      expire DATETIME NOT NULL
    )`);

    // Services
    run(`CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      button_text TEXT,
      button_link TEXT,
      "order" INTEGER NOT NULL DEFAULT 0,
      visible INTEGER NOT NULL DEFAULT 1,
      is_sample INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    // Portfolio projects
    run(`CREATE TABLE IF NOT EXISTS portfolio (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT,
      client TEXT,
      image_url TEXT,
      image_alt TEXT,
      "order" INTEGER NOT NULL DEFAULT 0,
      visible INTEGER NOT NULL DEFAULT 1,
      is_sample INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    // People profiles (public-facing only — no accounts, no admin access)
    run(`CREATE TABLE IF NOT EXISTS people (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT,
      bio TEXT,
      image_url TEXT,
      image_alt TEXT,
      social_links TEXT,
      "order" INTEGER NOT NULL DEFAULT 0,
      visible INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    // Admin user (sole owner only)
    run(`CREATE TABLE IF NOT EXISTS admin_user (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    // Contact submissions (stored for audit, not marketing)
    run(`CREATE TABLE IF NOT EXISTS contact_submissions (
      id TEXT PRIMARY KEY,
      name TEXT,
      email TEXT,
      subject TEXT,
      message TEXT,
      service_of_interest TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);

    // Migration: add service_of_interest column to existing databases
    try {
      run(`ALTER TABLE contact_submissions ADD COLUMN service_of_interest TEXT`);
    } catch (e) {
      // Column likely already exists — ignore
    }

    // ── Seed default settings if empty ──────────────────────
    const existing = get("SELECT 1 FROM settings LIMIT 1");
    if (!existing) {
      const settings = [
        ["site_title", "LoopCampus Digital Studio"],
        ["site_tagline", "Student-run digital marketing and branding"],
        ["hero_headline", "Digital ideas, crafted for tomorrow."],
        ["hero_subhead", "LoopCampus Digital Studio is a student-run agency helping brands grow with strategy, design, and digital marketing."],
        ["hero_button_text", "Get in touch"],
        ["hero_button_link", "/#contact"],
        ["services_headline", "Services"],
        ["services_dek", "We help brands show up with confidence—through identity, strategy, and digital presence."],
        ["portfolio_headline", "Selected Work"],
        ["portfolio_dek", 'A sample of projects. Entries marked "Sample" are placeholders until replaced with real work.'],
        ["about_headline", "About the studio"],
        ["about_body", "LoopCampus Digital Studio is founded by Rahul Kunchipudi. We combine creative direction with performance-driven digital marketing to help brands stand out online."],
        ["about_founder_name", "RAHUL KUNCHIPUDI"],
        ["about_founder_role", "Founder"],
        ["about_founder_bio", "Rahul Kunchipudi founded LoopCampus Digital Studio to help brands grow with confident, editorial design and smart digital strategy."],
        ["contact_headline", "Get in touch"],
        ["contact_dek", "Have a project in mind? Send us a message and we will respond as soon as we can."],
        ["contact_email", "loopcampusdigitalstudio@gmail.com"],
        ["contact_phone", "9148156509"],
        ["contact_address", ""],
        ["footer_text", "LoopCampus Digital Studio. All rights reserved."],
        ["footer_tagline", "A student-run digital marketing and branding studio."],
        ["social_instagram", ""],
        ["social_linkedin", ""],
        ["social_twitter", ""],
        ["social_email", "loopcampusdigitalstudio@gmail.com"],
        ["email_ack_enabled", "0"],
        ["email_ack_subject", "Thanks for reaching out — LoopCampus Digital Studio"],
        ["email_ack_body", "Hi {{name}},\n\nThanks for contacting LoopCampus Digital Studio. We received your message and will get back to you soon.\n\n— Rahul Kunchipudi, Founder"],
        ["email_notify_enabled", "1"],
        ["maintenance_mode", "0"]
      ];
      for (const [key, value] of settings) {
        run(`INSERT INTO settings (key, value) VALUES (?, ?)`, [key, value]);
      }
      save();
    }

    // ── Seed admin user from ADMIN_PASSWORD env var (sole owner) ──
    const adminExists = get("SELECT 1 FROM admin_user LIMIT 1");
    if (!adminExists && process.env.ADMIN_PASSWORD) {
      const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD, 12);
      run(`INSERT INTO admin_user (username, password_hash) VALUES (?, ?)`, [
        "loopcampus.online",
        hash,
      ]);
      save();
      console.log("[DB] Admin user 'loopcampus.online' created from ADMIN_PASSWORD.");
    } else if (!adminExists && !process.env.ADMIN_PASSWORD) {
      console.warn("[DB] ADMIN_PASSWORD not set — admin user not created. Set it and restart.");
    }

    // ── Seed sample services only if empty ──
    const svcCount = get("SELECT COUNT(*) AS c FROM services");
    if (svcCount.c === 0) {
      run(`INSERT INTO services (id, title, description, button_text, button_link, "order", visible, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
        uuidv4(), "Brand Identity", "Logos, visual systems, and brand guidelines that stand out.", "Learn more", "/#services", 1, 1, 1,
      ]);
      run(`INSERT INTO services (id, title, description, button_text, button_link, "order", visible, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
        uuidv4(), "Digital Marketing", "Strategy, campaigns, and performance that reach your audience.", "Learn more", "/#services", 2, 1, 1,
      ]);
      run(`INSERT INTO services (id, title, description, button_text, button_link, "order", visible, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
        uuidv4(), "Web Design", "Clean, responsive websites built for modern brands.", "Learn more", "/#services", 3, 1, 1,
      ]);
      save();
    }

    // ── Seed sample portfolio only if empty ──
    const portCount = get("SELECT COUNT(*) AS c FROM portfolio");
    if (portCount.c === 0) {
      run(`INSERT INTO portfolio (id, title, description, category, client, image_url, image_alt, "order", visible, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        uuidv4(), "Sample Brand Project", "A sample portfolio entry. Replace this with your real work.", "Branding", "Sample Client", null, "Sample project image", 1, 1, 1,
      ]);
      run(`INSERT INTO portfolio (id, title, description, category, client, image_url, image_alt, "order", visible, is_sample) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        uuidv4(), "Sample Campaign", "A sample portfolio entry. Replace this with your real campaign work.", "Marketing", "Sample Client", null, "Sample project image", 2, 1, 1,
      ]);
      save();
    }

    // ── Seed founder person profile only if empty ──
    const peopleCount = get("SELECT COUNT(*) AS c FROM people");
    if (peopleCount.c === 0) {
      run(`INSERT INTO people (id, name, role, bio, image_url, image_alt, "order", visible) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
        uuidv4(),
        "Rahul Kunchipudi",
        "Founder",
        "Founder of LoopCampus Digital Studio. Focused on brand strategy, digital marketing, and creative direction.",
        null,
        "Rahul Kunchipudi, Founder",
        1,
        1,
      ]);
      save();
    }

    initialized = true;
    return db;
  })();

  return initPromise;
}

// ── Settings ──────────────────────────────────────────────
function getSettings() {
  const rows = all("SELECT key, value FROM settings");
  const obj = {};
  for (const row of rows) {
    obj[row.key] = row.value;
  }
  return obj;
}

function setSetting(key, value) {
  run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
    [key, String(value)]
  );
  save();
}

// ── Generic CRUD helpers ──────────────────────────────────
function list(table, orderCol = '"order"', where = "", params = []) {
  const sqlStr = `SELECT * FROM ${table} ${where ? "WHERE " + where : ""} ORDER BY ${orderCol} ASC, created_at ASC`;
  return all(sqlStr, params);
}

function getItem(table, id) {
  return get(`SELECT * FROM ${table} WHERE id = ?`, [id]) || null;
}

function createItem(table, fields) {
  const id = fields.id || uuidv4();
  const keys = Object.keys(fields);
  const placeholders = keys.map(() => "?").join(", ");
  const values = [id, ...Object.values(fields)];
  run(`INSERT INTO ${table} (id, ${keys.join(", ")}) VALUES (?, ${placeholders})`, values);
  save();
  return id;
}

function updateItem(table, id, fields) {
  const keys = Object.keys(fields);
  // Column names come from route allowlists (trusted); values are parameterized.
  const setClause = keys.map((k) => `"${k}" = ?`).join(", ");
  const values = [...Object.values(fields), id];
  run(`UPDATE ${table} SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, values);
  save();
}

function deleteItem(table, id) {
  run(`DELETE FROM ${table} WHERE id = ?`, [id]);
  save();
}

function reorderItems(table, orderedIds) {
  const stmt = db.prepare(`UPDATE ${table} SET "order" = ? WHERE id = ?`);
  for (let i = 0; i < orderedIds.length; i++) {
    stmt.run([i, orderedIds[i]]);
  }
  stmt.free();
  save();
}

// ── Revisions ─────────────────────────────────────────────
function saveRevision(contentType, contentId, data) {
  const id = uuidv4();
  run(`INSERT INTO revisions (id, content_type, content_id, data) VALUES (?, ?, ?, ?)`, [
    id, contentType, contentId, JSON.stringify(data),
  ]);
  save();
  return id;
}

function listRevisions(contentType, contentId, limit = 10) {
  return all(
    `SELECT id, content_type, content_id, data, created_at FROM revisions
     WHERE content_type = ? AND content_id = ?
     ORDER BY created_at DESC LIMIT ?`,
    [contentType, contentId, limit]
  );
}

function getRevision(id) {
  return get("SELECT * FROM revisions WHERE id = ?", [id]) || null;
}

// ── Admin user ────────────────────────────────────────────
function getAdminByUsername(username) {
  return get("SELECT * FROM admin_user WHERE username = ?", [username]) || null;
}

function verifyAdminPassword(plain, hash) {
  return bcrypt.compareSync(plain, hash);
}

// ── Contact submissions ───────────────────────────────────
function createContactSubmission(data) {
  const id = uuidv4();
  run(`INSERT INTO contact_submissions (id, name, email, subject, message, service_of_interest, created_at)
     VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [id, data.name, data.email, data.subject, data.message, data.service_of_interest || null]);
  save();
  return id;
}

// Auto-save on process exit to persist any pending writes
process.on("exit", () => {
  try { if (db) save(); } catch (e) { /* ignore */ }
});

module.exports = {
  init,
  getSettings,
  setSetting,
  list,
  getItem,
  createItem,
  updateItem,
  deleteItem,
  reorderItems,
  saveRevision,
  listRevisions,
  getRevision,
  getAdminByUsername,
  verifyAdminPassword,
  createContactSubmission,
};
