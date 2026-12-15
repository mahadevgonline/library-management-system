require("dotenv").config();
const readline = require("readline");
const bcrypt = require("bcrypt");
const { pool, testConnection } = require("../config/db");

function promptHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function run() {
  try {
    await testConnection();
    const email = (process.argv[2] || process.env.INITIAL_ADMIN_EMAIL || (await promptHidden("Admin email: "))).toLowerCase();
    const password = process.argv[3] || process.env.INITIAL_ADMIN_PASSWORD || (await promptHidden("Admin password (min 8 chars): "));
    const fullName = process.argv[4] || process.env.INITIAL_ADMIN_NAME || "Mahadev G";

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Invalid email format.");
    }
    if (!password || password.length < 8) {
      throw new Error("Password must be at least 8 characters.");
    }

    const hash = await bcrypt.hash(password, 12);
    const [existing] = await pool.query("SELECT admin_id FROM admins WHERE email = ?", [email]);

    if (existing.length > 0) {
      await pool.query(
        "UPDATE admins SET full_name = ?, password_hash = ?, is_active = 1 WHERE admin_id = ?",
        [fullName, hash, existing[0].admin_id]
      );
      console.log(`Updated existing administrator password for ${email}`);
    } else {
      await pool.query(
        "INSERT INTO admins (full_name, email, password_hash, role_title) VALUES (?, ?, ?, ?)",
        [fullName, email, hash, "Chief Librarian & Administrator"]
      );
      console.log(`Created initial administrator account for ${email}`);
    }

    await pool.query(
      "UPDATE settings SET admin_name = ?, admin_email = ? WHERE setting_id = 1",
      [fullName, email]
    );
    process.exit(0);
  } catch (err) {
    console.error("Admin setup failed:", err.message);
    process.exit(1);
  }
}

run();
