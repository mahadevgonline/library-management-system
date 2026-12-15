const { pool } = require("../config/db");
const { AppError } = require("../utils/errors");
const { logActivity } = require("../utils/activityLogger");

function mapSettingsRow(r) {
  return {
    libraryName: r.library_name,
    institutionName: r.institution_name,
    adminName: r.admin_name,
    adminEmail: r.admin_email,
    adminRole: r.admin_role,
    maxBorrowLimit: Number(r.max_borrow_limit),
    defaultBorrowDays: Number(r.default_borrow_days),
    finePerDay: Number(r.fine_per_day),
    lowStockThreshold: Number(r.low_stock_threshold),
    notifyOverdue: Boolean(r.notify_overdue),
    notifyLowStock: Boolean(r.notify_low_stock),
    theme: r.theme === "dark" ? "dark" : "light"
  };
}

async function getSettings() {
  const [rows] = await pool.query("SELECT * FROM settings WHERE setting_id = 1");
  if (rows.length === 0) throw new AppError("Application settings not initialized.", 500);
  return mapSettingsRow(rows[0]);
}

async function updateSettings(body, sessionAdminId) {
  const libraryName = String(body.libraryName || "").trim();
  const institutionName = String(body.institutionName || "").trim();
  const adminName = String(body.adminName || "").trim();
  const adminEmail = String(body.adminEmail || "").trim().toLowerCase();
  const adminRole = String(body.adminRole || "").trim();
  const maxBorrowLimit = parseInt(body.maxBorrowLimit, 10);
  const defaultBorrowDays = parseInt(body.defaultBorrowDays, 10);
  const finePerDay = Number(body.finePerDay);
  const lowStockThreshold = parseInt(body.lowStockThreshold, 10);
  const notifyOverdue = body.notifyOverdue ? 1 : 0;
  const notifyLowStock = body.notifyLowStock ? 1 : 0;
  const theme = body.theme === "dark" ? "dark" : "light";

  if (!libraryName || !institutionName || !adminName) {
    throw new AppError("Library, institution, and administrator names are required.", 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new AppError("Valid administrator email is required.", 400);
  }
  if (!maxBorrowLimit || maxBorrowLimit < 1 || maxBorrowLimit > 50) {
    throw new AppError("Max borrowing limit must be between 1 and 50.", 400);
  }
  if (!defaultBorrowDays || defaultBorrowDays < 1 || defaultBorrowDays > 180) {
    throw new AppError("Default borrowing period must be between 1 and 180 days.", 400);
  }
  if (Number.isNaN(finePerDay) || finePerDay < 0) {
    throw new AppError("Fine per day must be 0 or greater.", 400);
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query(
      `UPDATE settings
       SET library_name = ?, institution_name = ?, admin_name = ?, admin_email = ?, admin_role = ?,
           max_borrow_limit = ?, default_borrow_days = ?, fine_per_day = ?, low_stock_threshold = ?,
           notify_overdue = ?, notify_low_stock = ?, theme = ?
       WHERE setting_id = 1`,
      [
        libraryName, institutionName, adminName, adminEmail, adminRole,
        maxBorrowLimit, defaultBorrowDays, finePerDay, Number.isNaN(lowStockThreshold) ? 2 : lowStockThreshold,
        notifyOverdue, notifyLowStock, theme
      ]
    );

    if (sessionAdminId) {
      await conn.query(
        "UPDATE admins SET full_name = ?, email = ?, role_title = ? WHERE admin_id = ?",
        [adminName, adminEmail, adminRole, sessionAdminId]
      );
    }

    await logActivity(conn, "settings", "Settings Updated", "Library policies and preferences saved");
    await conn.commit();

    return await getSettings();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { getSettings, updateSettings };
