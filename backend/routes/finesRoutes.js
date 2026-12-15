const express = require("express");
const finesController = require("../controllers/finesController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireAuth);

router.get("/", finesController.list);
router.get("/:id", finesController.getById);
router.post("/payments", finesController.pay);

module.exports = router;
