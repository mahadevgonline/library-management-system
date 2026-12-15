const express = require("express");
const returnsController = require("../controllers/returnsController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireAuth);

router.get("/", returnsController.list);
router.post("/", returnsController.create);

module.exports = router;
