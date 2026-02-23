// =============================================================================
// server.js — CUSB Vault Express Entry Point
// =============================================================================
// Responsibilities:
//   1. Bootstrap Express with essential middleware (CORS, JSON parsing)
//   2. Connect to MongoDB via Mongoose
//   3. Mount all API route groups
//   4. Start the HTTP listener
// =============================================================================

require("dotenv").config(); // Load .env first — everything below may depend on it

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

// ── Route Modules ─────────────────────────────────────────────────────────────
const authRoutes = require("./routes/auth");
const resourceRoutes = require("./routes/resources");

// ── App Instantiation ─────────────────────────────────────────────────────────
const app = express();

// ── Global Middleware ─────────────────────────────────────────────────────────

// CORS: Allow requests from your frontend origin.
// In production, replace the origin value with your actual domain.
app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN || "*", // e.g. "https://cusb-vault.vercel.app"
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Parse incoming JSON request bodies (up to 10 MB to handle base64 if ever needed)
app.use(express.json({ limit: "10mb" }));

// ── Health Check ──────────────────────────────────────────────────────────────
// Useful for uptime monitors and deployment platforms (Render, Railway, etc.)
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ── Route Mounting ────────────────────────────────────────────────────────────
// All auth endpoints live under /api/auth  (register, login)
app.use("/api/auth", authRoutes);

// All resource endpoints live under /api/resources  (list, create, delete)
app.use("/api/resources", resourceRoutes);

// ── 404 Catch-All ─────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: "Route not found." });
});

// ── MongoDB Connection + Server Start ─────────────────────────────────────────
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI; // Set this in your .env file

if (!MONGO_URI) {
  console.error(
    "❌  MONGO_URI is not defined. Add it to your .env file and restart."
  );
  process.exit(1);
}

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("✅  MongoDB connected successfully.");
    app.listen(PORT, () => {
      console.log(`🚀  CUSB Vault API running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("❌  MongoDB connection error:", err.message);
    process.exit(1);
  });
