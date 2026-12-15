const express = require("express");
const categoriesController = require("../controllers/categoriesController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireAuth);

router.get("/", categoriesController.list);
router.get("/:id/books", categoriesController.getBooks);
router.post("/", categoriesController.create);
router.put("/:id", categoriesController.update);
router.delete("/:id", categoriesController.remove);

module.exports = router;
