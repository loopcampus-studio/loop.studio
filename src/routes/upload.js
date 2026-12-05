// LoopCampus Digital Studio — image upload routes (owner-only, protected)
// All routes require a valid admin session and a valid CSRF token.

const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const db = require("../db");
const { requireAuth, requireCsrf } = require("./auth");

const router = express.Router();

// Every upload route is admin-only
router.use(requireAuth);
router.use(requireCsrf);

// ── Validation & storage ──────────────────────────────────
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "..", "..", "uploads");

const ALLOWED_MIMES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const name = `lc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`;
    cb(null, name);
  },
});

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only JPEG, PNG, WebP, and GIF images are allowed."), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_SIZE },
});

// POST /api/upload — upload a single image
router.post("/", upload.single("image"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No image file provided." });
  }
  const url = `/uploads/${req.file.filename}`;
  res.json({
    success: true,
    url,
    filename: req.file.filename,
    size: req.file.size,
    mimetype: req.file.mimetype,
  });
});

// GET /api/upload — list uploaded images
router.get("/", (req, res) => {
  try {
    if (!fs.existsSync(UPLOAD_DIR)) {
      return res.json([]);
    }
    const files = fs.readdirSync(UPLOAD_DIR).filter((f) => {
      const ext = path.extname(f).toLowerCase();
      return [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext);
    });
    const images = files.map((f) => {
      const filePath = path.join(UPLOAD_DIR, f);
      const stat = fs.statSync(filePath);
      return {
        filename: f,
        url: `/uploads/${f}`,
        size: stat.size,
        created_at: stat.birthtimeMs || stat.mtimeMs,
      };
    });
    // Sort newest first
    images.sort((a, b) => b.created_at - a.created_at);
    res.json(images);
  } catch (err) {
    res.status(500).json({ error: "Could not list images." });
  }
});

// DELETE /api/upload/:filename — remove an uploaded image
router.delete("/:filename", (req, res) => {
  try {
    const filename = req.params.filename;
    // Prevent path traversal
    if (filename.includes("..") || path.isAbsolute(filename)) {
      return res.status(400).json({ error: "Invalid filename." });
    }
    const filePath = path.join(UPLOAD_DIR, filename);
    fs.unlink(filePath, (err) => {
      if (err) {
        if (err.code === "ENOENT") {
          return res.status(404).json({ error: "Image not found." });
        }
        return res.status(500).json({ error: "Could not delete image." });
      }
      res.json({ success: true });
    });
  } catch (err) {
    res.status(500).json({ error: "Could not delete image." });
  }
});

// Multer error handler
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: "Image is too large. Maximum size is 5 MB." });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(400).json({ error: err.message });
  }
  next();
});

module.exports = router;
