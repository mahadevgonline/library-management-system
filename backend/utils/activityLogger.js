const { pool } = require("../config/db");

async function logActivity(executor, type, title, detail) {
  const runner = executor || pool;
  await runner.query(
    "INSERT INTO activity_logs (activity_type, title, detail) VALUES (?, ?, ?)",
    [type, String(title).slice(0, 120), String(detail).slice(0, 500)]
  );
}

module.exports = { logActivity };
