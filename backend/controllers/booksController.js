const booksService = require("../services/booksService");
const { asyncHandler } = require("../utils/errors");

const list = asyncHandler(async (req, res) => {
  const result = await booksService.listBooks(req.query);
  res.json({ success: true, ...result });
});

const getById = asyncHandler(async (req, res) => {
  const book = await booksService.getBookById(req.params.id);
  res.json({ success: true, book });
});

const create = asyncHandler(async (req, res) => {
  const book = await booksService.createBook(req.body || {});
  res.status(201).json({ success: true, book });
});

const update = asyncHandler(async (req, res) => {
  const book = await booksService.updateBook(req.params.id, req.body || {});
  res.json({ success: true, book });
});

const remove = asyncHandler(async (req, res) => {
  const result = await booksService.deleteBook(req.params.id);
  res.json({
    success: true,
    message: result.archived ? "Book archived safely (borrowing history preserved)." : "Book deleted successfully.",
    ...result
  });
});

module.exports = { list, getById, create, update, remove };
