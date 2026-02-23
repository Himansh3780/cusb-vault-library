// =============================================================================
// routes/resources.js — Resource API Routes
// =============================================================================
// GET    /api/resources        → Public. Fetch up to 100 resources.
// POST   /api/resources        → Protected. Create a new resource.
// DELETE /api/resources/:id    → Protected. Uploader can delete their own resource.
// =============================================================================

const express = require("express");
const mongoose = require("mongoose");
const Resource = require("../models/Resource");
const protect = require("../middleware/auth");

const router = express.Router();

// =============================================================================
// GET /api/resources
// Public — no token required.
// Optional query params: ?department=CS&semester=3&type=notes
// =============================================================================
router.get("/", async (req, res) => {
  try {
    // Build a dynamic filter from any query parameters supplied by the client.
    // This lets the frontend filter by department, semester, or type without
    // needing separate endpoints.
    const filter = {};

    if (req.query.department) {
      // Case-insensitive regex match so "computer science" finds "Computer Science"
      filter.department = new RegExp(req.query.department, "i");
    }

    if (req.query.semester) {
      filter.semester = req.query.semester;
    }

    if (req.query.type) {
      filter.type = req.query.type;
    }

    const resources = await Resource.find(filter)
      // Populate only the safe fields from the uploader (NOT the password)
      .populate("uploaderId", "studentCode department")
      .sort({ createdAt: -1 }) // Newest first
      .limit(100);              // Hard cap to protect server performance

    return res.status(200).json({ count: resources.length, resources });
  } catch (err) {
    console.error("Get resources error:", err);
    return res.status(500).json({ error: "Failed to fetch resources." });
  }
});

// =============================================================================
// POST /api/resources
// Protected — requires valid JWT in Authorization header.
// Body: { title, department, semester, type, fileUrl }
//
// The uploaderId is taken from req.user (set by the protect middleware),
// NOT from the request body. This prevents users from forging the uploader ID.
// =============================================================================
router.post("/", protect, async (req, res) => {
  try {
    const { title, department, semester, type, fileUrl } = req.body;

    // ── Input Validation ──────────────────────────────────────────────────────
    if (!title || !department || !semester || !type || !fileUrl) {
      return res.status(400).json({
        error:
          "All fields are required: title, department, semester, type, fileUrl.",
      });
    }

    // ── Create the Resource ───────────────────────────────────────────────────
    const resource = await Resource.create({
      title,
      department,
      semester,
      type,
      fileUrl,
      uploaderId: req.user.userId, // Comes from the verified JWT — cannot be spoofed
    });

    // Populate uploader info for the response so the UI can display it
    await resource.populate("uploaderId", "studentCode department");

    return res.status(201).json({
      message: "Resource uploaded successfully.",
      resource,
    });
  } catch (err) {
    // Mongoose validation errors (e.g., invalid "type" enum value)
    if (err.name === "ValidationError") {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ error: messages.join(" ") });
    }

    console.error("Create resource error:", err);
    return res.status(500).json({ error: "Failed to create resource." });
  }
});

// =============================================================================
// DELETE /api/resources/:id
// Protected — requires valid JWT.
// Authorisation: Only the original uploader can delete their own resource.
// Admins bypass ownership checks (future-proofing).
// =============================================================================
router.delete("/:id", protect, async (req, res) => {
  try {
    const { id } = req.params;

    // ── Validate MongoDB ObjectId format ──────────────────────────────────────
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid resource ID." });
    }

    // ── Find the Resource ─────────────────────────────────────────────────────
    const resource = await Resource.findById(id);

    if (!resource) {
      return res.status(404).json({ error: "Resource not found." });
    }

    // ── Authorisation Check ───────────────────────────────────────────────────
    // Convert ObjectIds to strings for reliable equality comparison.
    const isOwner = resource.uploaderId.toString() === req.user.userId.toString();
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        // 403 Forbidden (authenticated but not authorised) — not 401
        error: "You are not authorised to delete this resource.",
      });
    }

    // ── Delete ────────────────────────────────────────────────────────────────
    await resource.deleteOne();

    return res.status(200).json({ message: "Resource deleted successfully." });
  } catch (err) {
    console.error("Delete resource error:", err);
    return res.status(500).json({ error: "Failed to delete resource." });
  }
});

module.exports = router;
