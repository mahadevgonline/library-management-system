const { pool } = require("../config/db");

function filterByDate(dateStr, from, to) {
  if (!dateStr) return true;
  if (from && dateStr < from) return false;
  if (to && dateStr > to) return false;
  return true;
}

async function generateReport(query = {}) {
  const { type = "inventory", categoryId = "", from = "", to = "", search = "" } = query;
  const q = search.trim().toLowerCase();

  const [[settingsRow]] = await pool.query("SELECT fine_per_day FROM settings WHERE setting_id = 1");
  const fineRate = Number(settingsRow ? settingsRow.fine_per_day : 10);

  if (type === "inventory" || type === "available") {
    const conds = ["b.is_archived = 0"];
    const params = [];
    if (categoryId) { conds.push("b.category_id = ?"); params.push(categoryId); }
    if (type === "available") conds.push("b.available_copies > 0");
    if (from) { conds.push("b.created_at >= ?"); params.push(from); }
    if (to) { conds.push("b.created_at <= ?"); params.push(to); }
    if (q) {
      conds.push("(LOWER(b.title) LIKE ? OR LOWER(b.author) LIKE ? OR LOWER(b.isbn) LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }

    const [rows] = await pool.query(
      `SELECT b.*, c.name AS category_name
       FROM books b
       LEFT JOIN categories c ON c.category_id = b.category_id
       WHERE ${conds.join(" AND ")}
       ORDER BY b.title ASC`,
      params
    );

    return {
      title: type === "available" ? "Available Books Report" : "Book Inventory Report",
      headers: ["Book ID", "ISBN", "Title", "Author", "Category", "Publisher", "Year", "Total Copies", "Available"],
      rows: rows.map((b) => [
        b.book_id, b.isbn, b.title, b.author, b.category_name || "Uncategorized",
        b.publisher, b.publication_year, b.total_copies, b.available_copies
      ])
    };
  }

  if (type === "members") {
    const conds = ["1=1"];
    const params = [];
    if (from) { conds.push("m.registration_date >= ?"); params.push(from); }
    if (to) { conds.push("m.registration_date <= ?"); params.push(to); }
    if (q) {
      conds.push("(LOWER(m.full_name) LIKE ? OR LOWER(m.email) LIKE ? OR LOWER(m.member_id) LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }

    const [rows] = await pool.query(
      `SELECT m.*, COUNT(CASE WHEN bi.issue_status = 'Issued' THEN 1 END) AS active_loans
       FROM members m
       LEFT JOIN book_issues bi ON bi.member_id = m.member_id
       WHERE ${conds.join(" AND ")}
       GROUP BY m.member_id
       ORDER BY m.registration_date DESC`,
      params
    );

    return {
      title: "Library Member Report",
      headers: ["Member ID", "Full Name", "Email", "Phone", "Registered Date", "Status", "Active Loans"],
      rows: rows.map((m) => [
        m.member_id, m.full_name, m.email, m.phone, m.registration_date, m.membership_status, Number(m.active_loans)
      ])
    };
  }

  if (type === "issued" || type === "overdue") {
    const conds = ["bi.issue_status = 'Issued'"];
    const params = [];
    if (type === "overdue") conds.push("bi.due_date < CURDATE()");
    if (categoryId) { conds.push("b.category_id = ?"); params.push(categoryId); }
    if (from) { conds.push("bi.issue_date >= ?"); params.push(from); }
    if (to) { conds.push("bi.issue_date <= ?"); params.push(to); }
    if (q) {
      conds.push("(LOWER(b.title) LIKE ? OR LOWER(m.full_name) LIKE ? OR LOWER(bi.issue_id) LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }

    const [rows] = await pool.query(
      `SELECT bi.*, b.title AS book_title, c.name AS category_name, m.full_name AS member_name,
              GREATEST(DATEDIFF(CURDATE(), bi.due_date), 0) AS overdue_days
       FROM book_issues bi
       JOIN books b ON b.book_id = bi.book_id
       LEFT JOIN categories c ON c.category_id = b.category_id
       JOIN members m ON m.member_id = bi.member_id
       WHERE ${conds.join(" AND ")}
       ORDER BY bi.due_date ASC`,
      params
    );

    return {
      title: type === "overdue" ? "Overdue Books Report" : "Currently Issued Books Report",
      headers: ["Issue ID", "Book Title", "Category", "Member Name", "Issue Date", "Due Date", "Overdue Days", "Est. Fine (₹)"],
      rows: rows.map((r) => {
        const days = Number(r.overdue_days);
        return [
          r.issue_id, r.book_title, r.category_name || "—", r.member_name,
          r.issue_date, r.due_date, days, days * fineRate
        ];
      })
    };
  }

  if (type === "fines") {
    const [finalized] = await pool.query(
      `SELECT f.fine_id AS id, f.issue_id, m.full_name AS member_name, b.title AS book_title,
              b.category_id, f.overdue_days, f.fine_amount, f.payment_status AS status,
              f.created_date, fp.payment_date, fp.payment_method
       FROM fines f
       JOIN members m ON m.member_id = f.member_id
       JOIN book_issues bi ON bi.issue_id = f.issue_id
       JOIN books b ON b.book_id = bi.book_id
       LEFT JOIN fine_payments fp ON fp.fine_id = f.fine_id`
    );

    const [overdue] = await pool.query(
      `SELECT CONCAT('ACCR-', bi.issue_id) AS id, bi.issue_id, m.full_name AS member_name,
              b.title AS book_title, b.category_id,
              DATEDIFF(CURDATE(), bi.due_date) AS overdue_days,
              bi.due_date AS created_date
       FROM book_issues bi
       JOIN members m ON m.member_id = bi.member_id
       JOIN books b ON b.book_id = bi.book_id
       WHERE bi.issue_status = 'Issued' AND bi.due_date < CURDATE()`
    );

    const combined = [
      ...finalized.map((r) => ({
        ...r,
        amount: Number(r.fine_amount),
        overdueDays: Number(r.overdue_days)
      })),
      ...overdue.map((r) => ({
        id: r.id,
        issue_id: r.issue_id,
        member_name: r.member_name,
        book_title: r.book_title,
        category_id: r.category_id,
        overdueDays: Number(r.overdue_days),
        amount: Number(r.overdue_days) * fineRate,
        status: "Accruing",
        created_date: r.created_date,
        payment_date: null,
        payment_method: null
      }))
    ].filter((r) => {
      if (categoryId && r.category_id !== categoryId) return false;
      if (!filterByDate(r.created_date, from, to)) return false;
      if (q && !r.member_name.toLowerCase().includes(q) && !r.book_title.toLowerCase().includes(q)) return false;
      return true;
    });

    return {
      title: "Fine Collection & Outstanding Report",
      headers: ["Reference ID", "Issue ID", "Member", "Book", "Overdue Days", "Amount (₹)", "Status", "Paid Date", "Method"],
      rows: combined.map((r) => [
        r.id, r.issue_id, r.member_name, r.book_title, r.overdueDays,
        r.amount, r.status, r.payment_date || "—", r.payment_method || "—"
      ])
    };
  }

  // issue_history, return_history, or combined history
  const conds = ["1=1"];
  const params = [];
  if (type === "return_history") conds.push("bi.issue_status = 'Returned'");
  if (categoryId) { conds.push("b.category_id = ?"); params.push(categoryId); }
  if (from) { conds.push("bi.issue_date >= ?"); params.push(from); }
  if (to) { conds.push("bi.issue_date <= ?"); params.push(to); }
  if (q) {
    conds.push("(LOWER(b.title) LIKE ? OR LOWER(m.full_name) LIKE ? OR LOWER(bi.issue_id) LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const [rows] = await pool.query(
    `SELECT bi.*, b.title AS book_title, c.name AS category_name, m.full_name AS member_name,
            br.return_date,
            (bi.issue_status = 'Issued' AND bi.due_date < CURDATE()) AS is_overdue
     FROM book_issues bi
     JOIN books b ON b.book_id = bi.book_id
     LEFT JOIN categories c ON c.category_id = b.category_id
     JOIN members m ON m.member_id = bi.member_id
     LEFT JOIN book_returns br ON br.issue_id = bi.issue_id
     WHERE ${conds.join(" AND ")}
     ORDER BY bi.issue_date DESC, bi.issue_id DESC`,
    params
  );

  const titleMap = {
    issue_history: "Book Issue History Report",
    return_history: "Book Return History Report",
    history: "Issue & Return History Report"
  };

  return {
    title: titleMap[type] || "Issue & Return History Report",
    headers: ["Issue ID", "Book Title", "Category", "Member", "Issue Date", "Due Date", "Return Date", "Status"],
    rows: rows.map((r) => [
      r.issue_id,
      r.book_title,
      r.category_name || "—",
      r.member_name,
      r.issue_date,
      r.due_date,
      r.return_date || "—",
      r.is_overdue ? "Overdue" : r.issue_status
    ])
  };
}

function toCSV(dataset) {
  const esc = (val) => {
    const s = String(val ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    dataset.headers.map(esc).join(","),
    ...dataset.rows.map((r) => r.map(esc).join(","))
  ].join("\n");
}

module.exports = { generateReport, toCSV };
