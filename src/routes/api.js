// LoopCampus Digital Studio — public API (no authentication required)
// Serves website content to the public frontend and handles contact form submissions.

const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const db = require("../db");

// ── Body parsing for JSON requests ──
router.use(express.json({ limit: "1mb" }));
router.use(express.urlencoded({ extended: true, limit: "1mb" }));

// ── Contact form rate limiting ────────────────────────────
// 6 submissions per hour per IP to prevent abuse.
const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 6,
  message: { error: "Too many contact form submissions. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Validation helpers ────────────────────────────────────
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sanitizeText(str) {
  if (typeof str !== "string") return "";
  return str.trim().replace(/<[^>]*>/g, ""); // strip HTML tags
}

// GET /api/settings — site-wide settings
router.get("/settings", (req, res) => {
  try {
    const settings = db.getSettings();
    res.json(settings);
  } catch (err) {
    console.error("Settings error:", err);
    res.status(500).json({ error: "Could not load settings." });
  }
});

// GET /api/services — public services (visible only)
router.get("/services", (req, res) => {
  try {
    const services = db.list("services", '"order"', "visible = 1", []);
    res.json(services);
  } catch (err) {
    console.error("Services error:", err);
    res.status(500).json({ error: "Could not load services." });
  }
});

// GET /api/portfolio — public portfolio (visible only)
router.get("/portfolio", (req, res) => {
  try {
    const items = db.list("portfolio", '"order"', "visible = 1", []);
    res.json(items);
  } catch (err) {
    console.error("Portfolio error:", err);
    res.status(500).json({ error: "Could not load portfolio." });
  }
});

// GET /api/people — public people profiles (visible only)
router.get("/people", (req, res) => {
  try {
    const people = db.list("people", '"order"', "visible = 1", []);
    res.json(people);
  } catch (err) {
    console.error("People error:", err);
    res.status(500).json({ error: "Could not load people." });
  }
});

// POST /api/contact — contact form submission
router.post("/contact", contactLimiter, (req, res) => {
  try {
    const { name, email, subject, message, service_of_interest } = req.body || {};

    // Validate required fields
    const errors = {};
    if (!name || name.trim().length < 2) {
      errors.name = "Please enter your name (at least 2 characters).";
    }
    if (!email || !isValidEmail(email)) {
      errors.email = "Please enter a valid email address.";
    }
    if (!subject || subject.trim().length < 2) {
      errors.subject = "Please enter a subject (at least 2 characters).";
    }
    if (!message || message.trim().length < 10) {
      errors.message = "Please enter a message (at least 10 characters).";
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ error: "Validation failed", fields: errors });
    }

    // Sanitize input
    const clean = {
      name: sanitizeText(name).slice(0, 100),
      email: sanitizeText(email).slice(0, 200),
      subject: sanitizeText(subject).slice(0, 200),
      message: sanitizeText(message).slice(0, 5000),
      service_of_interest: service_of_interest ? sanitizeText(service_of_interest).slice(0, 100) : null,
    };

    // Store submission for audit (not used for marketing)
    db.createContactSubmission(clean);

    // Send notification email if configured (async, don't block response)
    try {
      const emailMod = require("./email");
      const settings = db.getSettings();
      const notifyEnabled = settings.email_notify_enabled === "1";
      const studioInbox = settings.contact_email || process.env.STUDIO_INBOX || "loopcampusdigitalstudio@gmail.com";

      if (notifyEnabled && emailMod.isConfigured()) {
        emailMod
          .sendContactNotification(clean, studioInbox)
          .then(() => console.log("[Email] Contact notification sent."))
          .catch((e) => console.error("[Email] Notification failed:", e.message));
      }

      // Optional acknowledgement to visitor
      const ackEnabled = settings.email_ack_enabled === "1";
      if (ackEnabled && emailMod.isConfigured()) {
        emailMod
          .sendVisitorAcknowledgement(clean, settings)
          .then(() => console.log("[Email] Visitor acknowledgement sent."))
          .catch((e) => console.error("[Email] Acknowledgement failed:", e.message));
      }
    } catch (e) {
      console.error("[Email] Error preparing emails:", e.message);
    }

    const emailConfigured = require("./email").isConfigured();
    res.json({
      success: true,
      message: emailConfigured
        ? "Your message has been sent."
        : "Your message has been received. Email notifications are not configured — we'll still get back to you.",
    });
  } catch (err) {
    console.error("Contact error:", err);
    res.status(500).json({ error: "Could not send your message. Please try again." });
  }
});

module.exports = router;
