const { pool } = require("../config/db");
const { AppError } = require("../utils/errors");
const { nextPrefixedId, todayISO } = require("../utils/idGenerator");
const { logActivity } = require("../utils/activityLogger");

async function listFines(query = {}) {
  const { status = "", search = "" } = query;
  const [[settingsRow]] = await pool.query("SELECT fine_per_day FROM settings WHERE setting_id = 1");
  const fineRate = Number(settingsRow ? settingsRow.fine_per_day : 10);

  const [fineRows] = await pool.query(
    `SELECT f.*, m.full_name AS member_name, b.book_id, b.title AS book_title,
            fp.payment_id, fp.payment_method, fp.payment_date
     FROM fines f
     JOIN members m ON m.member_id = f.member_id
     JOIN book_issues bi ON bi.issue_id = f.issue_id
     JOIN books b ON b.book_id = bi.book_id
     LEFT JOIN fine_payments fp ON fp.fine_id = f.fine_id
     ORDER BY f.created_date DESC, f.fine_id DESC`
  );

  const finalized = fineRows.map((r) => ({
    id: r.fine_id,
    transactionId: r.issue_id,
    memberId: r.member_id,
    memberName: r.member_name,
    bookId: r.book_id,
    bookTitle: r.book_title,
    overdueDays: Number(r.overdue_days),
    amount: Number(r.fine_amount),
    status: r.payment_status,
    createdAt: r.created_date,
    paidAt: r.payment_date || null,
    paymentMethod: r.payment_method || null,
    paymentId: r.payment_id || null,
    notes: r.notes || ""
  }));

  const [overdueRows] = await pool.query(
    `SELECT bi.issue_id, bi.member_id, bi.book_id, bi.due_date,
            m.full_name AS member_name, b.title AS book_title,
            DATEDIFF(CURDATE(), bi.due_date) AS overdue_days
     FROM book_issues bi
     JOIN members m ON m.member_id = bi.member_id
     JOIN books b ON b.book_id = bi.book_id
     WHERE bi.issue_status = 'Issued' AND bi.due_date < CURDATE()
     ORDER BY bi.due_date ASC`
  );

  const accruing = overdueRows.map((r) => {
    const days = Math.max(0, Number(r.overdue_days));
    return {
      id: "ACCR-" + r.issue_id,
      transactionId: r.issue_id,
      memberId: r.member_id,
      memberName: r.member_name,
      bookId: r.book_id,
      bookTitle: r.book_title,
      overdueDays: days,
      amount: days * fineRate,
      status: "Accruing",
      dueDate: r.due_date,
      createdAt: r.due_date
    };
  });

  const collectedFines = finalized
    .filter((f) => f.status === "Paid")
    .reduce((sum, f) => sum + f.amount, 0);
  const unpaidFinalized = finalized
    .filter((f) => f.status === "Unpaid")
    .reduce((sum, f) => sum + f.amount, 0);
  const accruingAmount = accruing.reduce((sum, f) => sum + f.amount, 0);

  let items = [...finalized, ...accruing];
  if (status === "unpaid") {
    items = [...finalized.filter((f) => f.status === "Unpaid"), ...accruing];
  } else if (status === "paid") {
    items = finalized.filter((f) => f.status === "Paid");
  }

  if (search.trim()) {
    const q = search.trim().toLowerCase();
    items = items.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        r.transactionId.toLowerCase().includes(q) ||
        r.memberName.toLowerCase().includes(q) ||
        r.bookTitle.toLowerCase().includes(q)
    );
  }

  return {
    items,
    summary: {
      fineRate,
      collectedFines,
      unpaidFinalized,
      accruingAmount,
      outstandingFines: unpaidFinalized + accruingAmount
    }
  };
}

async function getFineById(fineId) {
  const [rows] = await pool.query(
    `SELECT f.*, m.full_name AS member_name, b.book_id, b.title AS book_title,
            fp.payment_id, fp.payment_method, fp.payment_date
     FROM fines f
     JOIN members m ON m.member_id = f.member_id
     JOIN book_issues bi ON bi.issue_id = f.issue_id
     JOIN books b ON b.book_id = bi.book_id
     LEFT JOIN fine_payments fp ON fp.fine_id = f.fine_id
     WHERE f.fine_id = ?`,
    [fineId]
  );
  if (rows.length === 0) throw new AppError("Fine record not found.", 404);
  const r = rows[0];
  return {
    id: r.fine_id,
    transactionId: r.issue_id,
    memberId: r.member_id,
    memberName: r.member_name,
    bookId: r.book_id,
    bookTitle: r.book_title,
    overdueDays: Number(r.overdue_days),
    amount: Number(r.fine_amount),
    status: r.payment_status,
    createdAt: r.created_date,
    paidAt: r.payment_date || null,
    paymentMethod: r.payment_method || null,
    paymentId: r.payment_id || null,
    notes: r.notes || ""
  };
}

async function recordFinePayment(body) {
  const fineId = String(body.fineId || "").trim();
  const paymentMethod = ["Cash", "UPI", "Card"].includes(body.paymentMethod) ? body.paymentMethod : "Cash";
  if (!fineId) throw new AppError("fineId is required.", 400);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT f.*, m.full_name AS member_name
       FROM fines f
       JOIN members m ON m.member_id = f.member_id
       WHERE f.fine_id = ? FOR UPDATE`,
      [fineId]
    );
    if (rows.length === 0) throw new AppError("Fine record not found.", 404);

    const fine = rows[0];
    if (fine.payment_status === "Paid") {
      throw new AppError("This fine has already been paid.", 409);
    }

    const paymentDate = todayISO();
    const payPrefix = `PAY-${new Date().getFullYear()}-`;
    const paymentId = await nextPrefixedId(conn, "fine_payments", "payment_id", payPrefix, 3);

    await conn.query(
      `INSERT INTO fine_payments (payment_id, fine_id, member_id, paid_amount, payment_method, payment_date)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [paymentId, fineId, fine.member_id, fine.fine_amount, paymentMethod, paymentDate]
    );

    await conn.query("UPDATE fines SET payment_status = 'Paid' WHERE fine_id = ?", [fineId]);

    await logActivity(
      conn,
      "fine",
      "Fine Payment Collected",
      `₹${Number(fine.fine_amount)} received from ${fine.member_name} via ${paymentMethod}`
    );

    await conn.commit();
    return await getFineById(fineId);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  listFines,
  getFineById,
  recordFinePayment
};
