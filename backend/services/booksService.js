const { pool } = require("../config/db");
const { AppError } = require("../utils/errors");
const { nextPrefixedId, todayISO } = require("../utils/idGenerator");
const { logActivity } = require("../utils/activityLogger");

function mapBookRow(r) {
  return {
    id: r.book_id,
    isbn: r.isbn,
    title: r.title,
    author: r.author,
    categoryId: r.category_id,
    categoryName: r.category_name || undefined,
    publisher: r.publisher,
    year: Number(r.publication_year),
    language: r.language,
    totalCopies: Number(r.total_copies),
    availableCopies: Number(r.available_copies),
    description: r.description || "",
    cover: r.cover_image,
    isArchived: Boolean(r.is_archived),
    createdAt: r.created_at
  };
}

async function listBooks(query = {}) {
  const { search = "", categoryId = "", availability = "", sort = "newest", page, limit } = query;
  const [[settingsRow]] = await pool.query("SELECT low_stock_threshold FROM settings WHERE setting_id = 1");
  const threshold = Number(settingsRow ? settingsRow.low_stock_threshold : 2);

  const conditions = ["b.is_archived = 0"];
  const params = [];

  if (search.trim()) {
    const like = `%${search.trim()}%`;
    conditions.push("(b.title LIKE ? OR b.author LIKE ? OR b.isbn LIKE ? OR b.book_id LIKE ?)");
    params.push(like, like, like, like);
  }

  if (categoryId) {
    conditions.push("b.category_id = ?");
    params.push(categoryId);
  }

  if (availability === "available") {
    conditions.push("b.available_copies > 0");
  } else if (availability === "low") {
    conditions.push("b.available_copies > 0 AND b.available_copies <= ?");
    params.push(threshold);
  } else if (availability === "unavailable") {
    conditions.push("b.available_copies = 0");
  }

  const sortMap = {
    newest: "b.created_at DESC, b.book_id DESC",
    title_asc: "b.title ASC",
    title_desc: "b.title DESC",
    author_asc: "b.author ASC",
    available_desc: "b.available_copies DESC, b.title ASC",
    year_desc: "b.publication_year DESC, b.title ASC"
  };
  const orderBy = sortMap[sort] || sortMap.newest;
  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  if (page && limit) {
    const pg = Math.max(1, parseInt(page, 10) || 1);
    const lim = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const offset = (pg - 1) * lim;

    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM books b ${whereClause}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT b.*, c.name AS category_name
       FROM books b
       LEFT JOIN categories c ON c.category_id = b.category_id
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, lim, offset]
    );
    return {
      items: rows.map(mapBookRow),
      total: Number(countRow.total),
      page: pg,
      limit: lim
    };
  }

  const [rows] = await pool.query(
    `SELECT b.*, c.name AS category_name
     FROM books b
     LEFT JOIN categories c ON c.category_id = b.category_id
     ${whereClause}
     ORDER BY ${orderBy}`,
    params
  );

  return {
    items: rows.map(mapBookRow),
    total: rows.length
  };
}

async function getBookById(bookId) {
  const [rows] = await pool.query(
    `SELECT b.*, c.name AS category_name
     FROM books b
     LEFT JOIN categories c ON c.category_id = b.category_id
     WHERE b.book_id = ? AND b.is_archived = 0`,
    [bookId]
  );
  if (rows.length === 0) {
    throw new AppError("Book not found.", 404);
  }

  const [activeIssues] = await pool.query(
    `SELECT bi.issue_id AS id, bi.member_id AS memberId, m.full_name AS memberName,
            bi.issue_date AS issueDate, bi.due_date AS dueDate,
            GREATEST(DATEDIFF(CURDATE(), bi.due_date), 0) AS overdueDays
     FROM book_issues bi
     JOIN members m ON m.member_id = bi.member_id
     WHERE bi.book_id = ? AND bi.issue_status = 'Issued'
     ORDER BY bi.due_date ASC`,
    [bookId]
  );

  return {
    ...mapBookRow(rows[0]),
    activeBorrowers: activeIssues
  };
}

function validateBookPayload(body) {
  const title = String(body.title || "").trim();
  const isbn = String(body.isbn || "").trim();
  const author = String(body.author || "").trim();
  const categoryId = String(body.categoryId || "").trim();
  const publisher = String(body.publisher || "").trim();
  const year = parseInt(body.year, 10);
  const language = String(body.language || "English").trim();
  const totalCopies = parseInt(body.totalCopies, 10);
  const description = String(body.description || "").trim();
  const cover = String(body.cover || "assets/images/cover-cs.svg").trim();

  if (!title) throw new AppError("Book title is required.", 400);
  if (!isbn) throw new AppError("ISBN is required.", 400);
  if (!author) throw new AppError("Author is required.", 400);
  if (!categoryId) throw new AppError("Category is required.", 400);
  if (!publisher) throw new AppError("Publisher is required.", 400);
  if (!year || year < 1800 || year > 2100) throw new AppError("Please enter a valid publication year.", 400);
  if (!totalCopies || totalCopies < 1) throw new AppError("Total copies must be at least 1.", 400);

  return { title, isbn, author, categoryId, publisher, year, language, totalCopies, description, cover };
}

