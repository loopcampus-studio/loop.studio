// LoopCampus Digital Studio — auth routes (owner-only sign in / sign out)

const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const db = require("../db");
const crypto = require("crypto");

// ── Body parsing for JSON requests ──
router.use(express.json({ limit: "1mb" }));
router.use(express.urlencoded({ extended: true, limit: "1mb" }));

// ── CSRF protection ───────────────────────────────────────
// Issues a per-session token on login; state-changing admin requests must
// echo it back via the X-CSRF-Token header. Safe methods (GET, HEAD, OPTIONS)
// are exempt since CSRF only applies to state-changing operations.
function requireCsrf(req, res, next) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return next();
  }
  const token = req.headers["x-csrf-token"];
  console.log("[CSRF DEBUG] method:", req.method, "header:", token ? token.slice(0, 12) + "..." : "MISSING", "session:", req.session.csrfToken ? req.session.csrfToken.slice(0, 12) + "..." : "MISSING");
  if (!token || token !== req.session.csrfToken) {
    return res.status(403).json({ error: "CSRF token missing or invalid." });
  }
  next();
}

// ── Rate limiting for login ───────────────────────────────
// 5 attempts per 15 minutes per IP to protect against brute force.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: "Too many login attempts. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Middleware: require owner authentication ──────────────
function requireAuth(req, res, next) {
  if (req.session && req.session.admin) {
    return next();
  }
  res.status(401).json({ error: "Authentication required" });
}

// ── Middleware: require NOT authenticated (for login page) ─
function guestOnly(req, res, next) {
  if (req.session && req.session.admin) {
    return res.redirect("/admin");
  }
  next();
}

// GET /auth/login — serve the admin login page
router.get("/login", guestOnly, (req, res) => {
  res.sendFile(require("path").join(__dirname, "..", "admin", "login.html"));
});

// POST /auth/login — validate owner credentials
router.post("/login", loginLimiter, (req, res) => {
  try {
    const { username, password } = req.body || {};

    if (!username || !password) {
      return res.status(400).json({ error: "Username and password are required." });
    }

    const admin = db.getAdminByUsername(username);
    if (!admin) {
      // Generic failure message — never reveal whether the username exists
      return res.status(401).json({ error: "Invalid username or password." });
    }

    const valid = db.verifyAdminPassword(password, admin.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid username or password." });
    }

    // Issue a CSRF token for this session
    if (!req.session.csrfToken) {
      req.session.csrfToken = crypto.randomBytes(24).toString("hex");
    }

    // Establish server-side session
    req.session.admin = {
      id: admin.id,
      username: admin.username,
      loggedInAt: new Date().toISOString(),
    };
    req.session.csrfToken = req.session.csrfToken;
    req.session.save((err) => {
      if (err) {
        return res.status(500).json({ error: "Could not establish session." });
      }
      res.json({
        success: true,
        redirect: "/admin",
        csrfToken: req.session.csrfToken,
      });
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Login failed. Please try again." });
  }
});

// POST /auth/logout — end owner session
router.post("/logout", requireAuth, (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: "Logout failed." });
    }
    res.clearCookie("lc_session");
    res.json({ success: true, redirect: "/auth/login" });
  });
});

// GET /auth/me — check current auth status (used by admin UI)
router.get("/me", (req, res) => {
  if (req.session && req.session.admin) {
    res.json({
      authenticated: true,
      user: req.session.admin.username,
      csrfToken: req.session.csrfToken,
    });
  } else {
    res.json({ authenticated: false });
  }
});

module.exports = router;
module.exports.requireAuth = requireAuth;
module.exports.requireCsrf = requireCsrf;
