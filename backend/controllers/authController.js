const authService = require("../services/authService");
const { asyncHandler, AppError } = require("../utils/errors");

const setupStatus = asyncHandler(async (req, res) => {
  const status = await authService.getSetupStatus();
  res.json({ success: true, ...status });
});

const setupAdmin = asyncHandler(async (req, res) => {
  const admin = await authService.setupInitialAdmin(req.body || {});
  res.status(201).json({
    success: true,
    message: "Initial administrator account created. You may now sign in.",
    admin
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password, remember } = req.body || {};
  const admin = await authService.login({ email, password });

  req.session.regenerate((err) => {
    if (err) {
      return res.status(500).json({ success: false, message: "Could not initialize session." });
    }
    req.session.admin = admin;
    if (remember) {
      req.session.cookie.maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days
    } else {
      req.session.cookie.expires = false; // session cookie
    }
    res.json({ success: true, user: admin });
  });
});

const me = asyncHandler(async (req, res) => {
  if (!req.session || !req.session.admin) {
    throw new AppError("Not authenticated.", 401);
  }
  res.json({ success: true, user: req.session.admin });
});

const logout = asyncHandler(async (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, message: "Failed to terminate session." });
    }
    res.clearCookie("ajce.lms.sid");
    res.json({ success: true, message: "Signed out successfully." });
  });
});

module.exports = {
  setupStatus,
  setupAdmin,
  login,
  me,
  logout
};
