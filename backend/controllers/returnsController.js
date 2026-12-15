const returnsService = require("../services/returnsService");
const { asyncHandler } = require("../utils/errors");

const list = asyncHandler(async (req, res) => {
  const items = await returnsService.listReturns();
  res.json({ success: true, items });
});

const create = asyncHandler(async (req, res) => {
  const result = await returnsService.processReturn(req.body || {});
  res.status(201).json({ success: true, ...result });
});

module.exports = { list, create };
