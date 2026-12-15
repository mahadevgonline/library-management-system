const bcrypt = require("bcrypt");
const { pool } = require("../config/db");
const { AppError } = require("../utils/errors");
const { logActivity } = require("../utils/activityLogger");

const SALT_ROUNDS = 12;

async function getSetupStatus() {
  const [rows] = await pool.query("SELECT COUNT(*) AS cnt FROM admins");
  return { needsSetup: Number(rows[0].cnt) === 0 };
}

async function setupInitialAdmin({ fullName, email, password, roleTitle }) {
  const cleanName = String(fullName || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const rawPassword = String(password || "");
  const cleanRole = String(roleTitle || "Chief Librarian & Administrator").trim();

  if (!cleanName || cleanName.length < 2) {
    throw new AppError("Administrator full name is required.", 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError("Please provide a valid administrator email address.", 400);
  }
  if (rawPassword.length < 8) {
    throw new AppError("Password must be at least 8 characters long.", 400);
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.query("SELECT COUNT(*) AS cnt FROM admins FOR UPDATE");
    if (Number(existing[0].cnt) > 0) {
      throw new AppError("Initial administrator setup has already been completed.", 409);
    }

    const passwordHash = await bcrypt.hash(rawPassword, SALT_ROUNDS);
    const [result] = await conn.query(
      "INSERT INTO admins (full_name, email, password_hash, role_title) VALUES (?, ?, ?, ?)",
      [cleanName, cleanEmail, passwordHash, cleanRole]
    );

    await conn.query(
      "UPDATE settings SET admin_name = ?, admin_email = ?, admin_role = ? WHERE setting_id = 1",
      [cleanName, cleanEmail, cleanRole]
    );

    await logActivity(conn, "auth", "Initial Admin Configured", `Administrator account created for ${cleanEmail}`);
    await conn.commit();

    return {
      adminId: result.insertId,
      name: cleanName,
      email: cleanEmail,
      role: cleanRole
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function login({ email, password }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const rawPassword = String(password || "");

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new AppError("Please enter a valid email address.", 400);
  }
  if (!rawPassword || rawPassword.length < 6) {
    throw new AppError("Password must be at least 6 characters.", 400);
  }

  const [rows] = await pool.query(
    "SELECT admin_id, full_name, email, password_hash, role_title, is_active FROM admins WHERE email = ? LIMIT 1",
    [cleanEmail]
  );

  if (rows.length === 0) {
    throw new AppError("Invalid email or password.", 401);
  }

  const admin = rows[0];
  if (!admin.is_active) {
    throw new AppError("This administrator account is disabled.", 403);
  }

  const valid = await bcrypt.compare(rawPassword, admin.password_hash);
  if (!valid) {
    throw new AppError("Invalid email or password.", 401);
  }

  await pool.query("UPDATE admins SET last_login_at = NOW() WHERE admin_id = ?", [admin.admin_id]);
  await logActivity(pool, "auth", "Admin Signed In", `${admin.full_name} (${admin.email}) logged in`);

  return {
    adminId: admin.admin_id,
    name: admin.full_name,
    email: admin.email,
    role: admin.role_title
  };
}

module.exports = {
  getSetupStatus,
  setupInitialAdmin,
  login
};
