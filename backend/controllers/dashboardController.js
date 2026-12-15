const dashboardService = require("../services/dashboardService");
const { asyncHandler } = require("../utils/errors");

const getDashboard = asyncHandler(async (req, res) => {
  const data = await dashboardService.getDashboardData();
  res.json({ success: true, ...data });
});

module.exports = { getDashboard };
