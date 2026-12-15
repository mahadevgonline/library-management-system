const finesService = require("../services/finesService");
const { asyncHandler } = require("../utils/errors");

const list = asyncHandler(async (req, res) => {
  const result = await finesService.listFines(req.query);
  res.json({ success: true, ...result });
});

const getById = asyncHandler(async (req, res) => {
  const fine = await finesService.getFineById(req.params.id);
  res.json({ success: true, fine });
});

const pay = asyncHandler(async (req, res) => {
  const fine = await finesService.recordFinePayment(req.body || {});
  res.status(201).json({ success: true, fine });
});

module.exports = { list, getById, pay };
