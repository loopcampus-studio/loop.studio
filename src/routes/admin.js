// LoopCampus Digital Studio — admin API (owner-only, protected)
// All routes require a valid admin session and a valid CSRF token.

const express = require("express");
const router = express.Router();
const db = require("../db");
const { requireAuth, requireCsrf } = require("./auth");
const { v4: uuidv4 } = require("uuid");

// ── Body parsing for JSON requests ──
router.use(express.json({ limit: "1mb" }));
router.use(express.urlencoded({ extended: true, limit: "1mb" }));

// ── Guard: every route in this router is admin-only ───────
router.use(requireAuth);
router.use(requireCsrf);
router.use(requireCsrf);

// ── Track "last saved" timestamp whenever content changes ──
function touchLastSaved() {
  db.setSetting("last_saved_at", new Date().toISOString());
}

// ══════════════════════════════════════════════════════════
// STATUS / OVERVIEW
// ══════════════════════════════════════════════════════════

// GET /admin/api/status — real status for the overview panel
router.get("/status", (req, res) => {
  try {
    const settings = db.getSettings();
    const [services, portfolio, people] = [
      db.list("services"),
      db.list("portfolio"),
      db.list("people"),
    ];

    const emailMod = require("./email");
    const emailConfigured = emailMod.isConfigured();

    res.json({
      siteConfigured: !!settings.site_title,
      lastSaved: settings.last_saved_at || null,
      emailConfigured,
      counts: {
        services: services.length,
        portfolio: portfolio.length,
        people: people.length,
      },
      maintenanceMode: settings.maintenance_mode === "1",
    });
  } catch (err) {
    console.error("Status error:", err);
    res.status(500).json({ error: "Could not load status." });
  }
});

// ══════════════════════════════════════════════════════════
// SETTINGS
// ══════════════════════════════════════════════════════════

// GET /admin/api/settings
router.get("/settings", (req, res) => {
  try {
    const settings = db.getSettings();
    res.json(settings);
  } catch (err) {
    console.error("Admin settings error:", err);
    res.status(500).json({ error: "Could not load settings." });
  }
});

// PUT /admin/api/settings/:key
router.put("/settings/:key", (req, res) => {
  try {
    const { key } = req.params;
    const { value } = req.body || {};
    if (value === undefined) {
      return res.status(400).json({ error: "Value is required." });
    }
    db.setSetting(key, value);
    if (key !== "last_saved_at") {
      touchLastSaved();
    }
    res.json({ success: true });
  } catch (err) {
    console.error("Set setting error:", err);
    res.status(500).json({ error: "Could not save setting." });
  }
});

// ══════════════════════════════════════════════════════════
// SERVICES
// ══════════════════════════════════════════════════════════

router.get("/services", (req, res) => {
  try {
    const items = db.list("services");
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: "Could not load services." });
  }
});

