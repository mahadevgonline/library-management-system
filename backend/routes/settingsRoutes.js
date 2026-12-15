const express = require("express");
const settingsController = require("../controllers/settingsController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireAuth);

router.get("/", settingsController.get);
router.put("/", settingsController.update);

module.exports = router;
