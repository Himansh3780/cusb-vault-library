// =============================================================================
// models/Resource.js — Mongoose Schema for an uploaded academic resource
// =============================================================================
// Fields:
//   title      — Human-readable name for the resource
//   department — Which department this resource belongs to
//   semester   — e.g. "Semester 1" or "3"
//   type       — Category: "notes" | "past_paper" | "textbook" | "other"
//   fileUrl    — Google Drive shareable link returned by the GAS bridge
//   uploaderId — Reference to the User who uploaded this resource
//   reports    — Count of times users have flagged this resource
//   favorites  — Count of times users have bookmarked this resource
// =============================================================================

const mongoose = require("mongoose");

const resourceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Resource title is required."],
      trim: true,
      maxlength: [200, "Title cannot exceed 200 characters."],
    },

    department: {
      type: String,
      required: [true, "Department is required."],
      trim: true,
    },

    // Semester stored as a string to accommodate formats like "1", "Sem 2", etc.
    semester: {
      type: String,
      required: [true, "Semester is required."],
      trim: true,
    },

    // Resource category. Extend the enum as your app grows.
    type: {
      type: String,
      required: [true, "Resource type is required."],
      enum: {
        values: ["notes", "past_paper", "textbook", "other"],
        message: 'Type must be one of: notes, past_paper, textbook, other.',
      },
    },

    // The publicly accessible Google Drive URL returned by the GAS bridge.
    fileUrl: {
      type: String,
      required: [true, "File URL is required."],
    },

    // The user who uploaded this resource.
    // Using a ref enables .populate("uploaderId") for joins.
    uploaderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Uploader ID is required."],
    },

    // Simple counter: how many times this resource has been reported as inappropriate.
    reports: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Simple counter: how many times this resource has been favourited.
    favorites: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true, // createdAt, updatedAt
  }
);

// ── Indexes ────────────────────────────────────────────────────────────────────
// Compound index on department + semester → fast filtered listing queries.
resourceSchema.index({ department: 1, semester: 1 });

module.exports = mongoose.model("Resource", resourceSchema);
