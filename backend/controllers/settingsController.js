const settingsService = require("../services/settingsService");
const { asyncHandler } = require("../utils/errors");

const get = asyncHandler(async (req, res) => {
  const settings = await settingsService.getSettings();
  res.json({ success: true, settings });
});

const update = asyncHandler(async (req, res) => {
  const adminId = req.session && req.session.admin ? req.session.admin.adminId : null;
  const settings = await settingsService.updateSettings(req.body || {}, adminId);

  if (req.session && req.session.admin) {
    req.session.admin.name = settings.adminName;
    req.session.admin.email = settings.adminEmail;
    req.session.admin.role = settings.adminRole;
  }

  res.json({ success: true, settings });
});

module.exports = { get, update };
