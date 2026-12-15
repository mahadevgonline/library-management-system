require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");
const session = require("express-session");

const { testConnection } = require("./config/db");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const authRoutes = require("./routes/authRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const booksRoutes = require("./routes/booksRoutes");
const categoriesRoutes = require("./routes/categoriesRoutes");
const membersRoutes = require("./routes/membersRoutes");
const issuesRoutes = require("./routes/issuesRoutes");
const returnsRoutes = require("./routes/returnsRoutes");
const finesRoutes = require("./routes/finesRoutes");
const reportsRoutes = require("./routes/reportsRoutes");
const settingsRoutes = require("./routes/settingsRoutes");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === "production";
const crossSiteCookies = process.env.CROSS_SITE_COOKIES === "true";

if (isProd) {
  app.set("trust proxy", 1);
}

// CORS configuration
const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:3000,http://127.0.0.1:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    name: "ajce.lms.sid",
    secret: process.env.SESSION_SECRET || "dev-only-change-in-env",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: crossSiteCookies ? "none" : "lax",
      secure: isProd && crossSiteCookies
    }
  })
);

// Health check
app.get("/api/health", async (req, res) => {
  try {
    await testConnection();
    res.json({ success: true, status: "ok", database: "connected" });
  } catch (err) {
    res.status(503).json({ success: false, status: "error", database: "disconnected", message: err.message });
  }
});

// REST API Routes
app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/books", booksRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/members", membersRoutes);
app.use("/api/issues", issuesRoutes);
app.use("/api/returns", returnsRoutes);
app.use("/api/fines", finesRoutes);
app.use("/api/reports", reportsRoutes);
app.use("/api/settings", settingsRoutes);

// Safely serve ONLY public frontend directories & HTML files (never expose /backend, .env, or .sql)
const frontendRoot = path.join(__dirname, "..");
app.use("/css", express.static(path.join(frontendRoot, "css")));
app.use("/js", express.static(path.join(frontendRoot, "js")));
app.use("/assets", express.static(path.join(frontendRoot, "assets")));

app.get("/", (req, res) => {
  res.sendFile(path.join(frontendRoot, "login.html"));
});
app.get("/login.html", (req, res) => {
  res.sendFile(path.join(frontendRoot, "login.html"));
});
app.get("/index.html", (req, res) => {
  res.sendFile(path.join(frontendRoot, "index.html"));
});

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

async function start() {
  try {
    await testConnection();
    console.log("MySQL connection pool established.");
  } catch (err) {
    console.warn("Warning: MySQL connection check failed at startup ->", err.message);
    console.warn("Check backend/.env credentials and ensure MySQL database 'library_management' exists.");
  }

  app.listen(PORT, () => {
    console.log(`AJCE Library backend & frontend server running at http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  start();
}

module.exports = app;
