require("dotenv").config();
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "greetings.json");
const UPLOAD_DIR = path.join(__dirname, "public", "uploads");

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(express.json({ limit: "20kb" }));
const PUBLIC_DIR = path.join(__dirname, "public");
// Explicit asset routes ensure the correct files are returned before any page fallback.
app.get("/style.css", (_req, res) => res.sendFile(path.join(PUBLIC_DIR, "style.css")));
app.get("/app.js", (_req, res) => res.sendFile(path.join(PUBLIC_DIR, "app.js")));
app.use("/uploads", express.static(path.join(PUBLIC_DIR, "uploads")));
app.use(express.static(PUBLIC_DIR));

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = ({ "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" })[file.mimetype];
    cb(null, `${crypto.randomBytes(16).toString("hex")}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!allowedTypes.has(file.mimetype)) return cb(new Error("Please choose a JPG, PNG, WEBP or GIF picture."));
    cb(null, true);
  }
});

function readGreetings() {
  try {
    if (!fs.existsSync(DATA_FILE)) return {};
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch (error) {
    console.error("Could not read greetings database:", error.message);
    return {};
  }
}
function saveGreetings(data) {
  const temp = DATA_FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(temp, DATA_FILE);
}
function cleanName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, 45);
}


// ---------------- PRIVATE ADMIN DASHBOARD ----------------
// Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET in .env (local) or hosting environment variables.
// Only the dashboard API is protected; the admin page itself contains no private records.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const ADMIN_SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || "";
const ADMIN_COOKIE = "christmas_admin_session";
const SESSION_LIFETIME_SECONDS = 8 * 60 * 60;

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function signSession(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", ADMIN_SESSION_SECRET).update(body).digest("base64url");
  return `${body}.${signature}`;
}
function validSession(token) {
  if (!token || !ADMIN_SESSION_SECRET) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const expected = crypto.createHmac("sha256", ADMIN_SESSION_SECRET).update(parts[0]).digest("base64url");
  if (!safeEqual(expected, parts[1])) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    return payload.admin === true && Number(payload.exp) > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}
function adminAuth(req, res, next) {
  const cookies = Object.fromEntries(String(req.headers.cookie || "").split(";").map(part => {
    const i = part.indexOf("=");
    return i < 0 ? ["", ""] : [part.slice(0, i).trim(), decodeURIComponent(part.slice(i + 1).trim())];
  }).filter(pair => pair[0]));
  if (!validSession(cookies[ADMIN_COOKIE])) {
    return res.status(401).json({ error: "Please log in to the admin dashboard." });
  }
  next();
}
app.get("/admin", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

app.post("/api/admin/login", (req, res) => {
  if (!ADMIN_PASSWORD || !ADMIN_SESSION_SECRET) {
    return res.status(503).json({ error: "Admin login is not configured. Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET first." });
  }
  const supplied = String((req.body && req.body.password) || "");
  if (!safeEqual(supplied, ADMIN_PASSWORD)) {
    return res.status(401).json({ error: "Incorrect password. Please try again." });
  }
  const now = Math.floor(Date.now() / 1000);
  const token = signSession({ admin: true, iat: now, exp: now + SESSION_LIFETIME_SECONDS });
  res.cookie(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: req.secure || req.headers["x-forwarded-proto"] === "https",
    sameSite: "strict",
    maxAge: SESSION_LIFETIME_SECONDS * 1000,
    path: "/"
  });
  res.json({ ok: true });
});
app.post("/api/admin/logout", (_req, res) => {
  res.clearCookie(ADMIN_COOKIE, { httpOnly: true, sameSite: "strict", path: "/" });
  res.json({ ok: true });
});
app.get("/api/admin/session", adminAuth, (_req, res) => res.json({ authenticated: true }));

app.get("/api/admin/greetings", adminAuth, (_req, res) => {
  const greetings = readGreetings();
  const records = Object.values(greetings).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  res.json({
    totalGreetings: records.length,
    totalPictures: records.filter(item => item.photo).length,
    totalSenders: new Set(records.map(item => String(item.sender || "").toLowerCase())).size,
    totalRecipients: new Set(records.map(item => String(item.recipient || "").toLowerCase())).size,
    records
  });
});

// The selected action is deletion of a complete greeting record only.
// Its associated uploaded picture is removed automatically.
app.delete("/api/admin/greetings/:id", adminAuth, (req, res) => {
  const greetings = readGreetings();
  const record = greetings[req.params.id];
  if (!record) return res.status(404).json({ error: "Greeting record not found." });
  try {
    delete greetings[req.params.id];
    saveGreetings(greetings);
    if (record.photo && record.photo.startsWith("/uploads/")) {
      const filename = path.basename(record.photo);
      const photoPath = path.join(UPLOAD_DIR, filename);
      if (photoPath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(photoPath)) {
        fs.unlinkSync(photoPath);
      }
    }
    res.json({ ok: true });
  } catch (error) {
    console.error("Could not delete greeting record:", error);
    res.status(500).json({ error: "Could not delete the greeting record." });
  }
});


app.post("/api/greetings", upload.single("recipientPhoto"), (req, res) => {
  const sender = cleanName(req.body.sender);
  const recipient = cleanName(req.body.recipient);
  if (!sender || !recipient) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({ error: "Please enter both names." });
  }
  const greetings = readGreetings();
  const id = crypto.randomBytes(9).toString("base64url");
  const greeting = {
    id, sender, recipient,
    photo: req.file ? `/uploads/${req.file.filename}` : "",
    createdAt: new Date().toISOString()
  };
  greetings[id] = greeting;
  try {
    saveGreetings(greetings);
    res.status(201).json({ id, url: `${req.protocol}://${req.get("host")}/g/${id}` });
  } catch (error) {
    console.error("Could not save greeting:", error);
    if (req.file) fs.unlink(req.file.path, () => {});
    res.status(500).json({ error: "The greeting could not be saved. Please try again." });
  }
});

app.get("/api/greetings/:id", (req, res) => {
  const greeting = readGreetings()[req.params.id];
  if (!greeting) return res.status(404).json({ error: "This greeting link could not be found." });
  res.json(greeting);
});

app.get("/g/:id", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ error: "The picture must be 5 MB or smaller." });
  }
  if (error) return res.status(400).json({ error: error.message || "Picture upload failed." });
  res.status(500).json({ error: "Something went wrong." });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => console.log(`Christmas Link Website running on port ${PORT}`));
