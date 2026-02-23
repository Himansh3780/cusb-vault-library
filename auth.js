// =============================================================================
// routes/auth.js — Authentication Routes
// =============================================================================
// POST /api/auth/register  → Create a new user account
// POST /api/auth/login     → Verify credentials, return signed JWT
// =============================================================================

const express = require("express");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const router = express.Router();

// ── Helper: Sign a JWT ────────────────────────────────────────────────────────
// Centralised so both register and login produce identical tokens.
const signToken = (user) =>
  jwt.sign(
    // Payload — keep it minimal; don't put sensitive data here.
    { userId: user._id, role: user.role },
    process.env.JWT_SECRET,
    // Token expires in 7 days. Adjust to your security requirements.
    { expiresIn: "7d" }
  );

// =============================================================================
// POST /api/auth/register
// Body: { department, studentCode, password }
// =============================================================================
router.post("/register", async (req, res) => {
  try {
    const { department, studentCode, password } = req.body;

    // ── Input Validation ────────────────────────────────────────────────────
    if (!department || !studentCode || !password) {
      return res.status(400).json({
        error: "Department, student code, and password are all required.",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        error: "Password must be at least 6 characters.",
      });
    }

    // ── Check for Duplicate studentCode ─────────────────────────────────────
    // studentCode is normalised to uppercase in the schema, so the comparison
    // is consistent even if the user types in mixed case.
    const existingUser = await User.findOne({
      studentCode: studentCode.toUpperCase(),
    });

    if (existingUser) {
      return res.status(409).json({
        // 409 Conflict is the correct HTTP status for a duplicate resource
        error: "A user with this student code already exists.",
      });
    }

    // ── Create the User ──────────────────────────────────────────────────────
    // The pre-save hook in User.js will hash the password automatically.
    const user = await User.create({ department, studentCode, password });

    // ── Return JWT ───────────────────────────────────────────────────────────
    const token = signToken(user);

    return res.status(201).json({
      message: "Account created successfully.",
      token,
      user: {
        id: user._id,
        department: user.department,
        studentCode: user.studentCode,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Register error:", err);
    return res.status(500).json({ error: "Server error during registration." });
  }
});

// =============================================================================
// POST /api/auth/login
// Body: { department, studentCode, password }
// =============================================================================
router.post("/login", async (req, res) => {
  try {
    const { department, studentCode, password } = req.body;

    // ── Input Validation ────────────────────────────────────────────────────
    if (!studentCode || !password) {
      return res.status(400).json({
        error: "Student code and password are required.",
      });
    }

    // ── Find the User ────────────────────────────────────────────────────────
    // We must explicitly select the password because the schema's toJSON
    // transform strips it out; however, for the DB query we need it to compare.
    const user = await User.findOne({
      studentCode: studentCode.toUpperCase(),
    }).select("+password");

    // SECURITY: Don't reveal whether the code or the password was wrong.
    // "Invalid credentials" is intentionally vague to prevent user enumeration.
    if (!user) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    // Optionally validate department matches (extra layer of security)
    if (
      department &&
      user.department.toLowerCase() !== department.toLowerCase()
    ) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    // ── Verify Password ──────────────────────────────────────────────────────
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    // ── Return JWT ───────────────────────────────────────────────────────────
    const token = signToken(user);

    return res.status(200).json({
      message: "Login successful.",
      token,
      user: {
        id: user._id,
        department: user.department,
        studentCode: user.studentCode,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Server error during login." });
  }
});

module.exports = router;
