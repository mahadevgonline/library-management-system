const express = require("express");
const authController = require("../controllers/authController");

const router = express.Router();

router.get("/setup-status", authController.setupStatus);
router.post("/setup", authController.setupAdmin);
router.post("/login", authController.login);
router.get("/me", authController.me);
router.post("/logout", authController.logout);

module.exports = router;
