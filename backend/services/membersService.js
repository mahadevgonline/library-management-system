const { pool } = require("../config/db");
const { AppError } = require("../utils/errors");
const { nextPrefixedId, todayISO } = require("../utils/idGenerator");
const { logActivity } = require("../utils/activityLogger");

function mapMemberRow(r) {
  return {
    id: r.member_id,
    fullName: r.full_name,
    email: r.email,
    phone: r.phone,
    address: r.address,
    registrationDate: r.registration_date,
    status: r.membership_status,
    activeLoansCount: r.active_loans_count !== undefined ? Number(r.active_loans_count) : undefined,
    overdueLoansCount: r.overdue_loans_count !== undefined ? Number(r.overdue_loans_count) : undefined
  };
}

async function listMembers(query = {}) {
  const { search = "", status = "", page, limit } = query;
  const conditions = [];
  const params = [];

  if (search.trim()) {
    const like = `%${search.trim()}%`;
    conditions.push("(m.full_name LIKE ? OR m.email LIKE ? OR m.phone LIKE ? OR m.member_id LIKE ?)");
    params.push(like, like, like, like);
  }
  if (status) {
    conditions.push("m.membership_status = ?");
    params.push(status);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const baseSelect = `
    SELECT m.*,
      COUNT(CASE WHEN bi.issue_status = 'Issued' THEN 1 END) AS active_loans_count,
      COUNT(CASE WHEN bi.issue_status = 'Issued' AND bi.due_date < CURDATE() THEN 1 END) AS overdue_loans_count
    FROM members m
    LEFT JOIN book_issues bi ON bi.member_id = m.member_id
    ${whereClause}
    GROUP BY m.member_id
    ORDER BY m.registration_date DESC, m.member_id DESC
  `;

  if (page && limit) {
    const pg = Math.max(1, parseInt(page, 10) || 1);
    const lim = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const offset = (pg - 1) * lim;

    const [[countRow]] = await pool.query(`SELECT COUNT(*) AS total FROM members m ${whereClause}`, params);
    const [rows] = await pool.query(`${baseSelect} LIMIT ? OFFSET ?`, [...params, lim, offset]);

    return {
      items: rows.map(mapMemberRow),
      total: Number(countRow.total),
      page: pg,
      limit: lim
    };
  }

  const [rows] = await pool.query(baseSelect, params);
  return {
    items: rows.map(mapMemberRow),
    total: rows.length
  };
}

async function getMemberById(memberId) {
  const [rows] = await pool.query("SELECT * FROM members WHERE member_id = ?", [memberId]);
  if (rows.length === 0) throw new AppError("Member not found.", 404);

  const [[settingsRow]] = await pool.query("SELECT fine_per_day FROM settings WHERE setting_id = 1");
  const fineRate = Number(settingsRow ? settingsRow.fine_per_day : 10);

  const [history] = await pool.query(
    `SELECT bi.issue_id AS id, bi.book_id AS bookId, b.title AS bookTitle,
            bi.issue_date AS issueDate, bi.due_date AS dueDate,
            br.return_date AS returnDate, bi.issue_status AS status,
            GREATEST(DATEDIFF(CURDATE(), bi.due_date), 0) AS overdueDays
     FROM book_issues bi
     JOIN books b ON b.book_id = bi.book_id
     LEFT JOIN book_returns br ON br.issue_id = bi.issue_id
     WHERE bi.member_id = ?
     ORDER BY bi.issue_date DESC, bi.issue_id DESC`,
    [memberId]
  );

  const [[unpaidRow]] = await pool.query(
    "SELECT COALESCE(SUM(fine_amount), 0) AS total FROM fines WHERE member_id = ? AND payment_status = 'Unpaid'",
    [memberId]
  );

  const activeLoans = history.filter((h) => h.status === "Issued");
  const overdueLoans = activeLoans.filter((h) => Number(h.overdueDays) > 0);
  const accruingFines = overdueLoans.reduce((s, h) => s + Number(h.overdueDays) * fineRate, 0);

  return {
    ...mapMemberRow(rows[0]),
    activeLoansCount: activeLoans.length,
    overdueLoansCount: overdueLoans.length,
    pendingFines: Number(unpaidRow.total) + accruingFines,
    history
  };
}

function validateMemberPayload(body) {
  const fullName = String(body.fullName || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const phone = String(body.phone || "").trim();
  const address = String(body.address || "").trim();
  const status = body.status === "Inactive" ? "Inactive" : "Active";

  if (!fullName || fullName.length < 2) throw new AppError("Full name is required.", 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError("Valid email address is required.", 400);
  if (!phone || phone.length < 7) throw new AppError("Valid phone number is required.", 400);
  if (!address) throw new AppError("Address is required.", 400);

  return { fullName, email, phone, address, status };
}

async function createMember(body) {
  const data = validateMemberPayload(body);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [dup] = await conn.query("SELECT member_id FROM members WHERE email = ?", [data.email]);
    if (dup.length > 0) throw new AppError("A member with this email is already registered.", 409);

    const yearPrefix = `MEM-${new Date().getFullYear()}-`;
    const memberId = await nextPrefixedId(conn, "members", "member_id", yearPrefix, 3);
    const regDate = body.registrationDate || todayISO();

    await conn.query(
      `INSERT INTO members (member_id, full_name, email, phone, address, registration_date, membership_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [memberId, data.fullName, data.email, data.phone, data.address, regDate, data.status]
    );
    await logActivity(conn, "member", "Member Registered", `Registered ${data.fullName} (${memberId})`);
    await conn.commit();
    return await getMemberById(memberId);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function updateMember(memberId, body) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existingRows] = await conn.query("SELECT * FROM members WHERE member_id = ? FOR UPDATE", [memberId]);
    if (existingRows.length === 0) throw new AppError("Member not found.", 404);

    // Support partial status-only toggle or full update
    const current = existingRows[0];
    const merged = {
      fullName: body.fullName !== undefined ? body.fullName : current.full_name,
      email: body.email !== undefined ? body.email : current.email,
      phone: body.phone !== undefined ? body.phone : current.phone,
      address: body.address !== undefined ? body.address : current.address,
      status: body.status !== undefined ? body.status : current.membership_status
    };

    const data = validateMemberPayload(merged);
    const [dup] = await conn.query(
      "SELECT member_id FROM members WHERE email = ? AND member_id <> ?",
      [data.email, memberId]
    );
    if (dup.length > 0) throw new AppError("Another member is already registered with this email.", 409);

    await conn.query(
      `UPDATE members SET full_name = ?, email = ?, phone = ?, address = ?, membership_status = ?
       WHERE member_id = ?`,
      [data.fullName, data.email, data.phone, data.address, data.status, memberId]
    );

    if (body.status && body.fullName === undefined) {
      await logActivity(conn, "member", "Membership Status Changed", `${data.fullName} set to ${data.status}`);
    } else {
      await logActivity(conn, "member", "Member Updated", `Updated profile for ${data.fullName}`);
    }

    await conn.commit();
    return await getMemberById(memberId);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function deleteMember(memberId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existingRows] = await conn.query("SELECT full_name FROM members WHERE member_id = ? FOR UPDATE", [memberId]);
    if (existingRows.length === 0) throw new AppError("Member not found.", 404);

    const [[activeRow]] = await conn.query(
      "SELECT COUNT(*) AS cnt FROM book_issues WHERE member_id = ? AND issue_status = 'Issued'",
      [memberId]
    );
    if (Number(activeRow.cnt) > 0) {
      throw new AppError(
        `Cannot delete member with ${activeRow.cnt} active issued book(s). Return books first or deactivate member.`,
        409
      );
    }

    const [[anyHistory]] = await conn.query(
      "SELECT COUNT(*) AS cnt FROM book_issues WHERE member_id = ?",
      [memberId]
    );
    if (Number(anyHistory.cnt) > 0) {
      await conn.query("UPDATE members SET membership_status = 'Inactive' WHERE member_id = ?", [memberId]);
      await logActivity(conn, "member", "Member Deactivated", `${existingRows[0].full_name} deactivated (historical transactions preserved)`);
      await conn.commit();
      return { deactivated: true };
    }

    await conn.query("DELETE FROM members WHERE member_id = ?", [memberId]);
    await logActivity(conn, "member", "Member Removed", `Removed member ${existingRows[0].full_name} (${memberId})`);
    await conn.commit();
    return { deactivated: false };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  listMembers,
  getMemberById,
  createMember,
  updateMember,
  deleteMember
};
