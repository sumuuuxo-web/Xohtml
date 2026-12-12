const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const { customAlphabet } = require("nanoid");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI;

const generateId = customAlphabet(
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  8
);
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

app.use(cors());
app.use(express.json({ limit: "4mb" }));

// server.js "backend" folder ke andar hai, isliye ".." se "animated-ASCII-portrait-main" serve hoga
app.use(express.static(path.join(__dirname, "..")));

const shareSchema = new mongoose.Schema({
  shareId: { type: String, required: true, unique: true, index: true },
  imageData: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true }
});

// 30 din baad expiresAt ke samay MongoDB TTL index document delete kar dega
shareSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const ShareItem = mongoose.model("ShareItem", shareSchema);

// 1. Photo upload karke 30-day link generate karna
app.post("/api/create", async (req, res) => {
  try {
    const { imageData } = req.body;

    if (
      !imageData ||
      typeof imageData !== "string" ||
      !imageData.startsWith("data:image/")
    ) {
      return res.status(400).json({ error: "Valid image data required" });
    }

    if (imageData.length > 3.5 * 1024 * 1024) {
      return res
        .status(413)
        .json({ error: "Image too large. Please choose a smaller photo." });
    }

    const shareId = generateId();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + THIRTY_DAYS_MS);

    await ShareItem.create({
      shareId,
      imageData,
      createdAt: now,
      expiresAt
    });

    const baseUrl = `${req.protocol}://${req.get("host")}`;
    const shareUrl = `${baseUrl}/?id=${shareId}`;

    return res.status(201).json({
      id: shareId,
      url: shareUrl,
      expiresAt
    });
  } catch (err) {
    console.error("Create error:", err);
    return res.status(500).json({ error: "Server error while creating link" });
  }
});

// 2. Link se photo fetch karna (30 days validity check ke saath)
app.get("/api/view/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const item = await ShareItem.findOne({ shareId: id });

    if (!item) {
      return res
        .status(404)
        .json({ error: "Link not found or expired (30 days limit)." });
    }

    if (new Date() >= new Date(item.expiresAt)) {
      await ShareItem.deleteOne({ shareId: id });
      return res
        .status(410)
        .json({ error: "This link has expired after 30 days." });
    }

    return res.json({
      id: item.shareId,
      imageData: item.imageData,
      expiresAt: item.expiresAt
    });
  } catch (err) {
    console.error("View error:", err);
    return res
      .status(500)
      .json({ error: "Server error while loading portrait" });
  }
});

if (!MONGO_URI) {
  console.error("Error: MONGO_URI environment variable is missing.");
  process.exit(1);
}

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("Connected to MongoDB");
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
  });
