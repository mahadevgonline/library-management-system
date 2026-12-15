const { AppError } = require("../utils/errors");

function requireAuth(req, res, next) {
  if (!req.session || !req.session.admin) {
    return next(new AppError("Authentication required. Please sign in.", 401));
  }
  return next();
}

module.exports = { requireAuth };
