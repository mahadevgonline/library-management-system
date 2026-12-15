const { pool } = require("../config/db");
const { AppError } = require("../utils/errors");
const { nextPrefixedId, todayISO, addDaysISO } = require("../utils/idGenerator");
const { logActivity } = require("../utils/activityLogger");

function mapIssueRow(r) {
  const overdueDays = r.issue_status === "Issued" ? Math.max(0, Number(r.overdue_days || 0)) : 0;
  return {
    id: r.issue_id,
    bookId: r.book_id,
    bookTitle: r.book_title,
    isbn: r.isbn,
    memberId: r.member_id,
    memberName: r.member_name,
    issueDate: r.issue_date,
    dueDate: r.due_date,
    returnDate: r.return_date || null,
    status: r.issue_status,
    overdueDays,
    isOverdue: r.issue_status === "Issued" && overdueDays > 0,
    remarks: r.remarks || ""
  };
}

async function listIssues(query = {}) {
  const { status = "", search = "", overdue = "", page, limit } = query;
  const conditions = [];
  const params = [];

  if (status) {
    conditions.push("bi.issue_status = ?");
    params.push(status);
  }

  if (overdue === "true") {
    conditions.push("bi.issue_status = 'Issued' AND bi.due_date < CURDATE()");
  } else if (overdue === "false") {
    conditions.push("bi.issue_status = 'Issued' AND bi.due_date >= CURDATE()");
  }

  if (search.trim()) {
    const like = `%${search.trim()}%`;
    conditions.push("(bi.issue_id LIKE ? OR bi.member_id LIKE ? OR b.title LIKE ? OR m.full_name LIKE ?)");
    params.push(like, like, like, like);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const sql = `
    SELECT bi.*, b.title AS book_title, b.isbn, m.full_name AS member_name,
           br.return_date,
           GREATEST(DATEDIFF(CURDATE(), bi.due_date), 0) AS overdue_days
    FROM book_issues bi
    JOIN books b ON b.book_id = bi.book_id
    JOIN members m ON m.member_id = bi.member_id
    LEFT JOIN book_returns br ON br.issue_id = bi.issue_id
    ${whereClause}
    ORDER BY bi.issue_date DESC, bi.issue_id DESC
  `;

  if (page && limit) {
    const pg = Math.max(1, parseInt(page, 10) || 1);
    const lim = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const offset = (pg - 1) * lim;
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM book_issues bi
       JOIN books b ON b.book_id = bi.book_id
       JOIN members m ON m.member_id = bi.member_id
       ${whereClause}`,
      params
    );
    const [rows] = await pool.query(`${sql} LIMIT ? OFFSET ?`, [...params, lim, offset]);
    return {
      items: rows.map(mapIssueRow),
      total: Number(countRow.total),
      page: pg,
      limit: lim
    };
  }

  const [rows] = await pool.query(sql, params);
  return {
    items: rows.map(mapIssueRow),
    total: rows.length
  };
}

async function getIssueById(issueId) {
  const [rows] = await pool.query(
    `SELECT bi.*, b.title AS book_title, b.isbn, m.full_name AS member_name,
            br.return_date,
            GREATEST(DATEDIFF(CURDATE(), bi.due_date), 0) AS overdue_days
     FROM book_issues bi
     JOIN books b ON b.book_id = bi.book_id
     JOIN members m ON m.member_id = bi.member_id
     LEFT JOIN book_returns br ON br.issue_id = bi.issue_id
     WHERE bi.issue_id = ?`,
    [issueId]
  );
  if (rows.length === 0) throw new AppError("Issue transaction not found.", 404);
  return mapIssueRow(rows[0]);
}

async function createIssue(body) {
  const memberId = String(body.memberId || "").trim();
  const bookId = String(body.bookId || "").trim();
  const remarks = String(body.remarks || "").trim();

  if (!memberId || !bookId) {
    throw new AppError("Both memberId and bookId are required.", 400);
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[settingsRow]] = await conn.query(
      "SELECT max_borrow_limit, default_borrow_days FROM settings WHERE setting_id = 1"
    );
    const maxLimit = Number(settingsRow ? settingsRow.max_borrow_limit : 4);
    const defaultDays = Number(settingsRow ? settingsRow.default_borrow_days : 14);

    const issueDate = body.issueDate ? String(body.issueDate).trim() : todayISO();
    const dueDate = body.dueDate ? String(body.dueDate).trim() : addDaysISO(issueDate, defaultDays);

    if (dueDate < issueDate) {
      throw new AppError("Due date must be on or after the issue date.", 400);
    }

    const [memberRows] = await conn.query(
      "SELECT member_id, full_name, membership_status FROM members WHERE member_id = ? FOR UPDATE",
      [memberId]
    );
    if (memberRows.length === 0) throw new AppError("Selected member not found.", 404);
    const member = memberRows[0];
    if (member.membership_status !== "Active") {
      throw new AppError(`${member.full_name} is currently Inactive and cannot borrow books.`, 400);
    }

    const [bookRows] = await conn.query(
      "SELECT book_id, title, available_copies, total_copies FROM books WHERE book_id = ? AND is_archived = 0 FOR UPDATE",
      [bookId]
    );
    if (bookRows.length === 0) throw new AppError("Selected book not found.", 404);
    const book = bookRows[0];
    if (Number(book.available_copies) <= 0) {
      throw new AppError(`'${book.title}' has 0 available copies.`, 409);
    }

    const [activeLoans] = await conn.query(
      "SELECT issue_id, book_id FROM book_issues WHERE member_id = ? AND issue_status = 'Issued' FOR UPDATE",
      [memberId]
    );
    if (activeLoans.length >= maxLimit) {
      throw new AppError(
        `${member.full_name} has reached the maximum borrowing limit (${maxLimit} books).`,
        409
      );
    }
    if (activeLoans.some((loan) => loan.book_id === bookId)) {
      throw new AppError(`${member.full_name} already has an active issue for '${book.title}'.`, 409);
    }

    const prefix = `ISS-${new Date().getFullYear()}-`;
    const issueId = await nextPrefixedId(conn, "book_issues", "issue_id", prefix, 3);

    await conn.query(
      `INSERT INTO book_issues (issue_id, member_id, book_id, issue_date, due_date, issue_status, remarks)
       VALUES (?, ?, ?, ?, ?, 'Issued', ?)`,
      [issueId, memberId, bookId, issueDate, dueDate, remarks]
    );

    await conn.query(
      "UPDATE books SET available_copies = available_copies - 1 WHERE book_id = ?",
      [bookId]
    );

    await logActivity(conn, "issue", "Book Issued", `'${book.title}' issued to ${member.full_name} (${issueId})`);
    await conn.commit();

    return await getIssueById(issueId);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  listIssues,
  getIssueById,
  createIssue
};
