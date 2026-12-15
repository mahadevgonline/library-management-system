const categoriesService = require("../services/categoriesService");
const { asyncHandler } = require("../utils/errors");

const list = asyncHandler(async (req, res) => {
  const categories = await categoriesService.listCategories();
  res.json({ success: true, items: categories });
});

const getBooks = asyncHandler(async (req, res) => {
  const data = await categoriesService.getCategoryBooks(req.params.id);
  res.json({ success: true, ...data });
});

const create = asyncHandler(async (req, res) => {
  const category = await categoriesService.createCategory(req.body || {});
  res.status(201).json({ success: true, category });
});

const update = asyncHandler(async (req, res) => {
  const category = await categoriesService.updateCategory(req.params.id, req.body || {});
  res.json({ success: true, category });
});

const remove = asyncHandler(async (req, res) => {
  await categoriesService.deleteCategory(req.params.id);
  res.json({ success: true, message: "Category deleted successfully." });
});

module.exports = { list, getBooks, create, update, remove };