async function createBook(body) {
  const data = validateBookPayload(body);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [catRows] = await conn.query("SELECT category_id FROM categories WHERE category_id = ?", [data.categoryId]);
    if (catRows.length === 0) throw new AppError("Selected category does not exist.", 400);

    const [dupIsbn] = await conn.query("SELECT book_id FROM books WHERE isbn = ?", [data.isbn]);
    if (dupIsbn.length > 0) throw new AppError("A book with this ISBN already exists.", 409);

    const bookId = await nextPrefixedId(conn, "books", "book_id", "BK-", 4);
    const createdAt = todayISO();

    await conn.query(
      `INSERT INTO books
       (book_id, isbn, title, author, category_id, publisher, publication_year, language,
        total_copies, available_copies, description, cover_image, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bookId, data.isbn, data.title, data.author, data.categoryId,
        data.publisher, data.year, data.language, data.totalCopies,
        data.totalCopies, data.description, data.cover, createdAt
      ]
    );

    await logActivity(conn, "book", "Book Added", `Added '${data.title}' (${data.totalCopies} copies)`);
    await conn.commit();
    return await getBookById(bookId);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function updateBook(bookId, body) {
  const data = validateBookPayload(body);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existingRows] = await conn.query(
      "SELECT book_id, total_copies, available_copies FROM books WHERE book_id = ? AND is_archived = 0 FOR UPDATE",
      [bookId]
    );
    if (existingRows.length === 0) throw new AppError("Book not found.", 404);

    const [catRows] = await conn.query("SELECT category_id FROM categories WHERE category_id = ?", [data.categoryId]);
    if (catRows.length === 0) throw new AppError("Selected category does not exist.", 400);

    const [dupIsbn] = await conn.query("SELECT book_id FROM books WHERE isbn = ? AND book_id <> ?", [data.isbn, bookId]);
    if (dupIsbn.length > 0) throw new AppError("Another book already uses this ISBN.", 409);

    const [[issuedCountRow]] = await conn.query(
      "SELECT COUNT(*) AS cnt FROM book_issues WHERE book_id = ? AND issue_status = 'Issued'",
      [bookId]
    );
    const activeIssued = Number(issuedCountRow.cnt);

    if (data.totalCopies < activeIssued) {
      throw new AppError(
        `Total copies cannot be less than currently issued copies (${activeIssued}).`,
        400
      );
    }

    const availableCopies = data.totalCopies - activeIssued;
    await conn.query(
      `UPDATE books
       SET isbn = ?, title = ?, author = ?, category_id = ?, publisher = ?,
           publication_year = ?, language = ?, total_copies = ?, available_copies = ?,
           description = ?, cover_image = ?
       WHERE book_id = ?`,
      [
        data.isbn, data.title, data.author, data.categoryId, data.publisher,
        data.year, data.language, data.totalCopies, availableCopies,
        data.description, data.cover, bookId
      ]
    );

    await logActivity(conn, "book", "Book Updated", `Updated details for '${data.title}' (${bookId})`);
    await conn.commit();
    return await getBookById(bookId);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function deleteBook(bookId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [bookRows] = await conn.query(
      "SELECT book_id, title FROM books WHERE book_id = ? AND is_archived = 0 FOR UPDATE",
      [bookId]
    );
    if (bookRows.length === 0) throw new AppError("Book not found.", 404);

    const [[activeRow]] = await conn.query(
      "SELECT COUNT(*) AS cnt FROM book_issues WHERE book_id = ? AND issue_status = 'Issued'",
      [bookId]
    );
    if (Number(activeRow.cnt) > 0) {
      throw new AppError(
        `Cannot delete this book because ${activeRow.cnt} copy/copies are currently issued.`,
        409
      );
    }

    const [[historyRow]] = await conn.query(
      "SELECT COUNT(*) AS cnt FROM book_issues WHERE book_id = ?",
      [bookId]
    );

    if (Number(historyRow.cnt) > 0) {
      // Safe archive when historical issue records exist to preserve referential integrity
      await conn.query("UPDATE books SET is_archived = 1 WHERE book_id = ?", [bookId]);
      await logActivity(conn, "book", "Book Archived", `Archived '${bookRows[0].title}' (${bookId}) with historical records preserved`);
    } else {
      await conn.query("DELETE FROM books WHERE book_id = ?", [bookId]);
      await logActivity(conn, "book", "Book Deleted", `Removed '${bookRows[0].title}' (${bookId}) from catalog`);
    }

    await conn.commit();
    return { archived: Number(historyRow.cnt) > 0 };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  listBooks,
  getBookById,
  createBook,
  updateBook,
  deleteBook
};
