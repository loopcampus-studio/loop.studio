// LoopCampus Digital Studio — email automation (owner-only, protected)
// Transactional email via Nodemailer SMTP adapter. Provider settings live
// server-side in environment variables; never exposed to the frontend.

const express = require("express");
const router = express.Router();
const nodemailer = require("nodemailer");
const { requireAuth, requireCsrf } = require("./auth");
const db = require("../db");

// ── Body parsing for JSON requests ──
router.use(express.json({ limit: "1mb" }));
router.use(express.urlencoded({ extended: true, limit: "1mb" }));

// Every email route is admin-only
router.use(requireAuth);
router.use(requireCsrf);

// ── Transporter (built lazily from env vars) ──────────────
let transporter = null;
let transporterError = null;

function buildTransporter() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    transporter = null;
    transporterError = "SMTP credentials are not fully configured.";
    return false;
  }

  try {
    transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
    transporterError = null;
    return true;
  } catch (err) {
    transporter = null;
    transporterError = err.message;
    return false;
  }
}

function isConfigured() {
  if (!transporter && !transporterError) {
    buildTransporter();
  }
  return !!transporter;
}

router.isConfigured = isConfigured;

// ── Get email configuration status (no secrets exposed) ───
router.get("/status", (req, res) => {
  try {
    const settings = db.getSettings();
    const configured = isConfigured();
    res.json({
      configured,
      provider: process.env.EMAIL_PROVIDER || "smtp",
      from: process.env.EMAIL_FROM || null,
      studioInbox: settings.contact_email || process.env.STUDIO_INBOX || null,
      ackEnabled: settings.email_ack_enabled === "1",
      notifyEnabled: settings.email_notify_enabled === "1",
      error: configured
        ? null
        : transporterError ||
          "Email not configured. Set SMTP_* variables in .env.",
    });
  } catch (err) {
    res.status(500).json({ error: "Could not load email status." });
  }
});

// ── POST /api/email/test — send a test email ──────────────
router.post("/test", (req, res) => {
  const configured = isConfigured();
  if (!configured) {
    return res.status(400).json({
      error: "Email not configured.",
      detail:
        transporterError ||
        "Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM in .env.",
    });
  }

  (async () => {
    try {
      const settings = await new Promise((resolve) => resolve(db.getSettings()));
      const to =
        process.env.EMAIL_FROM ||
        settings.contact_email ||
        "loopcampusdigitalstudio@gmail.com";

      await transporter.sendMail({
        from: process.env.EMAIL_FROM || 'LoopCampus Digital Studio <noreply@loopcampus.online>',
        to,
        subject: "Test email — LoopCampus Digital Studio",
        text:
          "This is a test email from your LoopCampus Digital Studio website. If you received it, email automation is working correctly.",
        html:
          "<p>This is a <strong>test email</strong> from your LoopCampus Digital Studio website.</p><p>If you received it, email automation is working correctly.</p>",
      });

      res.json({ success: true, message: `Test email sent to ${to}.` });
    } catch (err) {
      console.error("Test email error:", err);
      res.status(500).json({ error: "Test email failed.", detail: err.message });
    }
  })();
});

// ── Send contact form notification to studio inbox ────────
async function sendContactNotification(submission, to) {
  const configured = isConfigured();
  if (!configured) throw new Error(transporterError || "Email not configured.");

  const { name, email, subject, message, service_of_interest } = submission;
  const serviceLine = service_of_interest
    ? `\nService of interest: ${service_of_interest}`
    : "";
  await transporter.sendMail({
    from: process.env.EMAIL_FROM || 'LoopCampus Digital Studio <noreply@loopcampus.online>',
    to,
    subject: `[LoopCampus] New contact: ${subject}`,
    text: `New contact form submission from your website.\n\nName: ${name}\nEmail: ${email}\nSubject: ${subject}${serviceLine}\n\nMessage:\n${message}`,
    html: `
      <h2>New contact form submission</h2>
      <p><strong>Name:</strong> ${name}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Subject:</strong> ${subject}</p>
      ${service_of_interest ? `<p><strong>Service of interest:</strong> ${service_of_interest}</p>` : ""}
      <p><strong>Message:</strong><br>${message.replace(/\n/g, "<br>")}</p>
    `,
  });
}

module.exports.sendContactNotification = sendContactNotification;

// ── Send acknowledgement to visitor ───────────────────────
async function sendVisitorAcknowledgement(submission, settings) {
  const configured = isConfigured();
  if (!configured) throw new Error(transporterError || "Email not configured.");

  const { name, email } = submission;
  const subject =
    settings.email_ack_subject || "Thanks for reaching out — LoopCampus Digital Studio";
  let body = settings.email_ack_body || "Thanks for contacting us.";
  body = body.replace(/{{name}}/g, name);

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || 'LoopCampus Digital Studio <noreply@loopcampus.online>',
    to: email,
    subject,
    text: body,
    html: `<p>${body.replace(/\n/g, "<br>")}</p>`,
  });
}

module.exports.sendVisitorAcknowledgement = sendVisitorAcknowledgement;

// ── POST /api/email/send — send a templated email (owner) ─
router.post("/send", (req, res) => {
  const configured = isConfigured();
  if (!configured) {
    return res.status(400).json({
      error: "Email not configured.",
      detail:
        transporterError ||
        "Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM in .env.",
    });
  }

  (async () => {
    try {
      const { to, subject, text, html } = req.body || {};
      if (!to || !subject) {
        return res.status(400).json({ error: "Recipient and subject are required." });
      }

      await transporter.sendMail({
        from: process.env.EMAIL_FROM || 'LoopCampus Digital Studio <noreply@loopcampus.online>',
        to,
        subject,
        text,
        html,
      });

      res.json({ success: true, message: `Email sent to ${to}.` });
    } catch (err) {
      console.error("Send email error:", err);
      res.status(500).json({ error: "Email send failed.", detail: err.message });
    }
  })();
});

// ── GET /api/email/templates — get editable email templates ─
router.get("/templates", (req, res) => {
  try {
    const settings = db.getSettings();
    res.json({
      ackEnabled: settings.email_ack_enabled === "1",
      ackSubject: settings.email_ack_subject || "",
      ackBody: settings.email_ack_body || "",
      notifyEnabled: settings.email_notify_enabled === "1",
    });
  } catch (err) {
    res.status(500).json({ error: "Could not load templates." });
  }
});

// ── PUT /api/email/templates — save email templates ───────
router.put("/templates", (req, res) => {
  try {
    const { ackEnabled, ackSubject, ackBody, notifyEnabled } = req.body || {};
    db.setSetting("email_ack_enabled", ackEnabled === true ? "1" : "0");
    if (ackSubject !== undefined) db.setSetting("email_ack_subject", String(ackSubject));
    if (ackBody !== undefined) db.setSetting("email_ack_body", String(ackBody));
    db.setSetting("email_notify_enabled", notifyEnabled === true ? "1" : "0");
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Could not save email templates." });
  }
});

module.exports = router;
