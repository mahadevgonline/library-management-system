const express = require("express");
const issuesController = require("../controllers/issuesController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireAuth);

router.get("/", issuesController.list);
router.get("/:id", issuesController.getById);
router.post("/", issuesController.create);

module.exports = router;
