// LoopCampus Digital Studio — server entry point
// Node.js + Express backend with SQLite storage, owner-only admin auth,
// image uploads, CSRF protection, and transactional email automation.

require("dotenv").config();

const path = require("path");
const express = require("express");
const session = require("express-session");
const rateLimit = require("express-rate-limit");
const multer = require("multer");

// ── Local modules ─────────────────────────────────────────
const db = require("./src/db");
const publicRoutes = require("./src/routes/api");
const adminRoutes = require("./src/routes/admin");
const authRoutes = require("./src/routes/auth");
const uploadRoutes = require("./src/routes/upload");
const emailRoutes = require("./src/routes/email");

const app = express();
const PORT = process.env.PORT || 3000;

// ── Validation of required configuration ──────────────────
const missing = [];
if (!process.env.ADMIN_PASSWORD) missing.push("ADMIN_PASSWORD");
if (!process.env.SESSION_SECRET) missing.push("SESSION_SECRET");

if (missing.length > 0) {
  console.error(
    `[CONFIG ERROR] Missing required environment variables: ${missing.join(
      ", "
    )}\n  Copy .env.example to .env and fill in the values before starting.`
  );
}

// ── Trust proxy (for rate limiting behind Render/Railway) ──
app.set("trust proxy", 1);

// ── Body parsing (per-route to avoid multipart conflicts) ──
// express.json() and express.urlencoded() are applied inside each router
// that needs them, NOT globally, to avoid interfering with multer uploads.

// ── Sessions (server-side, signed cookies, in-memory store) ────
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-secret-change-me",
    name: "lc_session",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 8, // 8 hours
    },
  })
);

// ── CSRF token issued on login, validated on state-changing routes ──
function csrfToken(req, res, next) {
  if (!req.session.csrfToken) {
    const crypto = require("crypto");
    req.session.csrfToken = crypto.randomBytes(24).toString("hex");
  }
  res.locals.csrfToken = req.session.csrfToken;
  res.set("X-CSRF-Token", req.session.csrfToken);
  next();
}

// ── Static assets ─────────────────────────────────────────
app.use("/public", express.static(path.join(__dirname, "src/public")));
app.use("/admin-assets", express.static(path.join(__dirname, "src/admin")));
app.use("/uploads", express.static(process.env.UPLOAD_DIR || path.join(__dirname, "uploads")));

// ── Health check ──────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "loopcampus-studio" });
});

// ── CSRF token for pages ──
app.use(csrfToken);

// ── Auth (login / logout) ─────────────────────────────────
app.use("/auth", authRoutes);

// ── Admin routes (protected) ──────────────────────────────
app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "src/admin/index.html"));
});
app.use("/admin/api", adminRoutes);

// ── Uploads (protected — owner only) ──────────────────────
// Must come before app.use("/api", publicRoutes) so multipart
// bodies aren't consumed by express.json() in the public API router.
app.use("/api/upload", uploadRoutes);

// ── Email (protected — owner only) ────────────────────────
app.use("/api/email", emailRoutes);

// ── Public API (no auth required) ─────────────────────────
app.use("/api", publicRoutes);

// ── Fallback: serve public index.html for unknown GET routes ──
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api") || req.path.startsWith("/auth") || req.path.startsWith("/admin")) {
    return next();
  }
  res.sendFile(path.join(__dirname, "src/public/index.html"));
});

// ── 404 handler ───────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

// ── Error handler ─────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({
    error: status === 500 ? "Internal server error" : err.message,
  });
});

// ── Start ─────────────────────────────────────────────────
db.init()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`LoopCampus Digital Studio server running on http://localhost:${PORT}`);
      console.log(`Admin area: http://localhost:${PORT}/admin`);
      if (!process.env.ADMIN_PASSWORD) {
        console.warn("WARNING: ADMIN_PASSWORD is not set. Admin login will fail.");
      }
      if (!process.env.EMAIL_PROVIDER) {
        console.info("Email is not configured. Set EMAIL_PROVIDER and SMTP variables to enable.");
      }
    });
  })
  .catch((err) => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });

module.exports = app;
