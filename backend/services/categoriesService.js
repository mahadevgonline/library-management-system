const { pool } = require("../config/db");
const { AppError } = require("../utils/errors");
const { nextPrefixedId, todayISO } = require("../utils/idGenerator");
const { logActivity } = require("../utils/activityLogger");

function mapCategoryRow(r) {
  return {
    id: r.category_id,
    name: r.name,
    description: r.description || "",
    color: r.accent_color || "#2563eb",
    createdAt: r.created_at,
    bookCount: Number(r.book_count || 0),
    totalCopies: Number(r.total_copies || 0),
    availableCopies: Number(r.available_copies || 0)
  };
}

async function listCategories() {
  const [rows] = await pool.query(
    `SELECT c.*,
            COUNT(b.book_id) AS book_count,
            COALESCE(SUM(b.total_copies), 0) AS total_copies,
            COALESCE(SUM(b.available_copies), 0) AS available_copies
     FROM categories c
     LEFT JOIN books b ON b.category_id = c.category_id AND b.is_archived = 0
     GROUP BY c.category_id
     ORDER BY c.category_id ASC`
  );
  return rows.map(mapCategoryRow);
}

async function getCategoryBooks(catId) {
  const [catRows] = await pool.query("SELECT * FROM categories WHERE category_id = ?", [catId]);
  if (catRows.length === 0) throw new AppError("Category not found.", 404);

  const [books] = await pool.query(
    `SELECT book_id AS id, isbn, title, author, total_copies AS totalCopies, available_copies AS availableCopies
     FROM books
     WHERE category_id = ? AND is_archived = 0
     ORDER BY title ASC`,
    [catId]
  );

  return {
    category: mapCategoryRow(catRows[0]),
    books
  };
}

async function createCategory(body) {
  const name = String(body.name || "").trim();
  const description = String(body.description || "").trim();
  const color = String(body.color || "#2563eb").trim();
  if (!name) throw new AppError("Category name is required.", 400);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [dup] = await conn.query("SELECT category_id FROM categories WHERE LOWER(name) = LOWER(?)", [name]);
    if (dup.length > 0) throw new AppError("A category with this name already exists.", 409);

    const categoryId = await nextPrefixedId(conn, "categories", "category_id", "CAT-", 2);
    const createdAt = todayISO();

    await conn.query(
      "INSERT INTO categories (category_id, name, description, accent_color, created_at) VALUES (?, ?, ?, ?, ?)",
      [categoryId, name, description, color, createdAt]
    );
    await logActivity(conn, "category", "Category Created", `Created category '${name}'`);
    await conn.commit();

    const all = await listCategories();
    return all.find((c) => c.id === categoryId);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function updateCategory(catId, body) {
  const name = String(body.name || "").trim();
  const description = String(body.description || "").trim();
  const color = String(body.color || "#2563eb").trim();
  if (!name) throw new AppError("Category name is required.", 400);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.query("SELECT category_id FROM categories WHERE category_id = ?", [catId]);
    if (existing.length === 0) throw new AppError("Category not found.", 404);

    const [dup] = await conn.query(
      "SELECT category_id FROM categories WHERE LOWER(name) = LOWER(?) AND category_id <> ?",
      [name, catId]
    );
    if (dup.length > 0) throw new AppError("Another category already uses this name.", 409);

    await conn.query(
      "UPDATE categories SET name = ?, description = ?, accent_color = ? WHERE category_id = ?",
      [name, description, color, catId]
    );
    await logActivity(conn, "category", "Category Updated", `Updated category '${name}'`);
    await conn.commit();

    const all = await listCategories();
    return all.find((c) => c.id === catId);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function deleteCategory(catId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [existing] = await conn.query("SELECT name FROM categories WHERE category_id = ? FOR UPDATE", [catId]);
    if (existing.length === 0) throw new AppError("Category not found.", 404);

    const [[bookCount]] = await conn.query(
      "SELECT COUNT(*) AS cnt FROM books WHERE category_id = ? AND is_archived = 0",
      [catId]
    );
    if (Number(bookCount.cnt) > 0) {
      throw new AppError(`Cannot delete category: ${bookCount.cnt} book(s) are assigned to it.`, 409);
    }

    await conn.query("DELETE FROM categories WHERE category_id = ?", [catId]);
    await logActivity(conn, "category", "Category Deleted", `Deleted category '${existing[0].name}'`);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  listCategories,
  getCategoryBooks,
  createCategory,
  updateCategory,
  deleteCategory
};
