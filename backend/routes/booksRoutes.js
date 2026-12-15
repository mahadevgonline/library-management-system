const express = require("express");
const booksController = require("../controllers/booksController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireAuth);

router.get("/", booksController.list);
router.get("/:id", booksController.getById);
router.post("/", booksController.create);
router.put("/:id", booksController.update);
router.delete("/:id", booksController.remove);

module.exports = router;
