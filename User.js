// =============================================================================
// models/User.js — Mongoose Schema for a CUSB Vault user
// =============================================================================
// Fields:
//   department  — e.g. "Computer Science"
//   studentCode — unique campus ID, used as the username (e.g. "CST/2021/001")
//   password    — bcrypt-hashed; NEVER stored in plain text
//   role        — "student" (default) | "admin"  (future-proof for moderation)
// =============================================================================

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const SALT_ROUNDS = 12; // Higher = slower hash = harder to brute-force

const userSchema = new mongoose.Schema(
  {
    // The academic department the student belongs to.
    department: {
      type: String,
      required: [true, "Department is required."],
      trim: true,
    },

    // The student's unique institutional code. Acts as the login "username".
    studentCode: {
      type: String,
      required: [true, "Student code is required."],
      unique: true,       // Enforces uniqueness at the DB index level
      trim: true,
      uppercase: true,    // Normalise casing so "cst/2021/001" == "CST/2021/001"
    },

    // Plain-text password is NEVER stored. Only the bcrypt hash lives here.
    password: {
      type: String,
      required: [true, "Password is required."],
      minlength: [6, "Password must be at least 6 characters."],
    },

    // Role-based access control seed — currently "student" is the only active role.
    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student",
    },
  },
  {
    // Adds createdAt and updatedAt timestamps automatically
    timestamps: true,
  }
);

// ── Pre-Save Hook: Hash the password before every save ────────────────────────
// This runs ONLY when the password field has been modified (not on every save),
// so updating unrelated fields (like role) won't re-hash unnecessarily.
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();

  try {
    const salt = await bcrypt.genSalt(SALT_ROUNDS);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

// ── Instance Method: Compare a candidate password against the stored hash ─────
// Usage: const isMatch = await user.comparePassword("userTypedPassword");
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Prevent Mongoose from returning the hashed password in JSON responses.
// This is a safety net — never send the password field to the client.
userSchema.set("toJSON", {
  transform(_doc, ret) {
    delete ret.password;
    return ret;
  },
});

module.exports = mongoose.model("User", userSchema);
