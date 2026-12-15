const { pool } = require("../config/db");

function getLastSixMonthBuckets() {
  const buckets = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
    buckets.push({ key, label });
  }
  return buckets;
}

async function getDashboardData() {
  const [[settingsRow]] = await pool.query("SELECT * FROM settings WHERE setting_id = 1");
  const fineRate = Number(settingsRow ? settingsRow.fine_per_day : 10);
  const lowThreshold = Number(settingsRow ? settingsRow.low_stock_threshold : 2);

  const [[bookAgg]] = await pool.query(
    `SELECT COUNT(*) AS totalTitles,
            COALESCE(SUM(total_copies), 0) AS totalBooks,
            COALESCE(SUM(available_copies), 0) AS availableBooks
     FROM books
     WHERE is_archived = 0`
  );

  const [[issueAgg]] = await pool.query(
    `SELECT COUNT(CASE WHEN issue_status = 'Issued' THEN 1 END) AS issuedBooks,
            COUNT(CASE WHEN issue_status = 'Issued' AND due_date < CURDATE() THEN 1 END) AS overdueBooks
     FROM book_issues`
  );

  const [[memberAgg]] = await pool.query(
    `SELECT COUNT(*) AS totalMembers,
            COUNT(CASE WHEN membership_status = 'Active' THEN 1 END) AS activeMembers
     FROM members`
  );

  const [[fineAgg]] = await pool.query(
    `SELECT COALESCE(SUM(CASE WHEN payment_status = 'Paid' THEN fine_amount ELSE 0 END), 0) AS collectedFines,
            COALESCE(SUM(CASE WHEN payment_status = 'Unpaid' THEN fine_amount ELSE 0 END), 0) AS unpaidFinalized
     FROM fines`
  );

  const [overdueAlertsRaw] = await pool.query(
    `SELECT bi.issue_id AS id, bi.due_date AS dueDate,
            b.book_id AS bookId, b.title AS bookTitle,
            m.member_id AS memberId, m.full_name AS memberName,
            DATEDIFF(CURDATE(), bi.due_date) AS overdueDays
     FROM book_issues bi
     JOIN books b ON b.book_id = bi.book_id
     JOIN members m ON m.member_id = bi.member_id
     WHERE bi.issue_status = 'Issued' AND bi.due_date < CURDATE()
     ORDER BY bi.due_date ASC`
  );

  const overdueAlerts = overdueAlertsRaw.map((r) => {
    const days = Math.max(0, Number(r.overdueDays));
    return {
      ...r,
      overdueDays: days,
      estimatedFine: days * fineRate
    };
  });

  const accruingAmount = overdueAlerts.reduce((sum, item) => sum + item.estimatedFine, 0);

  const [lowStockBooks] = await pool.query(
    `SELECT book_id AS id, title, isbn, total_copies AS totalCopies, available_copies AS availableCopies
     FROM books
     WHERE is_archived = 0 AND available_copies <= ?
     ORDER BY available_copies ASC, title ASC`,
    [lowThreshold]
  );

  const [recentBooks] = await pool.query(
    `SELECT book_id AS id, title, author, publication_year AS year, cover_image AS cover,
            total_copies AS totalCopies, available_copies AS availableCopies, created_at AS createdAt
     FROM books
     WHERE is_archived = 0
     ORDER BY created_at DESC, book_id DESC
     LIMIT 4`
  );

  const [recentActivities] = await pool.query(
    `SELECT log_id AS id, activity_type AS type, title, detail, created_at AS timestamp
     FROM activity_logs
     ORDER BY log_id DESC
     LIMIT 8`
  );

  const [monthlyIssueRows] = await pool.query(
    `SELECT DATE_FORMAT(issue_date, '%Y-%m') AS ym, COUNT(*) AS cnt
     FROM book_issues
     WHERE issue_date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
     GROUP BY ym`
  );

  const [monthlyReturnRows] = await pool.query(
    `SELECT DATE_FORMAT(return_date, '%Y-%m') AS ym, COUNT(*) AS cnt
     FROM book_returns
     WHERE return_date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
     GROUP BY ym`
  );

  const issueMap = new Map(monthlyIssueRows.map((r) => [r.ym, Number(r.cnt)]));
  const returnMap = new Map(monthlyReturnRows.map((r) => [r.ym, Number(r.cnt)]));
  const buckets = getLastSixMonthBuckets();

  const monthlyIssues = buckets.map((b) => ({ ...b, count: issueMap.get(b.key) || 0 }));
  const monthlyReturns = buckets.map((b) => ({ ...b, count: returnMap.get(b.key) || 0 }));

  return {
    stats: {
      totalTitles: Number(bookAgg.totalTitles),
      totalBooks: Number(bookAgg.totalBooks),
      availableBooks: Number(bookAgg.availableBooks),
      issuedBooks: Number(issueAgg.issuedBooks),
      overdueBooks: Number(issueAgg.overdueBooks),
      totalMembers: Number(memberAgg.totalMembers),
      activeMembers: Number(memberAgg.activeMembers),
      collectedFines: Number(fineAgg.collectedFines),
      unpaidFinalized: Number(fineAgg.unpaidFinalized),
      accruingAmount,
      outstandingFines: Number(fineAgg.unpaidFinalized) + accruingAmount
    },
    monthlyIssues,
    monthlyReturns,
    overdueAlerts,
    lowStockBooks,
    recentBooks,
    recentActivities
  };
}

module.exports = { getDashboardData };
