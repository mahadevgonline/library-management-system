const express = require("express");
const reportsController = require("../controllers/reportsController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireAuth);
router.get("/", reportsController.getReport);

module.exports = router;
