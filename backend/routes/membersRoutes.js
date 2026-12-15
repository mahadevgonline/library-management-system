const express = require("express");
const membersController = require("../controllers/membersController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireAuth);

router.get("/", membersController.list);
router.get("/:id", membersController.getById);
router.post("/", membersController.create);
router.put("/:id", membersController.update);
router.delete("/:id", membersController.remove);

module.exports = router;
