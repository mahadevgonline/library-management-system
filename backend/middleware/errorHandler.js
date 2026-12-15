function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
}

function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error";

  if (err.code === "ER_DUP_ENTRY") {
    statusCode = 409;
    message = "A record with this unique value already exists.";
  } else if (err.code === "ER_ROW_IS_REFERENCED_2" || err.code === "ER_NO_REFERENCED_ROW_2") {
    statusCode = 400;
    message = "Operation violates a database reference constraint.";
  } else if (statusCode === 500 && process.env.NODE_ENV === "production") {
    message = "An unexpected server error occurred.";
  }

  if (statusCode >= 500) {
    console.error("[ServerError]", err);
  }

  res.status(statusCode).json({
    success: false,
    message
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};