router.post("/services", (req, res) => {
  try {
    const { title, description, button_text, button_link, visible } = req.body || {};
    if (!title || !description) {
      return res.status(400).json({ error: "Title and description are required." });
    }
    touchLastSaved();
    const id = db.createItem("services", {
      id: uuidv4(),
      title: String(title).slice(0, 200),
      description: String(description).slice(0, 2000),
      button_text: button_text ? String(button_text).slice(0, 100) : "",
      button_link: button_link ? String(button_link).slice(0, 500) : "",
      visible: visible === false ? 0 : 1,
      is_sample: 0,
    });
    res.status(201).json({ id, success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not create service." });
  }
});

router.put("/services/:id", (req, res) => {
  try {
    const { id } = req.params;
    const fields = {};
    for (const k of ["title", "description", "button_text", "button_link", "visible"]) {
      if (req.body[k] !== undefined) {
        fields[k] = k === "visible" ? (req.body[k] === false ? 0 : 1) : String(req.body[k]);
      }
    }
    if (Object.keys(fields).length === 0) {
      return res.status(400).json({ error: "No fields to update." });
    }
    touchLastSaved();
    db.updateItem("services", id, fields);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not update service." });
  }
});

router.delete("/services/:id", (req, res) => {
  try {
    touchLastSaved();
    db.deleteItem("services", req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not delete service." });
  }
});

// ══════════════════════════════════════════════════════════
// PORTFOLIO
// ══════════════════════════════════════════════════════════

router.get("/portfolio", (req, res) => {
  try {
    const items = db.list("portfolio");
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: "Could not load portfolio." });
  }
});

router.post("/portfolio", (req, res) => {
  try {
    const {
      title, description, category, client, image_url, image_alt, visible, is_sample
    } = req.body || {};
    if (!title || !description) {
      return res.status(400).json({ error: "Title and description are required." });
    }
    touchLastSaved();
    const id = db.createItem("portfolio", {
      id: uuidv4(),
      title: String(title).slice(0, 200),
      description: String(description).slice(0, 3000),
      category: category ? String(category).slice(0, 100) : "",
      client: client ? String(client).slice(0, 200) : "",
      image_url: image_url ? String(image_url).slice(0, 500) : "",
      image_alt: image_alt ? String(image_alt).slice(0, 200) : "",
      visible: visible === false ? 0 : 1,
      is_sample: is_sample === true ? 1 : 0,
    });
    res.status(201).json({ id, success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not create portfolio item." });
  }
});

router.put("/portfolio/:id", (req, res) => {
  try {
    const { id } = req.params;
    const fields = {};
    for (const k of ["title", "description", "category", "client", "image_url", "image_alt", "visible", "is_sample"]) {
      if (req.body[k] !== undefined) {
        if (k === "visible" || k === "is_sample") {
          fields[k] = req.body[k] === false ? 0 : 1;
        } else {
          fields[k] = String(req.body[k]);
        }
      }
    }
    if (Object.keys(fields).length === 0) {
      return res.status(400).json({ error: "No fields to update." });
    }
    touchLastSaved();
    db.updateItem("portfolio", id, fields);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not update portfolio item." });
  }
});

router.delete("/portfolio/:id", (req, res) => {
  try {
    touchLastSaved();
    db.deleteItem("portfolio", req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not delete portfolio item." });
  }
});

// ══════════════════════════════════════════════════════════
// PEOPLE (public profiles — NOT accounts, NOT admin access)
// ══════════════════════════════════════════════════════════

router.get("/people", (req, res) => {
  try {
    const items = db.list("people");
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: "Could not load people." });
  }
});

router.post("/people", (req, res) => {
  try {
    const { name, role, bio, image_url, image_alt, social_links, visible } = req.body || {};
    if (!name) {
      return res.status(400).json({ error: "Name is required." });
    }
    touchLastSaved();
    const id = db.createItem("people", {
      id: uuidv4(),
      name: String(name).slice(0, 200),
      role: role ? String(role).slice(0, 200) : "",
      bio: bio ? String(bio).slice(0, 3000) : "",
      image_url: image_url ? String(image_url).slice(0, 500) : "",
      image_alt: image_alt ? String(image_alt).slice(0, 200) : "",
      social_links: social_links ? JSON.stringify(social_links) : "[]",
      visible: visible === false ? 0 : 1,
    });
    res.status(201).json({ id, success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not create person profile." });
  }
});

router.put("/people/:id", (req, res) => {
  try {
    const { id } = req.params;
    const fields = {};
    for (const k of ["name", "role", "bio", "image_url", "image_alt", "visible"]) {
      if (req.body[k] !== undefined) {
        if (k === "visible") {
          fields[k] = req.body[k] === false ? 0 : 1;
        } else {
          fields[k] = String(req.body[k]);
        }
      }
    }
    if (req.body.social_links !== undefined) {
      fields.social_links = JSON.stringify(req.body.social_links);
    }
    if (Object.keys(fields).length === 0) {
      return res.status(400).json({ error: "No fields to update." });
    }
    touchLastSaved();
    db.updateItem("people", id, fields);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not update person profile." });
  }
});

router.delete("/people/:id", (req, res) => {
  try {
    touchLastSaved();
    db.deleteItem("people", req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not delete person profile." });
  }
});

// ══════════════════════════════════════════════════════════
// REORDERING
// ══════════════════════════════════════════════════════════

router.post("/reorder/:table", (req, res) => {
  try {
    const { table } = req.params;
    const { order } = req.body || {};
    if (!table || !Array.isArray(order)) {
      return res.status(400).json({ error: "Table and order array are required." });
    }
    const allowed = ["services", "portfolio", "people"];
    if (!allowed.includes(table)) {
      return res.status(400).json({ error: "Invalid table." });
    }
    touchLastSaved();
    db.reorderItems(table, order);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not reorder items." });
  }
});

// ══════════════════════════════════════════════════════════
// REVISION HISTORY
// ══════════════════════════════════════════════════════════

router.get("/revisions/:contentType/:contentId", (req, res) => {
  try {
    const { contentType, contentId } = req.params;
    const revisions = db.listRevisions(contentType, contentId);
    res.json(revisions);
  } catch (err) {
    res.status(500).json({ error: "Could not load revisions." });
  }
});

router.post("/revisions/restore/:revisionId", (req, res) => {
  try {
    const { revisionId } = req.params;
    const rev = db.getRevision(revisionId);
    if (!rev) {
      return res.status(404).json({ error: "Revision not found." });
    }
    const data = JSON.parse(rev.data);
    const { content_type, content_id, ...fields } = data;
    if (content_type && content_id) {
      touchLastSaved();
      db.updateItem(content_type, content_id, fields);
      res.json({ success: true, restored: true });
    } else {
      res.status(400).json({ error: "Invalid revision data." });
    }
  } catch (err) {
    res.status(500).json({ error: "Could not restore revision." });
  }
});

module.exports = router;
