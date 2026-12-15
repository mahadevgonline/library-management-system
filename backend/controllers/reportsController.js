const reportsService = require("../services/reportsService");
const { asyncHandler } = require("../utils/errors");
const { todayISO } = require("../utils/idGenerator");

const getReport = asyncHandler(async (req, res) => {
  const dataset = await reportsService.generateReport(req.query);
  if (req.query.format === "csv") {
    const csv = reportsService.toCSV(dataset);
    const slug = dataset.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${slug}-${todayISO()}.csv"`);
    return res.send(csv);
  }
  res.json({ success: true, ...dataset });
});

module.exports = { getReport };
