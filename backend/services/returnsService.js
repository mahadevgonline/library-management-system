const { pool } = require("../config/db");
const { AppError } = require("../utils/errors");
const { nextPrefixedId, todayISO, diffDaysISO } = require("../utils/idGenerator");
const { logActivity } = require("../utils/activityLogger");

async function listReturns() {
  const [rows] = await pool.query(
    `SELECT br.return_id AS returnId, br.issue_id AS issueId, br.return_date AS returnDate,
            br.overdue_days AS overdueDays, br.fine_amount AS fineAmount,
            bi.member_id AS memberId, m.full_name AS memberName,
            bi.book_id AS bookId, b.title AS bookTitle,
            bi.issue_date AS issueDate, bi.due_date AS dueDate,
            f.fine_id AS fineId, f.payment_status AS fineStatus
     FROM book_returns br
     JOIN book_issues bi ON bi.issue_id = br.issue_id
     JOIN books b ON b.book_id = bi.book_id
     JOIN members m ON m.member_id = bi.member_id
     LEFT JOIN fines f ON f.issue_id = br.issue_id
     ORDER BY br.return_date DESC, br.return_id DESC`
  );

  return rows.map((r) => ({
    ...r,
    overdueDays: Number(r.overdueDays || 0),
    fineAmount: Number(r.fineAmount || 0)
  }));
}

async function processReturn(body) {
  const issueId = String(body.issueId || body.transactionId || "").trim();
  const returnDate = String(body.returnDate || todayISO()).trim();
  const markFinePaid = Boolean(body.markFinePaid);
  const paymentMethod = ["Cash", "UPI", "Card"].includes(body.paymentMethod) ? body.paymentMethod : "Cash";

  if (!issueId) throw new AppError("issueId is required.", 400);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [issueRows] = await conn.query(
      `SELECT bi.*, b.title AS book_title, b.total_copies, b.available_copies, m.full_name AS member_name
       FROM book_issues bi
       JOIN books b ON b.book_id = bi.book_id
       JOIN members m ON m.member_id = bi.member_id
       WHERE bi.issue_id = ? FOR UPDATE`,
      [issueId]
    );
    if (issueRows.length === 0) throw new AppError("Issue transaction not found.", 404);

    const issue = issueRows[0];
    if (issue.issue_status === "Returned") {
      throw new AppError("This issue transaction has already been returned.", 409);
    }
    if (returnDate < issue.issue_date) {
      throw new AppError("Return date cannot be earlier than the issue date.", 400);
    }

    const [[settingsRow]] = await conn.query("SELECT fine_per_day FROM settings WHERE setting_id = 1");
    const fineRate = Number(settingsRow ? settingsRow.fine_per_day : 10);

    const overdueDays = Math.max(0, diffDaysISO(returnDate, issue.due_date));
    const fineAmount = overdueDays * fineRate;

    const yearPrefix = `RET-${new Date().getFullYear()}-`;
    const returnId = await nextPrefixedId(conn, "book_returns", "return_id", yearPrefix, 3);

    await conn.query(
      "INSERT INTO book_returns (return_id, issue_id, return_date, overdue_days, fine_amount) VALUES (?, ?, ?, ?, ?)",
      [returnId, issueId, returnDate, overdueDays, fineAmount]
    );

    await conn.query("UPDATE book_issues SET issue_status = 'Returned' WHERE issue_id = ?", [issueId]);

    await conn.query(
      "UPDATE books SET available_copies = LEAST(total_copies, available_copies + 1) WHERE book_id = ?",
      [issue.book_id]
    );

    let createdFine = null;
    if (fineAmount > 0) {
      const finePrefix = `FIN-${new Date().getFullYear()}-`;
      const fineId = await nextPrefixedId(conn, "fines", "fine_id", finePrefix, 3);
      const status = markFinePaid ? "Paid" : "Unpaid";
      const notes = `${overdueDays} day(s) overdue at ₹${fineRate}/day`;

      await conn.query(
        `INSERT INTO fines (fine_id, member_id, issue_id, overdue_days, fine_amount, payment_status, notes, created_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [fineId, issue.member_id, issueId, overdueDays, fineAmount, status, notes, returnDate]
      );

      if (markFinePaid) {
        const payPrefix = `PAY-${new Date().getFullYear()}-`;
        const paymentId = await nextPrefixedId(conn, "fine_payments", "payment_id", payPrefix, 3);
        await conn.query(
          `INSERT INTO fine_payments (payment_id, fine_id, member_id, paid_amount, payment_method, payment_date)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [paymentId, fineId, issue.member_id, fineAmount, paymentMethod, returnDate]
        );
      }

      createdFine = {
        id: fineId,
        transactionId: issueId,
        memberId: issue.member_id,
        overdueDays,
        amount: fineAmount,
        status
      };

      await logActivity(
        conn,
        "fine",
        markFinePaid ? "Fine Paid on Return" : "Overdue Fine Generated",
        `₹${fineAmount} for ${issue.member_name} (${issueId})`
      );
    }

    await logActivity(
      conn,
      "return",
      "Book Returned",
      `'${issue.book_title}' returned by ${issue.member_name} (${issueId})`
    );

    await conn.commit();

    return {
      returnId,
      issueId,
      returnDate,
      overdueDays,
      fineAmount,
      fine: createdFine
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  listReturns,
  processReturn
};
