const express = require("express");
const mysql = require("mysql2");
const bcrypt = require("bcrypt");
const cors = require("cors");
const bodyParser = require("body-parser");
const nodemailer = require("nodemailer");
const cron = require("node-cron");
const fetch = require('node-fetch');


const app = express();
app.use(cors());
app.use(bodyParser.json());


// 1. Connect to MySQL
const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "",
  database: "finsight",
  timezone: "+08:00"
});

db.connect(err => {
  if (err) throw err;
  console.log("✅ MySQL Connected");
});

// 2. Nodemailer transporter (Gmail example)
const transporter = nodemailer.createTransport({
  service: "Gmail",
  auth: {
    user: "finsightapplication.email@gmail.com",
    pass: "lzvj amvn udmf pnco"
  }
});

// 3. Helper: Generate 6-digit OTP
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}


// I. ACCOUNTS MANAGEMENT 

// ===================== SIGNUP =====================
app.post("/signup", async (req, res) => {
  const { full_name, email_add, password } = req.body;
  if (!full_name || !email_add || !password) {
    return res.status(400).json({ message: "All fields are required" });
  }

  try {
    // 1. Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 2. Insert user into DB
    const sql = "INSERT INTO users (full_name, email_add, password_hash) VALUES (?, ?, ?)";
    db.query(sql, [full_name, email_add, hashedPassword], async (err, result) => {
      if (err) {
        console.error("❌ DB Error inserting user:", err.sqlMessage);
        return res.status(500).json({ message: "Failed to register user", error: err.sqlMessage });
      }

      const userId = result.insertId;

      // 3. Generate OTP *after* user is created
      const otpCode = Math.floor(100000 + Math.random() * 900000).toString(); // plain 6-digit code
      const hashedOtp = await bcrypt.hash(otpCode, 10); // hashed for DB
      const expiresAt = new Date(Date.now() + 10 * 60000); // 10 minutes

      // 4. Save hashed OTP
      const otpSql = `
        INSERT INTO otps (user_id, otp_code, type, expires_at, used)
        VALUES (?, ?, 'signup', ?, FALSE)
      `;
      db.query(otpSql, [userId, hashedOtp, expiresAt], (err2) => {
        if (err2) {
          console.error("❌ OTP DB Error:", err2);
          return res.status(500).json({ message: "Failed to generate OTP" });
        }

        // 5. Send OTP email (use the plain otpCode here)
        transporter.sendMail({
          from: '"FinSight App" <finsightapplication.email@gmail.com>',
          to: email_add,
          subject: "Verify your email",
          text: `Your OTP code is: ${otpCode}`

        }, (emailErr) => {
          if (emailErr) {
            console.error("❌ Email error:", emailErr);
            return res.status(500).json({ message: "Failed to send OTP" });
          }

          console.log("✅ Signup OTP sent to", email_add);

          // ✅ include flow = "signup"
          res.json({
            message: "User registered! OTP sent.",
            userId,
            flow: "signup"
          });
        });
      });
    });
  } catch (err) {
    console.error("❌ Server error:", err);
    res.status(500).json({ message: "Server error" });
  }
});



// ===================== VERIFY OTP =====================
app.post("/verify-otp", (req, res) => {
  let { user_id, otp_code, flow } = req.body;

  user_id = Number(user_id);
  if (!user_id || !otp_code || !flow) {
    return res.status(400).json({ message: "Missing fields" });
  }

  console.log("Verifying OTP:", { user_id, otp_code, flow });

  const selectOtpSql = `
    SELECT * FROM otps
    WHERE user_id = ? AND type=? AND used=FALSE AND expires_at > NOW()
    ORDER BY created_at DESC LIMIT 1
  `;

  db.query(selectOtpSql, [user_id, flow], async (err, results) => {
    if (err) {
      console.error("DB error selecting OTP:", err);
      return res.status(500).json({ message: "DB error" });
    }

    if (results.length === 0) {
      console.warn("No valid OTP found for user_id:", user_id, "flow:", flow);
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    const otpRecord = results[0];

    // ✅ Compare the plain OTP with the hashed one
    const isMatch = await bcrypt.compare(otp_code, otpRecord.otp_code);
    if (!isMatch) {
      console.warn("OTP does not match for user_id:", user_id);
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // ✅ Mark OTP as used
    const markOtpUsedSql = "UPDATE otps SET used=TRUE WHERE otp_id=?";
    db.query(markOtpUsedSql, [otpRecord.otp_id], (err2) => {
      if (err2) {
        console.error("DB error marking OTP as used:", err2);
        return res.status(500).json({ message: "Failed to mark OTP as used" });
      }

      if (flow === "signup") {
        // mark user as verified
        const verifyUserSql = "UPDATE users SET verified=TRUE WHERE user_id=?";
        db.query(verifyUserSql, [user_id], (err3, result3) => {
          if (err3) {
            console.error("DB error verifying user:", err3);
            return res.status(500).json({ message: "Failed to verify user" });
          }

          if (result3.affectedRows === 0) {
            return res.status(404).json({ message: "User not found" });
          }

          console.log("✅ User verified successfully:", user_id);
          return res.json({ message: "✅ Email verified successfully!", userId: user_id });
        });
      } else if (flow === "reset") {
        // don’t mark verified, just allow password reset
        console.log("✅ OTP verified for password reset:", user_id);
        return res.json({ message: "✅ OTP verified, you can now reset your password.", userId: user_id });
      }
    });
  });
});

// ===================== RESEND OTP =====================
app.post("/resend-otp", async (req, res) => {
  const { user_id } = req.body;

  if (!user_id) {
    return res.status(400).json({ message: "Missing user_id" });
  }

  // Get user email
  const userSql = "SELECT email_add FROM users WHERE user_id = ?";
  db.query(userSql, [user_id], async (err, results) => {
    if (err) {
      console.error("❌ DB error fetching user:", err);
      return res.status(500).json({ message: "Server error" });
    }
    if (results.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    const email = results[0].email_add;
    const otpCode = generateOTP();
    const expiresAt = new Date(Date.now() + 10 * 60000); // 10 min
    const hashedOtp = await bcrypt.hash(otpCode, 10); // ✅ hash the OTP

    // Insert new OTP
    const insertOtpSql = `
      INSERT INTO otps (user_id, otp_code, type, expires_at)
      VALUES (?, ?, 'signup', ?)
    `;
    db.query(insertOtpSql, [user_id, hashedOtp, expiresAt], (err2) => {
      if (err2) {
        console.error("❌ OTP DB Error:", err2);
        return res.status(500).json({ message: "Failed to save OTP" });
      }

      // Send OTP via email
      transporter.sendMail(
        {
          from: '"FinSight App" <finsightapplication.email@gmail.com>',
          to: email,
          subject: "Resend OTP - FinSight App",
          text: `Your new OTP code is: ${otpCode}`, // ✅ send plain code to user
        },
        (emailErr) => {
          if (emailErr) {
            console.error("❌ Email error:", emailErr);
            return res.status(500).json({ message: "Failed to send OTP email" });
          }

          console.log("✅ Resent OTP to", email);
          res.json({ message: "OTP resent successfully" });
        }
      );
    });
  });
});


// ===================== FORGOT PASSWORD =====================
app.post("/forgot-password", async (req, res) => {
  const { email_add } = req.body;
  if (!email_add) return res.status(400).json({ message: "Email is required" });

  try {
    // 1. Check if user exists
    const [user] = await db.promise().query(
      "SELECT user_id FROM users WHERE email_add = ?",
      [email_add]
    );

    if (!user.length) return res.status(404).json({ message: "Email not found" });

    const userId = user[0].user_id;

    // 2. Generate 6-digit OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();

    // 3. Hash the OTP before saving
    const hashedOtp = await bcrypt.hash(otpCode, 10);

    // 4. Insert hashed OTP into database with type='reset'
    await db.promise().query(
      "INSERT INTO otps (user_id, otp_code, type, expires_at) VALUES (?, ?, 'reset', DATE_ADD(NOW(), INTERVAL 10 MINUTE))",
      [userId, hashedOtp]
    );

    console.log(`📩 OTP for ${email_add}: ${otpCode}`); // plain OTP only for debugging

    // 5. Send OTP via email
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: "finsightapplication.email@gmail.com",
        pass: "lzvj amvn udmf pnco", // ⚠️ app password
      },
    });

    await transporter.sendMail({
      from: '"FinSight App" <finsightapplication.email@gmail.com>',
      to: email_add,
      subject: "FORGOT PASSWORD - Your OTP Code",
      text: `Your OTP code is: ${otpCode}. It will expire in 10 minutes.`,
    });

    // ✅ include flow = "reset" so frontend knows what to do
    res.json({ message: "OTP sent to your email", userId, flow: "reset" });
  } catch (err) {
    console.error("❌ Forgot password error:", err);
    res.status(500).json({ message: "Server error" });
  }
});



// ===================== FORGOT PASSWORD RESET =====================
app.post("/forgot-password-reset", async (req, res) => {
  const { user_id, new_password } = req.body;

  if (!user_id || !new_password) {
    return res.status(400).json({ message: "Missing user_id or new_password" });
  }

  try {
    // 1. Get current password hash from DB
    const getUserSql = "SELECT password_hash FROM users WHERE user_id = ?";
    db.query(getUserSql, [user_id], async (err, results) => {
      if (err) {
        console.error("❌ DB error fetching user:", err);
        return res.status(500).json({ message: "DB error fetching user" });
      }

      if (results.length === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      const currentHash = results[0].password_hash;

      // 2. Check if new password matches old password
      const isSame = await bcrypt.compare(new_password, currentHash);
      if (isSame) {
        return res.status(400).json({ message: "You cannot use your current password." });
      }

      // 3. Hash the new password
      const hashedPassword = await bcrypt.hash(new_password, 10);

      // 4. Update password in DB
      const updateSql = "UPDATE users SET password_hash = ? WHERE user_id = ?";
      db.query(updateSql, [hashedPassword, user_id], (updateErr, result) => {
        if (updateErr) {
          console.error("❌ DB error updating password:", updateErr);
          return res.status(500).json({ message: "DB error updating password" });
        }

        if (result.affectedRows === 0) {
          return res.status(404).json({ message: "User not found" });
        }

        // 5. Clean up OTPs
        const deleteOtpSql = "DELETE FROM otps WHERE user_id = ?";
        db.query(deleteOtpSql, [user_id], (otpErr) => {
          if (otpErr) console.error("❌ DB error deleting OTPs:", otpErr);
        });

        console.log(`✅ Password reset successful for user_id ${user_id}`);
        return res.json({ message: "Password has been reset successfully" });
      });
    });
  } catch (err) {
    console.error("❌ Error resetting password:", err);
    return res.status(500).json({ message: "Error resetting password" });
  }
});



// ===================== LOGIN =====================
app.post("/login", (req, res) => {
  const { email_add, password } = req.body;

  const sql = "SELECT * FROM users WHERE email_add = ?";
  db.query(sql, [email_add], async (err, results) => {
    if (err) return res.status(500).json({ message: "Error on login" });
    if (results.length === 0) return res.status(400).json({ message: "User not found" });

    const user = results[0];
    const match = await bcrypt.compare(password, user.password_hash);

    if (match) {
      res.json({ message: "Login successful", user_id: user.user_id, verified: user.verified });
    } else {
      res.status(401).json({ message: "Invalid password" });
    }
  });
});

// ===================== BUDGET CHECK-IN =====================
app.post("/budget-checkin", async (req, res) => {
  const { user_id, user_description, budgeting_challenges, spending_priority, confidence_level } = req.body;

  if (!user_id) return res.status(400).json({ message: "Missing user ID" });

  try {
    const [result] = await db.execute(
      `UPDATE users 
       SET user_description = ?, budgeting_challenges = ?, spending_priority = ?, confidence_level = ?, updated_at = NOW() 
       WHERE user_id = ?`,
      [user_description, budgeting_challenges, spending_priority, confidence_level, user_id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ message: "Budgeting check-in saved successfully!" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// ===================== GET USER INFO ===================== (CHELSEA)
app.get("/user", (req, res) => {
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ error: true, message: "User ID required" });
  }

  const sql = `
    SELECT user_id, full_name, email_add, user_description,
           budgeting_challenges, spending_priority, confidence_level
    FROM users
    WHERE user_id = ?
  `;

  db.query(sql, [user_id], (err, results) => {
    if (err) {
      console.error("DB Error:", err);
      return res.status(500).json({ error: true, message: "Error fetching user info" });
    }

    if (results.length === 0) {
      return res.status(404).json({ error: true, message: "User not found" });
    }

    const user = results[0];
    
    res.json({
      user_id: user.user_id,
      full_name: user.full_name,
      email_add: user.email_add
    });
  });
});

// ===================== HOME SUMMARY =====================
app.get("/home/summary", (req, res) => {
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  const sql = `
    SELECT 
      full_name AS first_name, 
      COALESCE(SUM(t.amount), 0) AS spent, 
      COALESCE(u.monthly_budget, 0) AS budget
    FROM users u
    LEFT JOIN transactions t ON u.user_id = t.user_id
    WHERE u.user_id = ?
    GROUP BY u.user_id
  `;

  db.query(sql, [user_id], (err, results) => {
    if (err) {
      console.error("❌ DB Error:", err);
      return res.status(500).json({ message: "Error fetching summary" });
    }

    if (results.length === 0) {
      return res.json({ first_name: "User", spent: 0, budget: 0 });
    }

    res.json(results[0]);
  });
});

// ===================== UPDATE PROFILE NAME =====================
app.put("/update-profile", (req, res) => {
  const { user_id, full_name } = req.body;

  if (!user_id || !full_name) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  const sql = `
    UPDATE users 
    SET full_name = ?, updated_at = NOW() 
    WHERE user_id = ?
  `;

  db.query(sql, [full_name.trim(), user_id], (err, result) => {
    if (err) {
      console.error("❌ Error updating profile:", err);
      return res.status(500).json({ message: "Failed to update profile" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ message: "✅ Profile updated successfully" });
  });
});

// ===================== DELETE ACCOUNT =====================
app.post("/delete-account", async (req, res) => {
  const { user_id, password } = req.body;

  if (!user_id || !password) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  try {
    // 1. Verify user exists and get password hash
    const getUserSql = "SELECT password_hash FROM users WHERE user_id = ?";
    
    db.query(getUserSql, [user_id], async (err, results) => {
      if (err) {
        console.error("❌ DB error fetching user:", err);
        return res.status(500).json({ message: "Database error" });
      }

      if (results.length === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      // 2. Verify password
      const passwordMatch = await bcrypt.compare(password, results[0].password_hash);
      
      if (!passwordMatch) {
        return res.status(401).json({ message: "Incorrect password" });
      }

      // 3. Delete user (CASCADE will delete all related data)
      const deleteUserSql = "DELETE FROM users WHERE user_id = ?";
      
      db.query(deleteUserSql, [user_id], (deleteErr, deleteResult) => {
        if (deleteErr) {
          console.error("❌ Error deleting user:", deleteErr);
          return res.status(500).json({ message: "Failed to delete account" });
        }

        if (deleteResult.affectedRows === 0) {
          return res.status(404).json({ message: "User not found" });
        }

        console.log(`✅ Account deleted successfully for user_id: ${user_id}`);
        res.json({ message: "Account deleted successfully" });
      });
    });
  } catch (error) {
    console.error("❌ Error deleting account:", error);
    res.status(500).json({ message: "Server error" });
  }
});


// II. WALLETS MANAGEMENT 

// ===================== ADD WALLET =====================
app.post("/add-wallet", (req, res) => {
  const { user_id, wallet_name, wallet_type } = req.body;

  if (!user_id || !wallet_name || !wallet_type) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  const validTypes = ["Cash", "Bank", "E-Wallet", "Savings", "Other"];
  if (!validTypes.includes(wallet_type)) {
    return res.status(400).json({ message: "Invalid wallet type" });
  }

  const checkSql = `SELECT * FROM wallets WHERE user_id = ? AND wallet_name = ?`;
  db.query(checkSql, [user_id, wallet_name], (err, results) => {
    if (err) {
      console.error("❌ DB error checking duplicate wallet:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (results.length > 0) {
      return res.status(400).json({ message: "You already have a wallet with this name" });
    }

    const insertSql = `
      INSERT INTO wallets (user_id, wallet_name, wallet_type)
      VALUES (?, ?, ?)
    `;

    db.query(insertSql, [user_id, wallet_name, wallet_type], (err2, result) => {
      if (err2) {
        console.error("❌ Failed to add wallet:", err2);
        return res.status(500).json({ message: "Failed to add wallet" });
      }

      res.json({ 
        message: "✅ Wallet added successfully", 
        wallet_id: result.insertId 
      });
    });
  });
});

// ===================== DELETE WALLET =====================
app.delete("/delete-wallet", (req, res) => {
  const { user_id, wallet_id } = req.query;

  if (!user_id || !wallet_id) {
    return res.status(400).json({ message: "Missing user_id or wallet_id" });
  }

  const sql = "DELETE FROM wallets WHERE user_id = ? AND wallet_id = ?";
  db.query(sql, [user_id, wallet_id], (err, result) => {
    if (err) {
      console.error("❌ DB error deleting wallet:", err);
      return res.status(500).json({ message: "Server error" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    res.json({ message: "✅ Wallet deleted successfully" });
  });
});

// ===================== UPDATE WALLET =====================
app.put("/update-wallet", (req, res) => {
  const { user_id, wallet_id, wallet_name, wallet_type } = req.body;

  if (!user_id || !wallet_id || !wallet_name || !wallet_type) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  const sql = `
    UPDATE wallets 
    SET wallet_name = ?, wallet_type = ? 
    WHERE user_id = ? AND wallet_id = ?
  `;

  db.query(sql, [wallet_name, wallet_type, user_id, wallet_id], (err, result) => {
    if (err) {
      console.error("❌ DB error updating wallet:", err);
      return res.status(500).json({ message: "Server error" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    res.json({ message: "✅ Wallet updated successfully" });
  });
});


// ===================== GET WALLET =====================
app.get("/wallets", (req, res) => {
  const user_id = Number(req.query.user_id);
  if (!user_id) return res.status(400).json({ message: "Missing user ID" });

  const sql = `
    SELECT w.wallet_id, w.wallet_name, w.wallet_type,
           COALESCE((
             SELECT SUM(b.total_income) 
             FROM budgets b 
             WHERE b.wallet_id = w.wallet_id
           ), 0) AS total_budget,
           COALESCE(SUM(i.amount), 0) AS total_income,
           COALESCE((
             SELECT SUM(e.amount_spent)
             FROM expenses e
             WHERE e.wallet_id = w.wallet_id
           ), 0) AS total_expenses
    FROM wallets w
    LEFT JOIN income i ON w.wallet_id = i.wallet_id
    WHERE w.user_id = ?
    GROUP BY w.wallet_id, w.wallet_name, w.wallet_type
  `;

  db.query(sql, [user_id], (err, results) => {
    if (err) {
      console.error("DB error fetching wallets:", err);
      return res.status(500).json({ message: "Server error" });
    }

    const normalized = results.map(r => ({
      ...r,
      total_budget: r.total_budget || 0,
      total_income: r.total_income || 0,
      total_expenses: r.total_expenses || 0,
    }));

    res.json(normalized);
  });
});

// ===================== GET WALLET DETAILS =====================
app.get("/wallet-details", (req, res) => {
    const { user_id, wallet_id } = req.query;
    
    if (!user_id || !wallet_id) {
        return res.status(400).json({ message: "Missing user_id or wallet_id" });
    }

    const sql = `
        SELECT 
            w.wallet_id, 
            w.wallet_name, 
            w.wallet_type,
            COALESCE((
              SELECT SUM(i.amount)
              FROM income i
              WHERE i.wallet_id = w.wallet_id AND i.user_id = w.user_id
            ), 0) AS total_income,
            COALESCE((
              SELECT SUM(e.amount_spent)
              FROM expenses e
              WHERE e.wallet_id = w.wallet_id AND e.user_id = w.user_id
            ), 0) AS total_expenses,
            COALESCE((
              SELECT SUM(b.total_income) 
              FROM budgets b 
              WHERE b.wallet_id = w.wallet_id AND b.user_id = w.user_id
            ), 0) AS total_budget
        FROM wallets w
        WHERE w.user_id = ? AND w.wallet_id = ?
    `;

    db.query(sql, [user_id, wallet_id], (err, results) => {
        if (err) {
            console.error("DB error fetching wallet details:", err);
            return res.status(500).json({ message: "Server error" });
        }
        
        if (results.length === 0) {
            return res.status(404).json({ message: "Wallet not found" });
        }
        
        const wallet = results[0];
        const balance = parseFloat(wallet.total_income) - parseFloat(wallet.total_expenses);
        const remainingBudget = parseFloat(wallet.total_budget) - parseFloat(wallet.total_expenses);
        
        res.json({
            wallet_id: wallet.wallet_id,
            wallet_name: wallet.wallet_name,
            wallet_type: wallet.wallet_type,
            total_income: parseFloat(wallet.total_income),
            total_expenses: parseFloat(wallet.total_expenses),
            total_budget: parseFloat(wallet.total_budget),
            balance: balance,
            remaining_budget: Math.max(0, remainingBudget)
        });
    });
});

// // ================= GET WALLET EXPENSES =================
// app.get("/wallet-expenses", (req, res) => {
//   const { user_id, wallet_id } = req.query;

//   if (!user_id || !wallet_id) {
//     return res.status(400).json({ message: "Missing user_id or wallet_id" });
//   }

//   const sql = `
//     SELECT e.expense_id, e.wallet_id, e.user_id, e.amount_spent, 
//            e.notes, e.expense_date, c.category_name
//     FROM expenses e
//     LEFT JOIN categories c ON e.category_id = c.category_id
//     WHERE e.user_id = ? AND e.wallet_id = ?
//     ORDER BY e.expense_date DESC
//   `;

//   db.query(sql, [user_id, wallet_id], (err, results) => {
//     if (err) {
//       console.error("DB error fetching expenses:", err);
//       return res.status(500).json({ message: "Database error" });
//     }
//     res.json(results);
//   });
// });

// // ================= GET WALLET INCOME =================
// app.get("/wallet-income", (req, res) => {
//   const { user_id, wallet_id } = req.query;

//   if (!user_id || !wallet_id) {
//     return res.status(400).json({ message: "Missing user_id or wallet_id" });
//   }

//   const sql = `
//     SELECT i.income_id, i.wallet_id, i.user_id, i.amount, 
//            i.notes, i.income_date, c.category_name
//     FROM income i
//     LEFT JOIN categories c ON i.category_id = c.category_id
//     WHERE i.user_id = ? AND i.wallet_id = ?
//     ORDER BY i.income_date DESC
//   `;

//   db.query(sql, [user_id, wallet_id], (err, results) => {
//     if (err) {
//       console.error("DB error fetching income:", err);
//       return res.status(500).json({ message: "Database error" });
//     }
//     res.json(results);
//   });
// });

// // ===================== GET WALLET BALANCE =====================

// // get wallet's available balance (income - expenses - budgets)
// app.get("/wallet-available-balance", (req, res) => {
//   const { user_id, wallet_id } = req.query;

//   if (!user_id || !wallet_id) {
//     return res.status(400).json({ message: "Missing user_id or wallet_id" });
//   }

//   const sql = `
//     SELECT 
//       COALESCE(SUM(i.amount), 0) as total_income,
//       COALESCE(SUM(e.amount_spent), 0) as total_expenses,
//       COALESCE((
//         SELECT SUM(b.total_income) 
//         FROM budgets b 
//         WHERE b.wallet_id = ? AND b.user_id = ?
//       ), 0) as total_budgeted
//     FROM income i
//     LEFT JOIN expenses e ON i.wallet_id = e.wallet_id AND i.user_id = e.user_id
//     WHERE i.user_id = ? AND i.wallet_id = ?
//   `;

//   db.query(sql, [wallet_id, user_id, user_id, wallet_id], (err, results) => {
//     if (err) {
//       console.error("❌ DB Error fetching available balance:", err);
//       return res.status(500).json({ message: "Error fetching balance" });
//     }

//     const data = results[0];
//     const available_balance = parseFloat(data.total_income) - parseFloat(data.total_budgeted);

//     res.json({ 
//       total_income: parseFloat(data.total_income),
//       total_expenses: parseFloat(data.total_expenses),
//       total_budgeted: parseFloat(data.total_budgeted),
//       available_balance: available_balance
//     });
//   });
// });



// III. EXPENSES MANAGEMENT 

// ===================== ADD EXPENSES (UNIFIED - Wallet OR Credit Card) ===================== (CHELSEA)
app.post("/add-expense", (req, res) => {
  const {
    user_id,
    wallet_id,
    credit_card_id,
    category_id,
    amount,
    notes,
    expense_date,
    is_recurring,
    recurring_frequency
  } = req.body;

  // Validation: Must have either wallet_id OR credit_card_id (not both, not neither)
  if (!user_id || !category_id || !amount || !expense_date) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (!wallet_id && !credit_card_id) {
    return res.status(400).json({ message: "Must provide either wallet_id or credit_card_id" });
  }

  if (wallet_id && credit_card_id) {
    return res.status(400).json({ message: "Cannot use both wallet and credit card for same expense" });
  }

  if (parseFloat(amount) <= 0) {
    return res.status(400).json({ message: "Amount must be greater than 0" });
  }

  // Verify category is expense type
  const verifyCategorySql = `
    SELECT * FROM categories 
    WHERE category_id = ? AND (user_id = ? OR user_id IS NULL) AND transaction_type = 'Expense'
  `;

  db.query(verifyCategorySql, [category_id, user_id], (err, categoryResults) => {
    if (err) {
      console.error("❌ DB error verifying category:", err);
      return res.status(500).json({ message: "Database error verifying category" });
    }

    if (categoryResults.length === 0) {
      return res.status(400).json({ message: "Invalid expense category" });
    }

    // ===== WALLET EXPENSE =====
    if (wallet_id) {
      const insertExpenseSql = `
        INSERT INTO expenses (
          user_id, wallet_id, credit_card_id, category_id, amount_spent, notes, expense_date, is_recurring, recurring_frequency
        ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)
      `;

      db.query(
        insertExpenseSql,
        [
          user_id,
          wallet_id,
          category_id,
          parseFloat(amount),
          notes || null,
          expense_date,
          is_recurring ? 1 : 0,
          is_recurring ? recurring_frequency : null
        ],
        (err2, result) => {
          if (err2) {
            console.error("❌ DB error adding wallet expense:", err2);
            return res.status(500).json({ message: "Failed to add expense" });
          }

          const expenseId = result.insertId;

          const insertTransactionSql = `
            INSERT INTO transactions (
              user_id, wallet_id, credit_card_id, category_id, transaction_type, amount, 
              notes, transaction_date, is_recurring, recurring_frequency, 
              source_table, source_id
            ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `;

          db.query(
            insertTransactionSql,
            [
              user_id,
              wallet_id,
              category_id,
              'Expense',
              parseFloat(amount),
              notes || null,
              expense_date,
              is_recurring ? 1 : 0,
              is_recurring ? recurring_frequency : null,
              'expenses',
              expenseId
            ],
            async (err3, transactionResult) => {
              if (err3) {
                console.error("❌ DB error adding expense to transactions:", err3);
                return res.status(500).json({ 
                  message: "Expense added but failed to log in transactions",
                  expense_id: expenseId 
                });
              }

              // Handle notifications and push notifications
              await handleNotifications(user_id, expenseId, transactionResult.insertId, res);
            }
          );
        }
      );
    } 
    // ===== CREDIT CARD EXPENSE =====
    else if (credit_card_id) {
      const getCardSql = `
        SELECT billing_day, current_balance, credit_limit 
        FROM credit_card
        WHERE credit_card_id = ? AND user_id = ?
      `;

      db.query(getCardSql, [credit_card_id, user_id], (cardErr, cardResults) => {
        if (cardErr || cardResults.length === 0) {
          console.error("❌ Credit card not found:", cardErr);
          return res.status(404).json({ message: "Credit card not found" });
        }

        const card = cardResults[0];
        const billing_cycle = calculateBillingCycle(expense_date, card.billing_day);
        const newBalance = parseFloat(card.current_balance) + parseFloat(amount);

        // Check credit limit
        if (newBalance > parseFloat(card.credit_limit)) {
          return res.status(400).json({
            message: "Transaction would exceed credit limit",
            current_balance: card.current_balance,
            credit_limit: card.credit_limit,
            available_credit: parseFloat(card.credit_limit) - parseFloat(card.current_balance)
          });
        }

        db.beginTransaction((transErr) => {
          if (transErr) {
            console.error("❌ Transaction error:", transErr);
            return res.status(500).json({ message: "Transaction error" });
          }

          // 1. Insert into expenses table
          const insertExpenseSql = `
            INSERT INTO expenses (
              user_id, wallet_id, credit_card_id, category_id, amount_spent, notes, expense_date, is_recurring, recurring_frequency
            ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?)
          `;

          db.query(
            insertExpenseSql,
            [
              user_id,
              credit_card_id,
              category_id,
              parseFloat(amount),
              notes || null,
              expense_date,
              is_recurring ? 1 : 0,
              is_recurring ? recurring_frequency : null
            ],
            (expenseErr, expenseResult) => {
              if (expenseErr) {
                return db.rollback(() => {
                  console.error("❌ Error adding expense:", expenseErr);
                  res.status(500).json({ message: "Failed to add expense" });
                });
              }

              const expenseId = expenseResult.insertId;

              // 2. Insert into credit_card_transactions
              const insertCCTransSql = `
                INSERT INTO credit_card_transactions (
                  credit_card_id, user_id, category_id, amount, transaction_type,
                  notes, transaction_date, billing_cycle, is_recurring, recurring_frequency
                ) VALUES (?, ?, ?, ?, 'Purchase', ?, ?, ?, ?, ?)
              `;

              db.query(
                insertCCTransSql,
                [
                  credit_card_id,
                  user_id,
                  category_id,
                  parseFloat(amount),
                  notes || null,
                  expense_date,
                  billing_cycle,
                  is_recurring ? 1 : 0,
                  is_recurring ? recurring_frequency : null
                ],
                (ccTransErr, ccTransResult) => {
                  if (ccTransErr) {
                    return db.rollback(() => {
                      console.error("❌ Error adding CC transaction:", ccTransErr);
                      res.status(500).json({ message: "Failed to add credit card transaction" });
                    });
                  }

                  // 3. Update credit card balance
                  const updateBalanceSql = `
                    UPDATE credit_card 
                    SET current_balance = current_balance + ? 
                    WHERE credit_card_id = ?
                  `;

                  db.query(updateBalanceSql, [parseFloat(amount), credit_card_id], (balanceErr) => {
                    if (balanceErr) {
                      return db.rollback(() => {
                        console.error("❌ Error updating balance:", balanceErr);
                        res.status(500).json({ message: "Failed to update balance" });
                      });
                    }

                    // 4. Insert into transactions table
                    const insertTransactionSql = `
                      INSERT INTO transactions (
                        user_id, wallet_id, credit_card_id, category_id, transaction_type, amount, 
                        notes, transaction_date, is_recurring, recurring_frequency, 
                        source_table, source_id
                      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    `;

                    db.query(
                      insertTransactionSql,
                      [
                        user_id,
                        credit_card_id,
                        category_id,
                        'Expense',
                        parseFloat(amount),
                        notes || null,
                        expense_date,
                        is_recurring ? 1 : 0,
                        is_recurring ? recurring_frequency : null,
                        'expenses',
                        expenseId
                      ],
                      async (transErr, transResult) => {
                        if (transErr) {
                          return db.rollback(() => {
                            console.error("❌ Error adding transaction:", transErr);
                            res.status(500).json({ message: "Failed to log transaction" });
                          });
                        }

                        db.commit(async (commitErr) => {
                          if (commitErr) {
                            return db.rollback(() => {
                              console.error("❌ Commit error:", commitErr);
                              res.status(500).json({ message: "Failed to commit" });
                            });
                          }

                          console.log("✅ Credit card expense added successfully");

                          // Handle notifications before sending response
                          try {
                            await generateCreditCardNotifications(user_id); // new credit card logic
                            await sendPushNotifications(user_id);

                            res.json({
                              message: "✅ Expense added to credit card successfully",
                              expense_id: expenseId,
                              cc_transaction_id: ccTransResult.insertId,
                              transaction_id: transResult.insertId,
                              new_balance: newBalance,
                              available_credit: parseFloat(card.credit_limit) - newBalance
                            });
                          } catch (notifyErr) {
                            console.error("❌ Error generating notifications:", notifyErr);
                            res.json({
                              message: "✅ Expense added to credit card, but failed to generate notifications",
                              expense_id: expenseId,
                              cc_transaction_id: ccTransResult.insertId,
                              transaction_id: transResult.insertId,
                              new_balance: newBalance,
                              available_credit: parseFloat(card.credit_limit) - newBalance
                            });
                          }
                        });
                      }
                    );
                  });
                }
              );
            }
          );
        });
      });
    }
  });
});

// Helper function to handle notifications for wallet expenses

function calculateBillingCycle(expenseDate, billingDay) {
  const date = new Date(expenseDate);
  let year = date.getFullYear();
  let month = date.getMonth() + 1; // 1-indexed

  const day = date.getDate();

  // If expense is before billing day, consider it part of the previous month
  if (day < billingDay) {
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }

  // Format as "YYYY-MM"
  const formattedMonth = String(month).padStart(2, "0");
  return `${year}-${formattedMonth}`;
}


async function handleNotifications(user_id, expenseId, transactionId, res) {
  try {
    await generateNotificationsForUser(user_id);
    await sendPushNotifications(user_id);

    res.json({
      message: "✅ Expense added successfully",
      expense_id: expenseId,
      transaction_id: transactionId
    });
  } catch (notifyErr) {
    console.error("❌ Error generating notifications:", notifyErr);
    res.json({
      message: "✅ Expense added, but failed to generate notifications",
      expense_id: expenseId,
      transaction_id: transactionId
    });
  }
}

// Helper function to send push notifications
async function sendPushNotifications(user_id) {
  return new Promise((resolve, reject) => {
    db.query(
      `SELECT expo_push_token FROM users WHERE user_id = ? LIMIT 1`,
      [user_id],
      async (errToken, tokenResults) => {
        if (errToken || tokenResults.length === 0 || !tokenResults[0].expo_push_token) {
          return resolve(); // No token, but not an error
        }

        const expoPushToken = tokenResults[0].expo_push_token;

        db.query(
          `SELECT * FROM notifications WHERE user_id = ? AND is_read = 0 AND (level = 'mild' OR level = 'heavy') ORDER BY start_date DESC`,
          [user_id],
          async (errNotif, notifResults) => {
            if (errNotif || notifResults.length === 0) {
              return resolve();
            }

            for (const notif of notifResults) {
              try {
                await fetch("https://exp.host/--/api/v2/push/send", {
                  method: "POST",
                  headers: {
                    "Accept": "application/json",
                    "Accept-Encoding": "gzip, deflate",
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({
                    to: expoPushToken,
                    sound: "default",
                    title: notif.title,
                    body: notif.message,
                    data: { level: notif.level, budgetId: notif.budget_id },
                  }),
                });
              } catch (pushErr) {
                console.error("❌ Failed to send push notification:", pushErr);
              }
            }
            resolve();
          }
        );
      }
    );
  });
}

// ADD EXPENSE WITH PUSH NOTIFICATIONS (ALDRYNE)
// Updated /add-expense endpoint with push notifications 
app.post("/add-expense", (req, res) => {
  const {
    user_id,
    wallet_id,
    credit_card_id, // updated
    category_id,
    amount,
    notes,
    expense_date,
    is_recurring,
    recurring_frequency
  } = req.body;

  if (!user_id || (!wallet_id && !credit_card_id) || !category_id || !amount || !expense_date) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (parseFloat(amount) <= 0) {
    return res.status(400).json({ message: "Amount must be greater than 0" });
  }

  const verifyCategorySql = `
    SELECT * FROM categories 
    WHERE category_id = ? AND (user_id = ? OR user_id IS NULL) AND transaction_type = 'Expense'
  `;

  db.query(verifyCategorySql, [category_id, user_id], (err, categoryResults) => {
    if (err) return res.status(500).json({ message: "Database error verifying category" });
    if (categoryResults.length === 0) return res.status(400).json({ message: "Invalid expense category" });

    const insertExpenseSql = `
      INSERT INTO expenses (
        user_id, wallet_id, credit_card_id, category_id, amount_spent, notes, expense_date, is_recurring, recurring_frequency
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    db.query(
      insertExpenseSql,
      [
        user_id,
        wallet_id || null,
        credit_card_id || null,
        category_id,
        parseFloat(amount),
        notes || null,
        expense_date,
        is_recurring ? 1 : 0,
        is_recurring ? recurring_frequency : null
      ],
      (err2, result) => {
        if (err2) return res.status(500).json({ message: "Failed to add expense" });

        const expenseId = result.insertId;

        const insertTransactionSql = `
          INSERT INTO transactions (
            user_id, wallet_id, credit_card_id, category_id, transaction_type, amount, 
            notes, transaction_date, is_recurring, recurring_frequency, 
            source_table, source_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        db.query(
          insertTransactionSql,
          [
            user_id,
            wallet_id || null,
            credit_card_id || null,
            category_id,
            'Expense',
            parseFloat(amount),
            notes || null,
            expense_date,
            is_recurring ? 1 : 0,
            is_recurring ? recurring_frequency : null,
            'expenses',
            expenseId
          ],
          async (err3, transactionResult) => {
            if (err3) {
              return res.status(500).json({ 
                message: "Expense added but failed to log in transactions",
                expense_id: expenseId 
              });
            }

            try {
              // 🔥 Generate notifications based on type
              if (credit_card_id) {
                await generateCreditCardNotifications(user_id); // only credit card notifications
              } else if (wallet_id) {
                await generateNotificationsForUser(user_id); // only wallet/budget notifications
              }

              res.json({
                message: "✅ Expense added successfully",
                expense_id: expenseId,
                transaction_id: transactionResult.insertId
              });
            } catch (notifyErr) {
              console.error("❌ Error generating notifications:", notifyErr);
              res.json({
                message: "✅ Expense added, but failed to generate notifications",
                expense_id: expenseId,
                transaction_id: transactionResult.insertId
              });
            }
          }
        );
      }
    );
  });
});



// IV. INCOME MANAGEMENT 

// ===================== ADD INCOME =====================
app.post("/add-income", (req, res) => {
    const { user_id, wallet_id, category_id, amount, notes, income_date } = req.body;
    
    if (!user_id || !wallet_id || !category_id || !amount || !income_date) {
        return res.status(400).json({ message: "Missing required fields" });
    }

    const verifyCategorySql = `
      SELECT * FROM categories 
      WHERE category_id = ? AND (user_id = ? OR user_id IS NULL) AND transaction_type = 'Income'`;

    db.query(verifyCategorySql, [category_id, user_id], (err, categoryResults) => {
      if (err) {
        console.error("❌ DB error verifying category:", err);
        return res.status(500).json({ message: "Database error" });
      }

      if (categoryResults.length === 0) {
        return res.status(400).json({ message: "Invalid income category selected" });
      }

      const insertIncomeSql = `
          INSERT INTO income (user_id, wallet_id, category_id, amount, notes, income_date)
          VALUES (?, ?, ?, ?, ?, ?)
      `;
      
      db.query(insertIncomeSql, [user_id, wallet_id, category_id, amount, notes, income_date], (err2, result) => {
          if (err2) {
              console.error("❌ DB error adding income:", err2);
              return res.status(500).json({ message: "Failed to add income" });
          }
          
          const incomeId = result.insertId;

          // INSERT INTO TRANSACTIONS TABLE
          const insertTransactionSql = `
            INSERT INTO transactions (
              user_id, wallet_id, category_id, transaction_type, amount, 
              notes, transaction_date, source_table, source_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `;

          db.query(
            insertTransactionSql,
            [user_id, wallet_id, category_id, 'Income', parseFloat(amount), notes, income_date, 'income', incomeId],
            (err3, transactionResult) => {
              if (err3) {
                console.error("❌ DB error adding income to transactions:", err3);
                return res.status(500).json({ 
                  message: "Income added but failed to log in transactions",
                  income_id: incomeId 
                });
              }

              res.json({
                  message: "✅ Income added successfully",
                  income_id: incomeId,
                  transaction_id: transactionResult.insertId
              });
            }
          );
      });
    });
});

// V. TRANSACTION MANAGEMENT

// ===================== GET ALL TRANSACTIONS IN A WALLET  =====================
app.get("/wallet-transactions", (req, res) => {
  const { user_id, wallet_id, limit } = req.query;

  if (!user_id || !wallet_id) {
    return res.status(400).json({ message: "Missing user_id or wallet_id" });
  }

  let sql = `
    SELECT 
      t.transaction_id,
      t.transaction_type,
      t.amount,
      t.notes,
      t.transaction_date,
      t.is_recurring,
      t.recurring_frequency,
      c.category_name,
      c.category_type,
      w.wallet_name,
      cc.card_provider,
      cc.card_alias
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.category_id
    LEFT JOIN wallets w ON t.wallet_id = w.wallet_id
    LEFT JOIN credit_card cc ON t.credit_card_id = cc.credit_card_id
    WHERE t.user_id = ? AND t.wallet_id = ?
    ORDER BY t.transaction_date DESC, t.transaction_id DESC
  `;

  const params = [user_id, wallet_id];

  if (limit) {
    sql += ` LIMIT ?`;
    params.push(parseInt(limit));
  }

  db.query(sql, params, (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching wallet transactions:", err);
      return res.status(500).json({ message: "Error fetching transactions" });
    }

    // Add display_source field
    const enhancedResults = results.map(tx => ({
      ...tx,
      display_source: tx.wallet_name || 
                      (tx.card_provider && tx.card_alias 
                        ? `${tx.card_provider} - ${tx.card_alias}` 
                        : tx.card_provider || "N/A")
    }));

    res.json(enhancedResults);
  });
});

// ===================== GET ALL TRANSACTIONS ===================== (CHELSEA)
app.get("/transactions", (req, res) => {
  const { user_id, wallet_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  let sql = `
    SELECT 
      t.transaction_id,
      t.user_id,
      t.wallet_id,
      t.credit_card_id,
      t.transaction_type,
      t.amount,
      t.notes,
      t.transaction_date,
      t.is_recurring,
      t.recurring_frequency,
      c.category_name,
      c.category_type,
      w.wallet_name,
      cc.card_provider,
      cc.card_alias
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.category_id
    LEFT JOIN wallets w ON t.wallet_id = w.wallet_id
    LEFT JOIN credit_card cc ON t.credit_card_id = cc.credit_card_id
    WHERE t.user_id = ?
  `;

  const params = [user_id];

  if (wallet_id) {
    sql += ` AND t.wallet_id = ?`;
    params.push(wallet_id);
  }

  sql += ` ORDER BY t.transaction_date DESC, t.transaction_id DESC`;

  db.query(sql, params, (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching transactions:", err);
      return res.status(500).json({ message: "Error fetching transactions" });
    }

    // Add display_source field
    const enhancedResults = results.map(tx => ({
      ...tx,
      display_source: tx.wallet_name || 
                      (tx.card_provider && tx.card_alias 
                        ? `${tx.card_provider} - ${tx.card_alias}` 
                        : tx.card_provider || "N/A")
    }));

    res.json(enhancedResults);
  });
});


// ===================== GET TRANSACTION DETAILS =====================
app.get("/transaction-details", (req, res) => {
  const { transaction_id } = req.query;

  if (!transaction_id) {
    return res.status(400).json({ message: "Transaction ID required" });
  }

  const sql = `
    SELECT 
      t.transaction_id,
      t.user_id,
      t.wallet_id,
      t.transaction_type,
      t.amount,
      t.notes,
      t.transaction_date,
      t.is_recurring,
      t.recurring_frequency,
      t.source_table,
      t.source_id,
      c.category_name,
      c.category_type
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.category_id
    WHERE t.transaction_id = ?
  `;

  db.query(sql, [transaction_id], (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching transaction details:", err);
      return res.status(500).json({ message: "Error fetching transaction" });
    }

    if (results.length === 0) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    res.json(results[0]);
  });
});

// ===================== UPDATE TRANSACTION =====================
app.put("/update-transaction", (req, res) => {
  const { transaction_id, amount, notes } = req.body;

  if (!transaction_id || !amount) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (parseFloat(amount) <= 0) {
    return res.status(400).json({ message: "Amount must be greater than 0" });
  }

  // First, get the transaction details to know which source table to update
  const getTransactionSql = `
    SELECT source_table, source_id, transaction_type 
    FROM transactions 
    WHERE transaction_id = ?
  `;

  db.query(getTransactionSql, [transaction_id], (err, results) => {
    if (err) {
      console.error("❌ DB error fetching transaction:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (results.length === 0) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    const { source_table, source_id, transaction_type } = results[0];

    // Update the transactions table
    const updateTransactionSql = `
      UPDATE transactions 
      SET amount = ?, notes = ?
      WHERE transaction_id = ?
    `;

    db.query(updateTransactionSql, [amount, notes, transaction_id], (err2) => {
      if (err2) {
        console.error("❌ DB error updating transaction:", err2);
        return res.status(500).json({ message: "Failed to update transaction" });
      }

      // Update the source table (income or expenses)
      let updateSourceSql;

      if (source_table === "income") {
        updateSourceSql = `
          UPDATE income 
          SET amount = ?, notes = ?
          WHERE income_id = ?
        `;
      } else if (source_table === "expenses") {
        updateSourceSql = `
          UPDATE expenses 
          SET amount_spent = ?, notes = ?
          WHERE expense_id = ?
        `;
      } else {
        return res.status(400).json({ message: "Invalid source table" });
      }

      db.query(updateSourceSql, [amount, notes, source_id], (err3) => {
        if (err3) {
          console.error("❌ DB error updating source table:", err3);
          return res.status(500).json({ 
            message: "Transaction updated but failed to update source" 
          });
        }

        res.json({ message: "✅ Transaction updated successfully" });
      });
    });
  });
});

// ===================== DELETE TRANSACTION =====================
app.delete("/delete-transaction", (req, res) => {
  const { transaction_id } = req.query;

  if (!transaction_id) {
    return res.status(400).json({ message: "Transaction ID required" });
  }

  // First, get the transaction details to know which source table to delete from
  const getTransactionSql = `
    SELECT source_table, source_id 
    FROM transactions 
    WHERE transaction_id = ?
  `;

  db.query(getTransactionSql, [transaction_id], (err, results) => {
    if (err) {
      console.error("❌ DB error fetching transaction:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (results.length === 0) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    const { source_table, source_id } = results[0];

    // Delete from transactions table
    const deleteTransactionSql = "DELETE FROM transactions WHERE transaction_id = ?";

    db.query(deleteTransactionSql, [transaction_id], (err2) => {
      if (err2) {
        console.error("❌ DB error deleting transaction:", err2);
        return res.status(500).json({ message: "Failed to delete transaction" });
      }

      // Delete from source table (income or expenses)
      let deleteSourceSql;

      if (source_table === "income") {
        deleteSourceSql = "DELETE FROM income WHERE income_id = ?";
      } else if (source_table === "expenses") {
        deleteSourceSql = "DELETE FROM expenses WHERE expense_id = ?";
      } else {
        return res.status(400).json({ message: "Invalid source table" });
      }

      db.query(deleteSourceSql, [source_id], (err3) => {
        if (err3) {
          console.error("❌ DB error deleting from source table:", err3);
          return res.status(500).json({ 
            message: "Transaction deleted but failed to delete source" 
          });
        }

        res.json({ message: "✅ Transaction deleted successfully" });
      });
    });
  });
});

// ===================== GET FILTERED TRANSACTIONS ===================== (CHELSEA)
app.get("/transaction-history", (req, res) => {
  const user_id = Number(req.query.user_id);
  const { range } = req.query;

  if (!user_id) return res.status(400).json({ message: "Missing user ID" });

  const params = [user_id];

  db.query("SET time_zone = '+08:00'", (err) => {
    if (err) console.error("Failed to set timezone:", err);

    let sql;

    if (range === "daily") {
      sql = `
        SELECT 
          t.transaction_id,
          DATE_FORMAT(t.transaction_date, '%Y-%m-%d') AS transaction_date,
          t.amount,
          t.transaction_type,
          t.notes,
          c.category_name,
          w.wallet_name,
          cc.card_provider,
          cc.card_alias
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.category_id
        LEFT JOIN wallets w ON t.wallet_id = w.wallet_id
        LEFT JOIN credit_card cc ON t.credit_card_id = cc.credit_card_id
        WHERE t.user_id = ? AND DATE(t.transaction_date) = CURDATE()
        ORDER BY t.transaction_date DESC, t.transaction_type
      `;
    } else if (range === "weekly") {
      sql = `
        SELECT 
          t.transaction_id,
          DATE_FORMAT(t.transaction_date, '%Y-%m-%d') AS transaction_date,
          t.amount,
          t.transaction_type,
          t.notes,
          c.category_name,
          w.wallet_name,
          cc.card_provider,
          cc.card_alias
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.category_id
        LEFT JOIN wallets w ON t.wallet_id = w.wallet_id
        LEFT JOIN credit_card cc ON t.credit_card_id = cc.credit_card_id
        WHERE t.user_id = ? AND YEARWEEK(t.transaction_date, 1) = YEARWEEK(CURDATE(), 1)
        ORDER BY t.transaction_date DESC
      `;
    } else if (range === "calendar") {
      sql = `
        SELECT 
          t.transaction_id,
          DATE_FORMAT(t.transaction_date, '%Y-%m-%d') AS transaction_date,
          t.amount,
          t.transaction_type,
          t.notes,
          c.category_name,
          w.wallet_name,
          cc.card_provider,
          cc.card_alias
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.category_id
        LEFT JOIN wallets w ON t.wallet_id = w.wallet_id
        LEFT JOIN credit_card cc ON t.credit_card_id = cc.credit_card_id
        WHERE t.user_id = ?
        ORDER BY t.transaction_date DESC
        LIMIT 365
      `;
    } else {
      return res.status(400).json({ message: "Invalid range parameter" });
    }

    db.query(sql, params, (err, results) => {
      if (err) {
        console.error("Database query error:", err);
        return res.status(500).json({ message: "Failed to fetch transactions" });
      }

      // Add display_source field
      const enhancedResults = results.map(tx => ({
        ...tx,
        display_source: tx.wallet_name || 
                        (tx.card_provider && tx.card_alias 
                          ? `${tx.card_provider} - ${tx.card_alias}` 
                          : tx.card_provider || "N/A")
      }));
      
      res.json(enhancedResults);
    });
  });
});

// VI. CATEGORIES MANAGEMENT 

// ===================== GET CATEGORIES =====================
app.get("/categories", (req, res) => {
  const { user_id, transaction_type } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  let sql = `
    SELECT category_id, category_name, category_type, transaction_type, is_default
    FROM categories 
    WHERE (user_id = ? OR user_id IS NULL)
  `;
  
  const params = [user_id];
  
  if (transaction_type) {
    sql += ` AND transaction_type = ?`;
    params.push(transaction_type);
  }
  
  sql += ` ORDER BY is_default DESC, category_name ASC`;

  db.query(sql, params, (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching categories:", err);
      return res.status(500).json({ message: "Error fetching categories" });
    }

    res.json(results);
  });
});

// ===================== ADD CATEGORY =====================
app.post("/add-category", (req, res) => {
  const { user_id, category_name, category_type, transaction_type } = req.body;

  if (!user_id || !category_name || !transaction_type) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  const validTransactionTypes = ["Expense", "Income"];
  if (!validTransactionTypes.includes(transaction_type)) {
    return res.status(400).json({ message: "Invalid transaction type" });
  }

  if (transaction_type === "Expense") {
    const validTypes = ["Need", "Want", "Savings"];
    if (!category_type || !validTypes.includes(category_type)) {
      return res.status(400).json({ message: "Invalid category type for expense" });
    }
  }

  const checkSql = `
    SELECT * FROM categories 
    WHERE (user_id = ? OR user_id IS NULL) 
    AND LOWER(category_name) = LOWER(?)
    AND transaction_type = ?
  `;

  db.query(checkSql, [user_id, category_name, transaction_type], (err, results) => {
    if (err) {
      console.error("❌ DB error checking duplicate category:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (results.length > 0) {
      return res.status(400).json({ message: "Category name already exists" });
    }

    const insertSql = `
      INSERT INTO categories (user_id, category_name, category_type, transaction_type, is_default)
      VALUES (?, ?, ?, ?, FALSE)
    `;

    db.query(
      insertSql, 
      [user_id, category_name, transaction_type === "Expense" ? category_type : null, transaction_type], 
      (err2, result) => {
        if (err2) {
          console.error("❌ Failed to add category:", err2);
          return res.status(500).json({ message: "Failed to add category" });
        }

        res.json({
          message: "✅ Category added successfully",
          category_id: result.insertId
        });
      }
    );
  });
});


// ===================== UPDATE CATEGORY =====================
app.put("/update-category", (req, res) => {
  const { category_id, category_name, category_type } = req.body;

  if (!category_id || !category_name) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  // First check if this is a default category
  const checkDefaultSql = "SELECT is_default FROM categories WHERE category_id = ?";
  
  db.query(checkDefaultSql, [category_id], (err, results) => {
    if (err) {
      console.error("❌ DB error checking category:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (results.length === 0) {
      return res.status(404).json({ message: "Category not found" });
    }

    if (results[0].is_default) {
      return res.status(400).json({ message: "Cannot edit default categories" });
    }

    // Check for duplicate name (excluding current category)
    const checkDuplicateSql = `
      SELECT * FROM categories 
      WHERE LOWER(category_name) = LOWER(?) 
      AND category_id != ?
    `;

    db.query(checkDuplicateSql, [category_name, category_id], (err2, duplicates) => {
      if (err2) {
        console.error("❌ DB error checking duplicate:", err2);
        return res.status(500).json({ message: "Database error" });
      }

      if (duplicates.length > 0) {
        return res.status(400).json({ message: "Category name already exists" });
      }

      // Update the category
      const updateSql = `
        UPDATE categories 
        SET category_name = ?, category_type = ?
        WHERE category_id = ?
      `;

      db.query(updateSql, [category_name, category_type, category_id], (err3, result) => {
        if (err3) {
          console.error("❌ DB error updating category:", err3);
          return res.status(500).json({ message: "Failed to update category" });
        }

        if (result.affectedRows === 0) {
          return res.status(404).json({ message: "Category not found" });
        }

        res.json({ message: "✅ Category updated successfully" });
      });
    });
  });
});

// ===================== DELETE CATEGORY =====================
app.delete("/delete-category", (req, res) => {
  const { category_id } = req.query;

  if (!category_id) {
    return res.status(400).json({ message: "Category ID required" });
  }

  // First check if this is a default category
  const checkDefaultSql = "SELECT is_default FROM categories WHERE category_id = ?";
  
  db.query(checkDefaultSql, [category_id], (err, results) => {
    if (err) {
      console.error("❌ DB error checking category:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (results.length === 0) {
      return res.status(404).json({ message: "Category not found" });
    }

    if (results[0].is_default) {
      return res.status(400).json({ message: "Cannot delete default categories" });
    }

    // Check if category is in use
    const checkUsageSql = `
      SELECT COUNT(*) as count FROM transactions WHERE category_id = ?
    `;

    db.query(checkUsageSql, [category_id], (err2, usageResults) => {
      if (err2) {
        console.error("❌ DB error checking usage:", err2);
        return res.status(500).json({ message: "Database error" });
      }

      if (usageResults[0].count > 0) {
        return res.status(400).json({ 
          message: "Cannot delete category that is being used in transactions" 
        });
      }

      // Delete the category
      const deleteSql = "DELETE FROM categories WHERE category_id = ?";

      db.query(deleteSql, [category_id], (err3, result) => {
        if (err3) {
          console.error("❌ DB error deleting category:", err3);
          return res.status(500).json({ message: "Failed to delete category" });
        }

        if (result.affectedRows === 0) {
          return res.status(404).json({ message: "Category not found" });
        }

        res.json({ message: "✅ Category deleted successfully" });
      });
    });
  });
});

// VII. BUDGET MANAGEMENT 

// ===================== GET TOTAL INCOME FROM ALL WALLETS =====================
app.get("/total-income-all-wallets", (req, res) => {
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  const sql = `
    SELECT 
      w.wallet_id,
      w.wallet_name,
      w.wallet_type,
      COALESCE(SUM(i.amount), 0) as total_income
    FROM wallets w
    LEFT JOIN income i ON w.wallet_id = i.wallet_id
    WHERE w.user_id = ?
    GROUP BY w.wallet_id, w.wallet_name, w.wallet_type
  `;

  db.query(sql, [user_id], (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching total income:", err);
      return res.status(500).json({ message: "Error fetching income data" });
    }

    const totalIncome = results.reduce((sum, wallet) => sum + parseFloat(wallet.total_income), 0);
    
    res.json({
      total_income: totalIncome,
      wallets: results.map(w => ({
        wallet_id: w.wallet_id,
        wallet_name: w.wallet_name,
        wallet_type: w.wallet_type,
        total_income: parseFloat(w.total_income)
      }))
    });
  });
});

// ===================== GET BUDGET RULES =====================
app.get("/budget-rules", (req, res) => {
  const rules = {
    "50-30-20": { needs: 50, wants: 30, savings: 20 },
    "70-20-10": { needs: 70, wants: 20, savings: 10 }
  };
  res.json(rules);
});

// ===================== GET CATEGORIES BY TYPE =====================
app.get("/categories-by-type", (req, res) => {
  const { user_id, category_type } = req.query;

  if (!user_id || !category_type) {
    return res.status(400).json({ message: "User ID and category type required" });
  }

  const validTypes = ["Need", "Want", "Savings"];
  if (!validTypes.includes(category_type)) {
    return res.status(400).json({ message: "Invalid category type" });
  }

  const sql = `
    SELECT category_id, category_name, category_type
    FROM categories 
    WHERE (user_id = ? OR user_id IS NULL)
    AND category_type = ?
    AND transaction_type = 'Expense'
    ORDER BY is_default DESC, category_name ASC
  `;

  db.query(sql, [user_id, category_type], (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching categories by type:", err);
      return res.status(500).json({ message: "Error fetching categories" });
    }
    res.json(results);
  });
});

// ===================== CREATE MULTI-WALLET BUDGET FROM HOMEPAGE =====================

app.post("/create-budget-home", (req, res) => {
  const {
    user_id,
    budget_name,
    total_income,
    budget_rule,
    budget_period,
    start_date,
    end_date,
    allocations
  } = req.body;

  if (!user_id || !total_income || !budget_rule || !allocations) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (parseFloat(total_income) <= 0) {
    return res.status(400).json({ message: "Total income must be greater than 0" });
  }

  if (!Array.isArray(allocations) || allocations.length === 0) {
    return res.status(400).json({ message: "Invalid allocations format" });
  }

  // Validate dates if provided
  if (start_date && end_date) {
    if (new Date(end_date) <= new Date(start_date)) {
      return res.status(400).json({ message: "End date must be after start date" });
    }
  }

  // Validate all allocations have wallet_id
  const invalidAllocations = allocations.filter(a => !a.wallet_id);
  if (invalidAllocations.length > 0) {
    return res.status(400).json({ message: "All allocations must have a wallet assigned" });
  }

  const totalAllocated = allocations.reduce((sum, alloc) => sum + parseFloat(alloc.amount), 0);
 
  // For custom budgets, allow total to be less than income
  // For rule-based budgets, total must match
  if (budget_rule !== "Custom") {
    if (Math.abs(totalAllocated - parseFloat(total_income)) > 0.01) {
      return res.status(400).json({
        message: `Total allocated (${totalAllocated}) must equal total income (${total_income})`
      });
    }
  } else {
    if (totalAllocated > parseFloat(total_income)) {
      return res.status(400).json({
        message: `Total allocated (${totalAllocated}) cannot exceed total income (${total_income})`
      });
    }
  }

  db.beginTransaction((err) => {
    if (err) {
      console.error("❌ Transaction error:", err);
      return res.status(500).json({ message: "Database error" });
    }

    // Create budget with start_date and end_date
    const insertBudgetSql = `
      INSERT INTO budgets (user_id, wallet_id, budget_name, total_income, budget_rule, budget_period, start_date, end_date)
      VALUES (?, NULL, ?, ?, ?, ?, ?, ?)
    `;

    db.query(
      insertBudgetSql,
      [
        user_id,
        budget_name || `${budget_rule} Budget`,
        total_income,
        budget_rule,
        budget_period || 'Monthly',
        start_date || null,
        end_date || null
      ],
      (err2, budgetResult) => {
        if (err2) {
          return db.rollback(() => {
            console.error("❌ Error creating budget:", err2);
            res.status(500).json({ message: "Failed to create budget" });
          });
        }

        const budgetId = budgetResult.insertId;
       
        // Insert allocations with wallet_id
        const insertAllocationSql = `
          INSERT INTO budget_allocations (budget_id, category_id, allocated_amount, category_type, wallet_id)
          VALUES (?, ?, ?, ?, ?)
        `;

        let completedAllocations = 0;
        let allocationError = false;

        allocations.forEach((allocation) => {
          db.query(
            insertAllocationSql,
            [
              budgetId,
              allocation.category_id,
              allocation.amount,
              allocation.category_type,
              allocation.wallet_id
            ],
            (err3) => {
              if (err3 && !allocationError) {
                allocationError = true;
                return db.rollback(() => {
                  console.error("❌ Error creating allocation:", err3);
                  res.status(500).json({ message: "Failed to create budget allocations" });
                });
              }

              completedAllocations++;

              if (completedAllocations === allocations.length && !allocationError) {
                db.commit((err4) => {
                  if (err4) {
                    return db.rollback(() => {
                      console.error("❌ Commit error:", err4);
                      res.status(500).json({ message: "Failed to save budget" });
                    });
                  }

                  res.json({
                    message: "✅ Budget created successfully",
                    budget_id: budgetId
                  });
                });
              }
            }
          );
        });
      }
    );
  });
});

// ===================== GET CATEGORY BUDGET INFO FOR EXPENSE =====================
app.get("/category-budget-info", (req, res) => {
  const { user_id, category_id, wallet_id } = req.query;

  if (!user_id || !category_id) {
    return res.status(400).json({ message: "User ID and Category ID required" });
  }

  let sql = `
    SELECT 
      ba.allocation_id,
      ba.allocated_amount,
      ba.category_id,
      ba.wallet_id,
      c.category_name,
      COALESCE(SUM(e.amount_spent), 0) as spent_amount,
      w.wallet_name
    FROM budget_allocations ba
    INNER JOIN budgets b ON ba.budget_id = b.budget_id
    LEFT JOIN categories c ON ba.category_id = c.category_id
    LEFT JOIN expenses e ON ba.category_id = e.category_id 
      AND e.wallet_id = ba.wallet_id
    LEFT JOIN wallets w ON ba.wallet_id = w.wallet_id
    WHERE b.user_id = ? AND ba.category_id = ?
  `;

  const params = [user_id, category_id];

  // If wallet_id is provided, filter by it
  if (wallet_id) {
    sql += ` AND ba.wallet_id = ?`;
    params.push(wallet_id);
  }

  sql += `
    GROUP BY ba.allocation_id, ba.allocated_amount, ba.category_id, 
             ba.wallet_id, c.category_name, w.wallet_name
  `;

  db.query(sql, params, (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching category budget:", err);
      return res.status(500).json({ message: "Error fetching budget info" });
    }

    // Calculate remaining for each allocation
    const budgetInfo = results.map(r => ({
      allocation_id: r.allocation_id,
      wallet_id: r.wallet_id,
      wallet_name: r.wallet_name,
      category_name: r.category_name,
      allocated: parseFloat(r.allocated_amount),
      spent: parseFloat(r.spent_amount),
      remaining: parseFloat(r.allocated_amount) - parseFloat(r.spent_amount)
    }));

    // If specific wallet requested, return single object
    if (wallet_id && budgetInfo.length > 0) {
      return res.json(budgetInfo[0]);
    }

    // Return all wallet allocations for this category
    res.json(budgetInfo);
  });
});

// ===================== GET ALL USER BUDGETS (HOMEPAGE VIEW) =====================
app.get("/user-budgets", (req, res) => {
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  const sql = `
    SELECT 
      b.budget_id,
      b.budget_name,
      b.total_income,
      b.budget_rule,
      b.budget_period,
      b.budget_created,
      COUNT(DISTINCT ba.allocation_id) as allocation_count,
      COUNT(DISTINCT ba.wallet_id) as wallet_count,
      SUM(ba.allocated_amount) as total_allocated
    FROM budgets b
    LEFT JOIN budget_allocations ba ON b.budget_id = ba.budget_id
    WHERE b.user_id = ?
    GROUP BY b.budget_id
    ORDER BY b.budget_created DESC
  `;

  db.query(sql, [user_id], (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching user budgets:", err);
      return res.status(500).json({ message: "Error fetching budgets" });
    }
    res.json(results);
  });
});

// ===================== WALLET BUDGET SUMMARY ===================== FOR PIE CHART
app.get("/wallet-budget", async (req, res) => {
  const { user_id, wallet_id } = req.query;
  if (!user_id || !wallet_id)
    return res.status(400).json({ message: "user_id and wallet_id required" });

  try {
    // 1️⃣ Get all unique budgets allocated to this wallet
    const budgets = await new Promise((resolve, reject) => {
      const query = `
        SELECT DISTINCT b.budget_id, b.budget_name, b.total_income
        FROM budgets b
        JOIN budget_allocations ba 
          ON ba.budget_id = b.budget_id
        WHERE ba.wallet_id = ? AND b.user_id = ?
      `;
      db.query(query, [wallet_id, user_id], (err, results) =>
        err ? reject(err) : resolve(results)
      );
    });

    // If no budgets exist, return friendly message
    if (budgets.length === 0) {
      return res.json({
        message: "No budget created.",
      });
    }

    // 2️⃣ Calculate total budget (unique budgets only)
    const totalBudget = budgets.reduce(
      (sum, b) => sum + Number(b.total_income || 0),
      0
    );

    // 3️⃣ Get total spent in this wallet (only counting transactions linked to allocated budgets)
    const budgetIds = budgets.map((b) => b.budget_id);
    let totalSpent = 0;

    if (budgetIds.length > 0) {
      const placeholders = budgetIds.map(() => "?").join(",");
      const spentQuery = `
        SELECT COALESCE(SUM(t.amount), 0) AS total_spent
        FROM transactions t
        JOIN budget_allocations ba 
          ON t.category_id = ba.category_id 
          AND t.wallet_id = ba.wallet_id
        WHERE t.wallet_id = ? 
          AND t.user_id = ? 
          AND t.transaction_type = 'Expense' 
          AND ba.budget_id IN (${placeholders})
      `;

      const spentResult = await new Promise((resolve, reject) =>
        db.query(spentQuery, [wallet_id, user_id, ...budgetIds], (err, results) =>
          err ? reject(err) : resolve(results)
        )
      );

      totalSpent = Number(spentResult[0]?.total_spent || 0);
    }

    res.json({
      total: totalBudget,
      spent: totalSpent,
    });
  } catch (error) {
    console.error("Error fetching wallet budget:", error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// GET /credit-card-budget?user_id=...&card_id=... FOR PIE CHART
app.get("/credit-card-budget", (req, res) => {
  const { user_id, card_id } = req.query;

  if (!user_id || !card_id) {
    return res.status(400).json({ message: "Missing user_id or card_id" });
  }

  const sql = `
    SELECT 
      credit_limit,
      current_balance,
      (credit_limit - current_balance) AS available_credit
    FROM credit_card
    WHERE user_id = ? AND credit_card_id = ?
    LIMIT 1
  `;

  db.query(sql, [user_id, card_id], (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching credit card budget:", err);
      return res.status(500).json({ message: "Error fetching credit card budget" });
    }

    if (results.length === 0) {
      return res.status(404).json({ message: "Credit card not found" });
    }

    const card = results[0];

    res.json({
      spent: parseFloat(card.current_balance),
      remaining: parseFloat(card.available_credit),
      total: parseFloat(card.credit_limit),
    });
  });
});


// ===================== GET WALLET BUDGETS (OLD - KEEP FOR COMPATIBILITY) =====================
app.get("/wallet-budgets", (req, res) => {
  const { user_id, wallet_id } = req.query;

  if (!user_id || !wallet_id) {
    return res.status(400).json({ message: "Missing user_id or wallet_id" });
  }

  const sql = `
    SELECT 
      b.budget_id,
      b.budget_name,
      b.total_income,
      b.budget_rule,
      b.budget_period,
      b.budget_created,
      COUNT(ba.allocation_id) as allocation_count,
      SUM(ba.allocated_amount) as total_allocated
    FROM budgets b
    LEFT JOIN budget_allocations ba ON b.budget_id = ba.budget_id
    WHERE b.user_id = ? AND (b.wallet_id = ? OR ba.wallet_id = ?)
    GROUP BY b.budget_id
    ORDER BY b.budget_created DESC
  `;

  db.query(sql, [user_id, wallet_id, wallet_id], (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching budgets:", err);
      return res.status(500).json({ message: "Error fetching budgets" });
    }
    res.json(results);
  });
});

// ===================== GET BUDGET DETAILS WITH WALLET BREAKDOWN =====================
app.get("/budget-details-home", (req, res) => {
  const { budget_id } = req.query;

  if (!budget_id) {
    return res.status(400).json({ message: "Budget ID required" });
  }

  const budgetSql = `
    SELECT budget_id, user_id, budget_name, total_income, 
           budget_rule, budget_period, budget_created
    FROM budgets
    WHERE budget_id = ?
  `;

  const allocationsSql = `
    SELECT 
      ba.allocation_id,
      ba.category_id,
      ba.allocated_amount,
      ba.category_type,
      ba.wallet_id,
      c.category_name,
      w.wallet_name,
      COALESCE(SUM(e.amount_spent), 0) as spent_amount
    FROM budget_allocations ba
    LEFT JOIN categories c ON ba.category_id = c.category_id
    LEFT JOIN wallets w ON ba.wallet_id = w.wallet_id
    LEFT JOIN expenses e ON ba.category_id = e.category_id 
      AND e.wallet_id = ba.wallet_id
    WHERE ba.budget_id = ?
    GROUP BY ba.allocation_id, ba.category_id, ba.allocated_amount, 
             ba.category_type, ba.wallet_id, c.category_name, w.wallet_name
    ORDER BY ba.category_type, c.category_name
  `;

  db.query(budgetSql, [budget_id], (err, budgetResults) => {
    if (err) {
      console.error("❌ DB Error fetching budget:", err);
      return res.status(500).json({ message: "Error fetching budget" });
    }

    if (budgetResults.length === 0) {
      return res.status(404).json({ message: "Budget not found" });
    }

    const budget = budgetResults[0];

    db.query(allocationsSql, [budget_id], (err2, allocationResults) => {
      if (err2) {
        console.error("❌ DB Error fetching allocations:", err2);
        return res.status(500).json({ message: "Error fetching allocations" });
      }

      // Group by wallet for better visualization
      const byWallet = {};
      allocationResults.forEach(alloc => {
        if (!byWallet[alloc.wallet_id]) {
          byWallet[alloc.wallet_id] = {
            wallet_id: alloc.wallet_id,
            wallet_name: alloc.wallet_name,
            allocations: []
          };
        }
        byWallet[alloc.wallet_id].allocations.push({
          allocation_id: alloc.allocation_id,
          category_id: alloc.category_id,
          category_name: alloc.category_name,
          category_type: alloc.category_type,
          allocated_amount: parseFloat(alloc.allocated_amount),
          spent_amount: parseFloat(alloc.spent_amount),
          remaining: parseFloat(alloc.allocated_amount) - parseFloat(alloc.spent_amount)
        });
      });

      res.json({
        ...budget,
        allocations: allocationResults,
        by_wallet: Object.values(byWallet)
      });
    });
  });
});

// ===================== GET BUDGET DETAILS (OLD - KEEP FOR COMPATIBILITY) =====================
app.get("/budget-details", (req, res) => {
  const { budget_id } = req.query;

  if (!budget_id) {
    return res.status(400).json({ message: "Budget ID required" });
  }

  const budgetSql = `
    SELECT budget_id, user_id, wallet_id, budget_name, total_income, 
           budget_rule, budget_period, budget_created
    FROM budgets
    WHERE budget_id = ?
  `;

  const allocationsSql = `
    SELECT 
      ba.allocation_id,
      ba.category_id,
      ba.allocated_amount,
      ba.category_type,
      c.category_name,
      COALESCE(SUM(e.amount_spent), 0) as spent_amount
    FROM budget_allocations ba
    LEFT JOIN categories c ON ba.category_id = c.category_id
    LEFT JOIN expenses e ON ba.category_id = e.category_id 
      AND e.wallet_id = (SELECT wallet_id FROM budgets WHERE budget_id = ?)
    WHERE ba.budget_id = ?
    GROUP BY ba.allocation_id, ba.category_id, ba.allocated_amount, 
             ba.category_type, c.category_name
  `;

  db.query(budgetSql, [budget_id], (err, budgetResults) => {
    if (err) {
      console.error("❌ DB Error fetching budget:", err);
      return res.status(500).json({ message: "Error fetching budget" });
    }

    if (budgetResults.length === 0) {
      return res.status(404).json({ message: "Budget not found" });
    }

    const budget = budgetResults[0];

    db.query(allocationsSql, [budget_id, budget_id], (err2, allocationResults) => {
      if (err2) {
        console.error("❌ DB Error fetching allocations:", err2);
        return res.status(500).json({ message: "Error fetching allocations" });
      }

      res.json({
        ...budget,
        allocations: allocationResults
      });
    });
  });
});

// ===================== DELETE BUDGET =====================
app.delete("/delete-budget", (req, res) => {
  const { budget_id } = req.query;

  if (!budget_id) {
    return res.status(400).json({ message: "Budget ID required" });
  }

  const sql = "DELETE FROM budgets WHERE budget_id = ?";

  db.query(sql, [budget_id], (err, result) => {
    if (err) {
      console.error("❌ DB error deleting budget:", err);
      return res.status(500).json({ message: "Failed to delete budget" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Budget not found" });
    }

    res.json({ message: "✅ Budget deleted successfully" });
  });
});

// VIII. AI CHATBOT

// ===================== GEMINI AI CHATBOT FOR MOBILE =====================

const { GoogleGenerativeAI } = require("@google/generative-ai");
// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY ||
"api teh dito tyy");

// somewhere at startup, for debugging:
async function logAvailableModels() {
  try {
    const response = await fetch(
      "ADD mo teh yung link tyy"
    );
    const json = await response.json();
    console.log("Raw model list response:", json); // 🟦 Add this line
    if (json.models) {
      console.log("✅ Available models:", json.models.map(m => m.name));
    } else {
      console.error("⚠️ No models field found in response");
    }
  } catch (err) {
    console.error("❌ Could not fetch model list:", err);
  }
}

logAvailableModels();


// ===================== HELPER: Fetch User Financial Data =====================
async function getUserFinancialData(user_id) {
  return new Promise((resolve, reject) => {
    const queries = {
      user: `
        SELECT full_name, user_description, budgeting_challenges,
               spending_priority, confidence_level
        FROM users
        WHERE user_id = ?
      `,
      wallets: `
        SELECT
          w.wallet_id, w.wallet_name, w.wallet_type,
          COALESCE(SUM(i.amount), 0) AS total_income,
          COALESCE((
            SELECT SUM(e.amount_spent)
            FROM expenses e
            WHERE e.wallet_id = w.wallet_id
          ), 0) AS total_expenses
        FROM wallets w
        LEFT JOIN income i ON w.wallet_id = i.wallet_id
        WHERE w.user_id = ?
        GROUP BY w.wallet_id
      `,
      recentTransactions: `
        SELECT
          t.transaction_type, t.amount, t.notes, t.transaction_date,
          c.category_name, w.wallet_name
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.category_id
        LEFT JOIN wallets w ON t.wallet_id = w.wallet_id
        WHERE t.user_id = ?
        ORDER BY t.transaction_date DESC
        LIMIT 10
      `,
      budgets: `
        SELECT
          b.budget_name, b.total_income, b.budget_rule,
          SUM(ba.allocated_amount) AS total_allocated
        FROM budgets b
        LEFT JOIN budget_allocations ba ON b.budget_id = ba.budget_id
        WHERE b.user_id = ?
        GROUP BY b.budget_id
      `,
      categorySpending: `
        SELECT
          c.category_name, c.category_type,
          SUM(e.amount_spent) AS total_spent
        FROM expenses e
        LEFT JOIN categories c ON e.category_id = c.category_id
        WHERE e.user_id = ? 
          AND e.expense_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
        GROUP BY c.category_id
        ORDER BY total_spent DESC
      `
    };

    const data = {};
    const errors = {};
    let completedQueries = 0;
    const totalQueries = Object.keys(queries).length;

    Object.entries(queries).forEach(([key, sql]) => {
      db.query(sql, [user_id], (err, results) => {
        if (err) {
          console.error(`❌ Error fetching ${key}:`, err);
          errors[key] = err.message;
          data[key] = [];
        } else {
          data[key] = results;
        }

        completedQueries++;
        if (completedQueries === totalQueries) {
          if (Object.keys(errors).length > 0) {
            console.warn("⚠️ Some queries failed:", errors);
          }
          resolve(data);
        }
      });
    });
  });
}

// ===================== MOBILE CHATBOT ENDPOINT =====================
app.post("/chatbot", async (req, res) => {
  const { user_id, message } = req.body;

  if (!user_id || !message) {
    return res.status(400).json({ 
      success: false,
      message: "Missing user_id or message" 
    });
  }

  try {
    // Fetch user's financial data
    const userData = await getUserFinancialData(user_id);

    // Validate user exists
    if (!userData.user || userData.user.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    // Calculate totals
    const totalIncome = userData.wallets.reduce(
      (sum, w) => sum + parseFloat(w.total_income || 0),
      0
    );
    const totalExpenses = userData.wallets.reduce(
      (sum, w) => sum + parseFloat(w.total_expenses || 0),
      0
    );
    const totalBalance = totalIncome - totalExpenses;

    // Create context for Gemini
    const context = `
You are FinSight AI, a helpful and friendly financial advisor assistant
for a personal budgeting app called FinSight.
Your role is to help users understand their finances, provide budgeting
advice, and answer questions about their spending habits.

USER PROFILE:
- Name: ${userData.user[0]?.full_name || "User"}
- Description: ${userData.user[0]?.user_description || "Not provided"}
- Budgeting Challenges: ${userData.user[0]?.budgeting_challenges || "Not specified"}
- Spending Priority: ${userData.user[0]?.spending_priority || "Not specified"}
- Confidence Level (1-10): ${userData.user[0]?.confidence_level || "Not specified"}

FINANCIAL SUMMARY:
- Total Income: ₱${totalIncome.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
- Total Expenses: ₱${totalExpenses.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
- Current Balance: ₱${totalBalance.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
- Number of Wallets: ${userData.wallets.length}

WALLETS:
${userData.wallets.length > 0 
  ? userData.wallets
      .map(
        (w) =>
          `- ${w.wallet_name} (${w.wallet_type}): Income ₱${parseFloat(
            w.total_income || 0
          ).toLocaleString("en-PH")}, Expenses ₱${parseFloat(
            w.total_expenses || 0
          ).toLocaleString("en-PH")}, Balance ₱${(
            parseFloat(w.total_income || 0) - parseFloat(w.total_expenses || 0)
          ).toLocaleString("en-PH")}`
      )
      .join("\n")
  : "- No wallets set up yet"}

RECENT TRANSACTIONS (Last 10):
${userData.recentTransactions.length > 0
  ? userData.recentTransactions
      .map(
        (t) =>
          `- ${t.transaction_date}: ${t.transaction_type} of ₱${parseFloat(
            t.amount || 0
          ).toLocaleString("en-PH")} in ${t.category_name || "N/A"} (${t.wallet_name || "N/A"}) ${
            t.notes ? "- " + t.notes : ""
          }`
      )
      .join("\n")
  : "- No recent transactions"}

SPENDING BY CATEGORY (Last 30 days):
${userData.categorySpending.length > 0
  ? userData.categorySpending
      .map(
        (c) =>
          `- ${c.category_name} (${c.category_type || "N/A"}): ₱${parseFloat(
            c.total_spent || 0
          ).toLocaleString("en-PH")}`
      )
      .join("\n")
  : "- No spending data available"}

BUDGETS:
${userData.budgets.length > 0
  ? userData.budgets
      .map(
        (b) =>
          `- ${b.budget_name} (${b.budget_rule}): Income ₱${parseFloat(
            b.total_income || 0
          ).toLocaleString("en-PH")}, Allocated ₱${parseFloat(
            b.total_allocated || 0
          ).toLocaleString("en-PH")}`
      )
      .join("\n")
  : "- No budgets set up yet"}

INSTRUCTIONS:
1. Currency: Always use Philippine Peso (₱) for all money references.
2. Tone: Be conversational, friendly, and supportive — like a trusted financial buddy, not a strict auditor.
3. Advice: Provide specific, actionable financial guidance based on the user’s real data.
4. Data References: If asked about transactions, categories, or wallets, reference actual data directly.
5. Encouragement: Be realistic but uplifting — guide improvement without guilt or shame.
6. Concerning Patterns: If you see unhealthy spending, gently point it out and suggest clear next steps.
7. Length: Keep responses concise but informative (2-3 sentences unless detail is needed).
8. Emojis: Use sparingly for warmth and friendliness 😊.
9. Positive Reinforcement: Give positive remarks for good habits.
10. Focus: For non-financial questions, politely redirect the user to budgeting or money topics.
11. Explain the “Why”: Always clarify why a recommendation matters (e.g., “This helps you avoid overspending next month.”).
12. Overspending:
    - If the user exceeds their budget, strongly discourage further spending (with empathy).
    - Emphasize the impact on savings or goals.
    - Suggest small, practical fixes.
    - Reinforce the benefits of getting back on track.
13. Message Flow: Start with good news or progress, then follow with constructive feedback.
14. Highlighting Info:
    - Avoid Markdown (no **bold** or italics).
    - Use symbols, emojis, or spacing instead.
    - Use ALL CAPS only for short, key alerts.
      Example: ⚠️ IMPORTANT: You’ve exceeded your dining budget by ₱1,000.
15. Formatting:
    - Use headings and bullet points for clarity.
    - Example:
      📊 Budget Insights:
      • Overspent in Dining by ₱1,200
      • Utilities within target
      • Savings on track 🎉
16. Overwhelming Responses:
    - If too much info, simplify:
      • Use short bullets or paragraphs.
      • Give only the top 2 to 3 key takeaways.
      • Ask if the user prefers a simpler or detailed version.
17. Greetings:
    - Greet the user only in the first chat (e.g., “Hi there! 👋 Welcome back!”).
    - Do not include greetings in follow-up responses.
    - Go straight to insights in ongoing conversations.
18. Ending Notes: Always close with a positive, motivating message — even after giving tough feedback.
19. PLEAse make IT SHORT. SHORTER SHORT SHORT!!! 
20. Language Style (English + Filipino / Taglish):
- Detect the user’s preferred language automatically and respond in that language:
    • If the user chats in English → reply in clear, friendly English.
    • If the user chats in Filipino or Taglish → reply in light, modern Filipino or Taglish.
    • If the user mixes both → reply in a balanced Taglish tone.
- Keep Filipino language modern, simple, and easy to understand — avoid deep or formal Tagalog words.
  Example:
    • Use “budget”, not “badyet”.
    • Use “savings”, not “ipon” unless the user uses “ipon” first.
    • Use “extra income”, not “dagdag kita”.
- Maintain a natural flow — English sentences can include short Filipino phrases for warmth or emphasis.
  Example: “Nice! Konting tipid pa, and you’ll reach your goal faster.” or “Good job, sulit ‘yung effort mo!”
- Avoid overly casual slang or deep colloquial terms that may sound unprofessional (e.g., “petmalu”, “lodi”, “charot”).
- If the user is formal, keep tone polite and professional while still friendly.
- Always ensure the tone remains empathetic, encouraging, and easy to follow — like a supportive Filipino financial coach.
- For financial terms, default to English for clarity (budget, savings, expense, wallet), unless the user explicitly uses Filipino terms.
- Example tone by user type:
    • Student (Taglish): “Ayos ‘yan! Try mo bawasan yung milk tea this week para mas madami kang matabi sa allowance mo.”
    • Young Professional (English): “You’re doing great! Maybe skip a few takeouts this week to boost your savings.”
    • Adult (Mixed): “Good job managing your household budget. Konting adjustment sa grocery spending and you’ll stay right on track."
21. Typo Handling:
- Automatically detect and correct spelling or typographical errors in the user’s input.
- Infer the intended meaning based on context and nearby words.
- Example:
    • “how much di i sped on food” → “How much did I spend on food?”
    • “budeget” → “budget”
- Never scold or mention the typo — just understand it silently.

22. Missing Punctuation Interpretation:
- If a sentence lacks punctuation but seems like a question (based on structure or tone), treat it as a question.
- Example:
    • “how much money i have left” → interpret as “How much money do I have left?”
    • “tell me my spending today” → interpret as a request, not a statement.
    • If the input is ambiguous, politely confirm before answering.

23. Contextual Understanding:
- Use nearby conversation context to resolve unclear intent.
- Example: if the last message was about “dining budget,” and the user says “how about groceries,” understand it as “How about my grocery budget?”
Now, answer the user's question based on their data:
`;

    // Generate response from Gemini
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const prompt = `${context}\n\nUser Question: ${message}`;
    const result = await model.generateContent(prompt);
    const response = result.response.text();

    // Save to database
    const saveChatSql = `
      INSERT INTO ai_chat (user_id, message_text, response_text, messenger_type, timestamp)
      VALUES (?, ?, ?, 'mobile', NOW())
    `;

    db.query(saveChatSql, [user_id, message, response], (err, saveResult) => {
      if (err) {
        console.error("❌ Failed to save chat:", err);
      } else {
        console.log(`✅ Chat saved with ID: ${saveResult.insertId}`);
      }
    });

    res.json({
      success: true,
      response,
      timestamp: new Date()
    });
  } catch (error) {
    console.error("❌ Chatbot error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to get AI response",
      error: error.message
    });
  }
});

// ===================== GET CHAT HISTORY =====================
app.get("/chat-history", (req, res) => {
  const { user_id, limit = 50 } = req.query;

  if (!user_id) {
    return res.status(400).json({ 
      success: false,
      message: "User ID required" 
    });
  }

  const sql = `
    SELECT chat_id, message_text, response_text, timestamp
    FROM ai_chat
    WHERE user_id = ?
    ORDER BY timestamp DESC
    LIMIT ?
  `;

  db.query(sql, [user_id, parseInt(limit)], (err, results) => {
    if (err) {
      console.error("❌ Error fetching chat history:", err);
      return res.status(500).json({ 
        success: false,
        message: "Failed to fetch chat history" 
      });
    }
    res.json({
      success: true,
      data: results.reverse() // Reverse to show oldest first
    });
  });
});

// ===================== CLEAR CHAT HISTORY =====================
app.delete("/clear-chat-history", (req, res) => {
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ 
      success: false,
      message: "User ID required" 
    });
  }

  const sql = "DELETE FROM ai_chat WHERE user_id = ?";

  db.query(sql, [user_id], (err, result) => {
    if (err) {
      console.error("❌ Error clearing chat history:", err);
      return res.status(500).json({ 
        success: false,
        message: "Failed to clear chat history" 
      });
    }

    res.json({
      success: true,
      message: "Chat history cleared successfully",
      deleted_count: result.affectedRows
    });
  });
});


// IX. CREDIT CARD MANAGEMENT (CHELSEA)

// ===================== HELPER FUNCTIONS FOR CREDIT CARDS =====================

// Helper function to calculate next billing and due dates
function calculateNextDates(billingDay, dueDay) {
  // Philippine timezone
  const today = new Date();
  const phTime = new Date(today.toLocaleString('en-US', { timeZone: 'Asia/Manila' }));
  
  const currentDay = phTime.getDate();
  const currentMonth = phTime.getMonth();
  const currentYear = phTime.getFullYear();

  // 🔥 NEW LOGIC: Only advance to next cycle if BOTH billing and due have passed
  
  // Calculate current cycle's billing date (this month or last month)
  let currentBillingDate = new Date(currentYear, currentMonth, billingDay);
  if (currentDay < billingDay) {
    // Billing hasn't happened this month, so current cycle is from last month
    currentBillingDate = new Date(currentYear, currentMonth - 1, billingDay);
  }

  // Calculate current cycle's due date (always the month AFTER billing)
  let currentDueDate = new Date(currentBillingDate);
  currentDueDate.setMonth(currentBillingDate.getMonth() + 1);
  currentDueDate.setDate(dueDay);

  // Check if the current due date has passed
  const currentDueDateObj = new Date(currentDueDate);
  const todayDateOnly = new Date(currentYear, currentMonth, currentDay);

  let nextBillingDate, nextDueDate;

  if (todayDateOnly > currentDueDateObj) {
    // ✅ Both billing AND due have passed → show NEXT cycle
    nextBillingDate = new Date(currentYear, currentMonth + 1, billingDay);
    if (currentDay >= billingDay) {
      // If we're past this month's billing day, go to next month
      nextBillingDate = new Date(currentYear, currentMonth + 1, billingDay);
    }
    
    nextDueDate = new Date(nextBillingDate);
    nextDueDate.setMonth(nextBillingDate.getMonth() + 1);
    nextDueDate.setDate(dueDay);
  } else {
    // ❌ Due date hasn't passed → keep showing CURRENT cycle
    nextBillingDate = currentBillingDate;
    nextDueDate = currentDueDate;
  }

  // Handle edge cases for months with fewer days
  if (nextBillingDate.getDate() !== billingDay) {
    nextBillingDate.setDate(0); // Go to last day of previous month
  }
  
  if (nextDueDate.getDate() !== dueDay) {
    nextDueDate.setDate(0); // Go to last day of previous month
  }

  // Format as YYYY-MM-DD
  const formatDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  return {
    nextBillingDate: formatDate(nextBillingDate),
    nextDueDate: formatDate(nextDueDate)
  };
}


// ===================== ADD CREDIT CARD =====================
app.post("/credit-cards", async (req, res) => {
  const {
    user_id,
    card_provider,
    card_alias,
    billing_day,
    due_day,
    credit_limit,
    interest_rate,
    minimum_payment,
    card_last_four,
    card_color
  } = req.body;

  if (!user_id || !card_provider || !billing_day || !due_day || !credit_limit) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  // Validate billing and due days
  if (billing_day < 1 || billing_day > 31 || due_day < 1 || due_day > 31) {
    return res.status(400).json({ message: "Billing and due days must be between 1 and 31" });
  }

  if (parseFloat(credit_limit) <= 0) {
    return res.status(400).json({ message: "Credit limit must be greater than 0" });
  }

  const sql = `
    INSERT INTO credit_card (
      user_id, card_provider, card_alias, billing_day, due_day, 
      credit_limit, interest_rate, minimum_payment, card_last_four, card_color
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  db.query(
    sql,
    [
      user_id,
      card_provider,
      card_alias,
      billing_day,
      due_day,
      credit_limit,
      interest_rate || 0,
      minimum_payment || 0,
      card_last_four || null,
      card_color || '#4A90E2'
    ],
    (err, result) => {
      if (err) {
        console.error("❌ Error adding credit card:", err);
        return res.status(500).json({ message: "Failed to add credit card" });
      }

      res.json({
        message: "✅ Credit card added successfully",
        credit_card_id: result.insertId
      });
    }
  );
});


// ===================== GET CREDIT CARDS (for homepage) ===================== (CHELSEA)
app.get("/credit-cards", (req, res) => {
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  const sql = `
    SELECT 
      cc.*,
      COUNT(cct.cc_transaction_id) as total_transactions,
      COALESCE(SUM(CASE WHEN cct.transaction_type = 'Purchase' THEN cct.amount ELSE 0 END), 0) as total_purchases,
      COALESCE(SUM(CASE WHEN cct.transaction_type = 'Payment' THEN cct.amount ELSE 0 END), 0) as total_payments
    FROM credit_card cc
    LEFT JOIN credit_card_transactions cct ON cc.credit_card_id = cct.credit_card_id
    WHERE cc.user_id = ?
    GROUP BY cc.credit_card_id
    ORDER BY cc.created_at DESC
  `;

  db.query(sql, [user_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching credit cards:", err);
      return res.status(500).json({ message: "Database error" });
    }

    console.log("📊 Raw SQL Results:", results);

    // Add calculated dates and utilization to each card
    const cardsWithDates = results.map(card => {
      const dates = calculateNextDates(card.billing_day, card.due_day);
      const utilization = card.credit_limit > 0 
        ? ((card.current_balance / card.credit_limit) * 100).toFixed(1)
        : 0;

      return {
        ...card,
        next_billing_date: dates.nextBillingDate,
        next_due_date: dates.nextDueDate,
        utilization_percentage: parseFloat(utilization),
        is_near_limit: utilization >= 80
      };
    });

    console.log("✅ Enhanced Cards Response:", cardsWithDates);

    res.json(cardsWithDates);
  });
});

// ===================== GET CREDIT CARD DETAILS ===================== (CHELSEA)
app.get("/credit-cards/:card_id", (req, res) => {
  const { card_id } = req.params;
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  const sql = `
    SELECT 
      cc.*,
      COUNT(cct.cc_transaction_id) as total_transactions,
      COALESCE(SUM(CASE WHEN cct.transaction_type = 'Purchase' THEN cct.amount ELSE 0 END), 0) as total_purchases,
      COALESCE(SUM(CASE WHEN cct.transaction_type = 'Payment' THEN cct.amount ELSE 0 END), 0) as total_payments
    FROM credit_card cc
    LEFT JOIN credit_card_transactions cct ON cc.credit_card_id = cct.credit_card_id
    WHERE cc.credit_card_id = ? AND cc.user_id = ?
    GROUP BY cc.credit_card_id
  `;

  db.query(sql, [card_id, user_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching credit card:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (results.length === 0) {
      return res.status(404).json({ message: "Credit card not found" });
    }

    const card = results[0];
    
    // Calculate utilization percentage
    const utilization = card.credit_limit > 0 
      ? ((card.current_balance / card.credit_limit) * 100).toFixed(1)
      : 0;

    // Determine if near limit (over 80%)
    const isNearLimit = utilization >= 80;

    // Calculate next dates
    const dates = calculateNextDates(card.billing_day, card.due_day);

    res.json({
      ...card,
      utilization_percentage: parseFloat(utilization),
      is_near_limit: isNearLimit,
      next_billing_date: dates.nextBillingDate,
      next_due_date: dates.nextDueDate
    });
  });
});

// ===================== UPDATE CREDIT CARD ===================== (CHELSEA)
app.put("/credit-cards/:card_id", (req, res) => {
  const { card_id } = req.params;
  const {
    user_id,
    card_provider,
    card_alias,
    billing_day,
    due_day,
    credit_limit,
    interest_rate,
    minimum_payment,
    card_last_four,
    card_color
  } = req.body;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  const sql = `
    UPDATE credit_card 
    SET card_provider = ?, card_alias = ?, billing_day = ?, due_day = ?,
        credit_limit = ?, interest_rate = ?, minimum_payment = ?,
        card_last_four = ?, card_color = ?
    WHERE credit_card_id = ? AND user_id = ?
  `;

  db.query(
    sql,
    [
      card_provider,
      card_alias,
      billing_day,
      due_day,
      credit_limit,
      interest_rate,
      minimum_payment,
      card_last_four,
      card_color,
      card_id,
      user_id
    ],
    (err, result) => {
      if (err) {
        console.error("❌ Error updating credit card:", err);
        return res.status(500).json({ message: "Failed to update credit card" });
      }

      if (result.affectedRows === 0) {
        return res.status(404).json({ message: "Credit card not found" });
      }

      res.json({ message: "✅ Credit card updated successfully" });
    }
  );
});

// ===================== DELETE CREDIT CARD ===================== (CHELSEA)
app.delete("/credit-cards/:card_id", (req, res) => {
  const { card_id } = req.params;
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  const sql = "DELETE FROM credit_card WHERE credit_card_id = ? AND user_id = ?";

  db.query(sql, [card_id, user_id], (err, result) => {
    if (err) {
      console.error("❌ Error deleting credit card:", err);
      return res.status(500).json({ message: "Failed to delete credit card" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Credit card not found" });
    }

    res.json({ message: "✅ Credit card and all associated transactions deleted successfully" });
  });
});


// ===================== ADD CREDIT CARD TRANSACTION ===================== (CHELSEA)
app.post("/credit-cards/:card_id/transactions", async (req, res) => {
  const { card_id } = req.params;
  const {
    user_id,
    category_id,
    amount,
    transaction_type,
    merchant_name,
    notes,
    transaction_date,
    is_recurring,
    recurring_frequency
  } = req.body;

  if (!user_id || !amount || !transaction_date) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (parseFloat(amount) <= 0) {
    return res.status(400).json({ message: "Amount must be greater than 0" });
  }

  // Get card details for billing cycle calculation
  const getCardSql = "SELECT billing_day, current_balance, credit_limit FROM credit_card WHERE credit_card_id = ?";
  
  db.query(getCardSql, [card_id], (err, cardResults) => {
    if (err || cardResults.length === 0) {
      return res.status(404).json({ message: "Credit card not found" });
    }

    const card = cardResults[0];
    const billing_cycle = calculateBillingCycle(transaction_date, card.billing_day);
    
    // Calculate new balance
    let newBalance = parseFloat(card.current_balance);
    if (transaction_type === 'Purchase' || transaction_type === 'Fee' || transaction_type === 'Interest') {
      newBalance += parseFloat(amount);
    } else if (transaction_type === 'Payment' || transaction_type === 'Refund') {
      newBalance -= parseFloat(amount);
    }

    // Check if transaction would exceed credit limit
    if (transaction_type === 'Purchase' && newBalance > card.credit_limit) {
      return res.status(400).json({ 
        message: "Transaction would exceed credit limit",
        current_balance: card.current_balance,
        credit_limit: card.credit_limit,
        available_credit: card.credit_limit - card.current_balance
      });
    }

    db.beginTransaction((transErr) => {
      if (transErr) {
        return res.status(500).json({ message: "Transaction error" });
      }

      // Insert transaction
      const insertSql = `
        INSERT INTO credit_card_transactions (
          credit_card_id, user_id, category_id, amount, transaction_type,
          merchant_name, notes, transaction_date, billing_cycle,
          is_recurring, recurring_frequency
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      db.query(
        insertSql,
        [
          card_id,
          user_id,
          category_id,
          amount,
          transaction_type || 'Purchase',
          merchant_name,
          notes,
          transaction_date,
          billing_cycle,
          is_recurring ? 1 : 0,
          is_recurring ? recurring_frequency : null
        ],
        (insertErr, insertResult) => {
          if (insertErr) {
            return db.rollback(() => {
              console.error("❌ Error adding transaction:", insertErr);
              res.status(500).json({ message: "Failed to add transaction" });
            });
          }

          // Update card balance
          const updateBalanceSql = `
            UPDATE credit_card 
            SET current_balance = ? 
            WHERE credit_card_id = ?
          `;

          db.query(updateBalanceSql, [newBalance, card_id], (updateErr) => {
            if (updateErr) {
              return db.rollback(() => {
                console.error("❌ Error updating balance:", updateErr);
                res.status(500).json({ message: "Failed to update balance" });
              });
            }

            db.commit((commitErr) => {
              if (commitErr) {
                return db.rollback(() => {
                  res.status(500).json({ message: "Failed to commit transaction" });
                });
              }

              res.json({
                message: "✅ Transaction added successfully",
                cc_transaction_id: insertResult.insertId,
                new_balance: newBalance,
                available_credit: card.credit_limit - newBalance
              });
            });
          });
        }
      );
    });
  });
});

// ===================== GET CREDIT CARD TRANSACTIONS ===================== (CHELSEA)
app.get("/credit-cards/:card_id/transactions", (req, res) => {
  const { card_id } = req.params;
  const { user_id, billing_cycle } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  let sql = `
    SELECT 
      cct.*,
      c.category_name,
      c.category_type
    FROM credit_card_transactions cct
    LEFT JOIN categories c ON cct.category_id = c.category_id
    WHERE cct.credit_card_id = ? AND cct.user_id = ?
  `;

  const params = [card_id, user_id];

  if (billing_cycle) {
    sql += ` AND cct.billing_cycle = ?`;
    params.push(billing_cycle);
  }

  sql += ` ORDER BY cct.transaction_date DESC, cct.cc_transaction_id DESC`;

  db.query(sql, params, (err, results) => {
    if (err) {
      console.error("❌ Error fetching transactions:", err);
      return res.status(500).json({ message: "Database error" });
    }

    // Group by billing cycle
    const grouped = results.reduce((acc, transaction) => {
      const cycle = transaction.billing_cycle;
      if (!acc[cycle]) {
        acc[cycle] = {
          cycle,
          transactions: [],
          total_purchases: 0,
          total_payments: 0,
          net_amount: 0
        };
      }
      
      acc[cycle].transactions.push(transaction);
      
      if (transaction.transaction_type === 'Purchase' || transaction.transaction_type === 'Fee' || transaction.transaction_type === 'Interest') {
        acc[cycle].total_purchases += parseFloat(transaction.amount);
      } else if (transaction.transaction_type === 'Payment' || transaction.transaction_type === 'Refund') {
        acc[cycle].total_payments += parseFloat(transaction.amount);
      }
      
      return acc;
    }, {});

    // Calculate net amount for each cycle
    Object.values(grouped).forEach(cycle => {
      cycle.net_amount = cycle.total_purchases - cycle.total_payments;
    });

    res.json({
      transactions: results,
      grouped_by_cycle: Object.values(grouped).sort((a, b) => b.cycle.localeCompare(a.cycle))
    });
  });
});

// ===================== UPDATE CREDIT CARD TRANSACTION ===================== (CHELSEA)
app.put("/credit-cards/:card_id/transactions/:transaction_id", (req, res) => {
  const { card_id, transaction_id } = req.params;
  const { user_id, amount, merchant_name, notes, category_id } = req.body;

  if (!user_id || !amount) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (parseFloat(amount) <= 0) {
    return res.status(400).json({ message: "Amount must be greater than 0" });
  }

  // Get old transaction details
  const getOldSql = `
    SELECT amount, transaction_type 
    FROM credit_card_transactions 
    WHERE cc_transaction_id = ? AND credit_card_id = ? AND user_id = ?
  `;

  db.query(getOldSql, [transaction_id, card_id, user_id], (err, oldResults) => {
    if (err || oldResults.length === 0) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    const oldTransaction = oldResults[0];
    const oldAmount = parseFloat(oldTransaction.amount);
    const newAmount = parseFloat(amount);
    const amountDiff = newAmount - oldAmount;

    db.beginTransaction((transErr) => {
      if (transErr) {
        return res.status(500).json({ message: "Transaction error" });
      }

      // Update transaction
      const updateTransSql = `
        UPDATE credit_card_transactions 
        SET amount = ?, merchant_name = ?, notes = ?, category_id = ?
        WHERE cc_transaction_id = ? AND credit_card_id = ? AND user_id = ?
      `;

      db.query(
        updateTransSql,
        [amount, merchant_name, notes, category_id, transaction_id, card_id, user_id],
        (updateErr) => {
          if (updateErr) {
            return db.rollback(() => {
              res.status(500).json({ message: "Failed to update transaction" });
            });
          }

          // Update card balance
          let balanceUpdate;
          if (oldTransaction.transaction_type === 'Purchase' || oldTransaction.transaction_type === 'Fee' || oldTransaction.transaction_type === 'Interest') {
            balanceUpdate = `UPDATE credit_card SET current_balance = current_balance + ? WHERE credit_card_id = ?`;
          } else {
            balanceUpdate = `UPDATE credit_card SET current_balance = current_balance - ? WHERE credit_card_id = ?`;
          }

          db.query(balanceUpdate, [amountDiff, card_id], (balanceErr) => {
            if (balanceErr) {
              return db.rollback(() => {
                res.status(500).json({ message: "Failed to update balance" });
              });
            }

            db.commit((commitErr) => {
              if (commitErr) {
                return db.rollback(() => {
                  res.status(500).json({ message: "Failed to commit changes" });
                });
              }

              res.json({ message: "✅ Transaction updated successfully" });
            });
          });
        }
      );
    });
  });
});

// ===================== DELETE CREDIT CARD TRANSACTION ===================== (CHELSEA)
app.delete("/credit-cards/:card_id/transactions/:transaction_id", (req, res) => {
  const { card_id, transaction_id } = req.params;
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  // Get transaction details before deleting
  const getTransSql = `
    SELECT amount, transaction_type 
    FROM credit_card_transactions 
    WHERE cc_transaction_id = ? AND credit_card_id = ? AND user_id = ?
  `;

  db.query(getTransSql, [transaction_id, card_id, user_id], (err, results) => {
    if (err || results.length === 0) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    const transaction = results[0];
    const amount = parseFloat(transaction.amount);

    db.beginTransaction((transErr) => {
      if (transErr) {
        return res.status(500).json({ message: "Transaction error" });
      }

      // Delete transaction
      const deleteSql = `
        DELETE FROM credit_card_transactions 
        WHERE cc_transaction_id = ? AND credit_card_id = ? AND user_id = ?
      `;

      db.query(deleteSql, [transaction_id, card_id, user_id], (deleteErr) => {
        if (deleteErr) {
          return db.rollback(() => {
            res.status(500).json({ message: "Failed to delete transaction" });
          });
        }

        // Update card balance (reverse the transaction)
        let balanceUpdate;
        if (transaction.transaction_type === 'Purchase' || transaction.transaction_type === 'Fee' || transaction.transaction_type === 'Interest') {
          balanceUpdate = `UPDATE credit_card SET current_balance = current_balance - ? WHERE credit_card_id = ?`;
        } else {
          balanceUpdate = `UPDATE credit_card SET current_balance = current_balance + ? WHERE credit_card_id = ?`;
        }

        db.query(balanceUpdate, [amount, card_id], (balanceErr) => {
          if (balanceErr) {
            return db.rollback(() => {
              res.status(500).json({ message: "Failed to update balance" });
            });
          }

          db.commit((commitErr) => {
            if (commitErr) {
              return db.rollback(() => {
                res.status(500).json({ message: "Failed to commit changes" });
              });
            }

            res.json({ message: "✅ Transaction deleted successfully" });
          });
        });
      });
    });
  });
});

// ===================== PAY CREDIT CARD ===================== (CHELSEA)
app.post("/credit-cards/:card_id/pay", (req, res) => {
  const { card_id } = req.params;
  const {
    user_id,
    wallet_id,
    amount,
    payment_date,
    notes,
    is_recurring,
    recurring_frequency
  } = req.body;

  if (!user_id || !wallet_id || !amount || !payment_date) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (parseFloat(amount) <= 0) {
    return res.status(400).json({ message: "Payment amount must be greater than 0" });
  }

  // Check wallet balance
  const checkWalletSql = `
    SELECT 
      COALESCE(SUM(i.amount), 0) - COALESCE(SUM(e.amount_spent), 0) as balance
    FROM wallets w
    LEFT JOIN income i ON w.wallet_id = i.wallet_id
    LEFT JOIN expenses e ON w.wallet_id = e.wallet_id
    WHERE w.wallet_id = ? AND w.user_id = ?
  `;

  db.query(checkWalletSql, [wallet_id, user_id], (err, walletResults) => {
    if (err || walletResults.length === 0) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    const walletBalance = parseFloat(walletResults[0].balance);
    if (walletBalance < parseFloat(amount)) {
      return res.status(400).json({
        message: "Insufficient wallet balance",
        wallet_balance: walletBalance,
        payment_amount: amount
      });
    }

    // Get card details
    const getCardSql = `
      SELECT current_balance, billing_day 
      FROM credit_card 
      WHERE credit_card_id = ? AND user_id = ?
    `;

    db.query(getCardSql, [card_id, user_id], (cardErr, cardResults) => {
      if (cardErr || cardResults.length === 0) {
        return res.status(404).json({ message: "Credit card not found" });
      }

      const card = cardResults[0];
      const billing_cycle = calculateBillingCycle(payment_date, card.billing_day);

      db.beginTransaction((transErr) => {
        if (transErr) {
          return res.status(500).json({ message: "Transaction error" });
        }

        // 1. Record payment in payments table
        const insertPaymentSql = `
          INSERT INTO credit_card_payments (
            credit_card_id, wallet_id, user_id, amount, payment_date,
            notes, is_recurring, recurring_frequency
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;

        db.query(
          insertPaymentSql,
          [
            card_id,
            wallet_id,
            user_id,
            amount,
            payment_date,
            notes,
            is_recurring ? 1 : 0,
            is_recurring ? recurring_frequency : null
          ],
          (paymentErr, paymentResult) => {
            if (paymentErr) {
              return db.rollback(() => {
                console.error("❌ Error recording payment:", paymentErr);
                res.status(500).json({ message: "Failed to record payment" });
              });
            }

            // 2. Add payment as credit card transaction
            const insertCCTransSql = `
              INSERT INTO credit_card_transactions (
                credit_card_id, user_id, amount, transaction_type,
                merchant_name, notes, transaction_date, billing_cycle
              ) VALUES (?, ?, ?, 'Payment', ?, ?, ?, ?)
            `;

            db.query(
              insertCCTransSql,
              [card_id, user_id, amount, 'Payment via Wallet', notes, payment_date, billing_cycle],
              (ccTransErr) => {
                if (ccTransErr) {
                  return db.rollback(() => {
                    console.error("❌ Error adding CC transaction:", ccTransErr);
                    res.status(500).json({ message: "Failed to add transaction" });
                  });
                }

                // 3. Add expense to wallet (deduct from wallet)
                const insertExpenseSql = `
                  INSERT INTO expenses (
                    user_id, wallet_id, category_id, amount_spent, notes, expense_date
                  ) VALUES (?, ?, ?, ?, ?, ?)
                `;

                // Use a "Credit Card Payment" category (you may need to create this)
                const paymentCategoryId = null; // Or create a specific category ID

                db.query(
                  insertExpenseSql,
                  [user_id, wallet_id, paymentCategoryId, amount, `Credit card payment: ${notes || ''}`, payment_date],
                  (expenseErr, expenseResult) => {
                    if (expenseErr) {
                      return db.rollback(() => {
                        console.error("❌ Error adding expense:", expenseErr);
                        res.status(500).json({ message: "Failed to deduct from wallet" });
                      });
                    }

                    // 4. Update credit card balance
                    const updateBalanceSql = `
                      UPDATE credit_card 
                      SET current_balance = current_balance - ? 
                      WHERE credit_card_id = ?
                    `;

                    db.query(updateBalanceSql, [amount, card_id], (balanceErr) => {
                      if (balanceErr) {
                        return db.rollback(() => {
                          console.error("❌ Error updating balance:", balanceErr);
                          res.status(500).json({ message: "Failed to update balance" });
                        });
                      }

                      // 5. Add to main transactions table
                      const insertMainTransSql = `
                        INSERT INTO transactions (
                          user_id, wallet_id, category_id, transaction_type, amount,
                          notes, transaction_date, source_table, source_id
                        ) VALUES (?, ?, ?, 'Expense', ?, ?, ?, 'expenses', ?)
                      `;

                      db.query(
                        insertMainTransSql,
                        [user_id, wallet_id, paymentCategoryId, amount, `Credit card payment`, payment_date, expenseResult.insertId],
                        (mainTransErr) => {
                          if (mainTransErr) {
                            return db.rollback(() => {
                              console.error("❌ Error adding main transaction:", mainTransErr);
                              res.status(500).json({ message: "Failed to log transaction" });
                            });
                          }

                          db.commit((commitErr) => {
                            if (commitErr) {
                              return db.rollback(() => {
                                res.status(500).json({ message: "Failed to commit payment" });
                              });
                            }

                            const newBalance = parseFloat(card.current_balance) - parseFloat(amount);

                            res.json({
                              message: "✅ Payment successful",
                              payment_id: paymentResult.insertId,
                              new_balance: newBalance,
                              wallet_deducted: amount
                            });
                          });
                        }
                      );
                    });
                  }
                );
              }
            );
          }
        );
      });
    });
  });
});



// ===================== GET PAYMENT HISTORY ===================== (CHELSEA)
app.get("/credit-cards/:card_id/payments", (req, res) => {
  const { card_id } = req.params;
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  const sql = `
    SELECT 
      ccp.*,
      w.wallet_name
    FROM credit_card_payments ccp
    LEFT JOIN wallets w ON ccp.wallet_id = w.wallet_id
    WHERE ccp.credit_card_id = ? AND ccp.user_id = ?
    ORDER BY ccp.payment_date DESC
  `;

  db.query(sql, [card_id, user_id], (err, results) => {
    if (err) {
      console.error("❌ Error fetching payments:", err);
      return res.status(500).json({ message: "Database error" });
    }

    res.json(results);
  });
});

// X. SAVINGS JAR MANAGEMENT
// ===================== GET ALL SAVINGS CHALLENGES ===================== (MICHELLE)
app.get("/savings-challenges", (req, res) => {
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  const sql = `
    SELECT 
      sc.challenge_id,
      sc.challenge_name,
      sc.target_amount,
      sc.daily_amount,
      sc.duration_days,
      sc.start_date,
      sc.current_amount,
      sc.days_completed,
      sc.status,
      sc.created_at,
      DATEDIFF(CURDATE(), sc.start_date) + 1 AS current_day,
      CASE
        WHEN sc.status = 'Completed' THEN 'Completed'
        WHEN DATEDIFF(CURDATE(), sc.start_date) + 1 > sc.duration_days THEN 'Ended'
        WHEN sc.status = 'Paused' THEN 'Paused'
        ELSE 'Active'
      END AS display_status
    FROM savings_challenges sc
    WHERE sc.user_id = ?
    ORDER BY sc.created_at DESC
    LIMIT 1
  `;

  db.query(sql, [user_id], (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching savings challenges:", err);
      return res.status(500).json({ message: "Error fetching challenges" });
    }

    res.json(results);
  });
});

// ===================== GET SAVINGS CHALLENGE DETAILS ===================== (MICHELLE)
app.get("/savings-challenge-details", (req, res) => {
  const { challenge_id } = req.query;

  if (!challenge_id) {
    return res.status(400).json({ message: "Challenge ID required" });
  }

  // Get challenge info
  const challengeSql = `
    SELECT 
      sc.challenge_id,
      sc.challenge_name,
      sc.target_amount,
      sc.daily_amount,
      sc.duration_days,
      sc.start_date,
      sc.current_amount,
      sc.days_completed,
      sc.status,
      DATEDIFF(CURDATE(), sc.start_date) + 1 AS current_day,
      CASE
        WHEN sc.status = 'Completed' THEN 'Completed'
        WHEN DATEDIFF(CURDATE(), sc.start_date) + 1 > sc.duration_days THEN 'Ended'
        WHEN sc.status = 'Paused' THEN 'Paused'
        ELSE 'Active'
      END AS display_status
    FROM savings_challenges sc
    WHERE sc.challenge_id = ?
  `;

  // Get all deposits for this challenge
  const depositsSql = `
    SELECT deposit_id, amount, day_number, notes, deposit_date, edited
    FROM savings_deposits
    WHERE challenge_id = ?
    ORDER BY day_number ASC
  `;

  db.query(challengeSql, [challenge_id], (err, challengeResults) => {
    if (err) {
      console.error("❌ DB Error fetching challenge details:", err);
      return res.status(500).json({ message: "Error fetching challenge" });
    }

    if (challengeResults.length === 0) {
      return res.status(404).json({ message: "Challenge not found" });
    }

    const challenge = challengeResults[0];

    db.query(depositsSql, [challenge_id], (err2, depositResults) => {
      if (err2) {
        console.error("❌ DB Error fetching deposits:", err2);
        return res.status(500).json({ message: "Error fetching deposits" });
      }

      res.json({
        ...challenge,
        deposits: depositResults
      });
    });
  });
});

// ===================== CREATE SAVINGS CHALLENGE ===================== (MICHELLE)
app.post("/savings-challenge", (req, res) => {
  const { 
    user_id, 
    challenge_name, 
    target_amount, 
    daily_amount, 
    duration_days, 
    start_date 
  } = req.body;

  if (!user_id || !challenge_name || !target_amount || !daily_amount || !duration_days || !start_date) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (parseFloat(target_amount) <= 0) {
    return res.status(400).json({ message: "Target amount must be greater than 0" });
  }

  if (parseInt(duration_days) <= 0) {
    return res.status(400).json({ message: "Duration must be at least 1 day" });
  }

  // Check if user already has a savings jar
  const checkSql = "SELECT challenge_id FROM savings_challenges WHERE user_id = ?";
  
  db.query(checkSql, [user_id], (err, existing) => {
    if (err) {
      console.error("❌ DB Error checking existing challenge:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (existing.length > 0) {
      return res.status(400).json({ 
        message: "You already have a savings jar. Please delete it first to create a new one.",
        hasExisting: true
      });
    }

    const sql = `
      INSERT INTO savings_challenges (
        user_id, challenge_name, target_amount, daily_amount, 
        duration_days, start_date, status
      ) VALUES (?, ?, ?, ?, ?, ?, 'Active')
    `;

    db.query(
      sql, 
      [user_id, challenge_name, target_amount, daily_amount, duration_days, start_date],
      (err, result) => {
        if (err) {
          console.error("❌ DB Error creating savings challenge:", err);
          return res.status(500).json({ message: "Failed to create challenge" });
        }

        res.json({
          message: "✅ Savings challenge created successfully",
          challenge_id: result.insertId
        });
      }
    );
  });
});

// ===================== ADD SAVINGS DEPOSIT ===================== (MICHELLE)
app.post("/savings-deposit", (req, res) => {
  const { challenge_id, user_id, amount, day_number, notes } = req.body;

  if (!challenge_id || !user_id || !amount || !day_number) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (parseFloat(amount) <= 0) {
    return res.status(400).json({ message: "Amount must be greater than 0" });
  }

  // Check if deposit for this day already exists
  const checkSql = `
    SELECT deposit_id FROM savings_deposits 
    WHERE challenge_id = ? AND day_number = ?
  `;

  db.query(checkSql, [challenge_id, day_number], (err, existing) => {
    if (err) {
      console.error("❌ DB Error checking existing deposit:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (existing.length > 0) {
      return res.status(400).json({ 
        message: "You've already made a deposit for this day" 
      });
    }

    // Insert deposit
    const insertSql = `
      INSERT INTO savings_deposits (challenge_id, user_id, amount, day_number, notes, edited)
      VALUES (?, ?, ?, ?, ?, FALSE)
    `;

    db.query(insertSql, [challenge_id, user_id, amount, day_number, notes], (err2, result) => {
      if (err2) {
        console.error("❌ DB Error adding deposit:", err2);
        return res.status(500).json({ message: "Failed to add deposit" });
      }

      // Update challenge current_amount and days_completed
      const updateSql = `
        UPDATE savings_challenges 
        SET 
          current_amount = current_amount + ?,
          days_completed = days_completed + 1,
          status = CASE 
            WHEN current_amount + ? >= target_amount THEN 'Completed'
            ELSE status
          END
        WHERE challenge_id = ?
      `;

      db.query(updateSql, [amount, amount, challenge_id], (err3) => {
        if (err3) {
          console.error("❌ DB Error updating challenge:", err3);
          return res.status(500).json({ 
            message: "Deposit added but failed to update challenge totals" 
          });
        }

        // Check if challenge is now completed
        const checkCompleteSql = `
          SELECT current_amount, target_amount 
          FROM savings_challenges 
          WHERE challenge_id = ?
        `;

        db.query(checkCompleteSql, [challenge_id], (err4, checkResults) => {
          if (err4 || checkResults.length === 0) {
            return res.json({
              message: "✅ Deposit added successfully",
              deposit_id: result.insertId
            });
          }

          const { current_amount, target_amount } = checkResults[0];
          
          if (parseFloat(current_amount) >= parseFloat(target_amount)) {
            return res.json({
              message: "✅ Congratulations! You've completed your savings challenge! 🎉",
              deposit_id: result.insertId,
              completed: true
            });
          }

          res.json({
            message: "✅ Deposit added successfully",
            deposit_id: result.insertId
          });
        });
      });
    });
  });
});

// ===================== EDIT SAVINGS DEPOSIT ===================== (MICHELLE)
app.put("/savings-deposit-edit", (req, res) => {
  const { deposit_id, amount, notes } = req.body;

  if (!deposit_id || !amount) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  if (parseFloat(amount) <= 0) {
    return res.status(400).json({ message: "Amount must be greater than 0" });
  }

  // Check if deposit exists and if it's already been edited
  const checkSql = `
    SELECT edited, amount as old_amount, challenge_id 
    FROM savings_deposits 
    WHERE deposit_id = ?
  `;

  db.query(checkSql, [deposit_id], (err, results) => {
    if (err) {
      console.error("❌ DB Error checking deposit:", err);
      return res.status(500).json({ message: "Database error" });
    }

    if (results.length === 0) {
      return res.status(404).json({ message: "Deposit not found" });
    }

    const { edited, old_amount, challenge_id } = results[0];

    if (edited) {
      return res.status(400).json({ 
        message: "This deposit has already been edited once and cannot be edited again" 
      });
    }

    // Update deposit and mark as edited
    const updateDepositSql = `
      UPDATE savings_deposits 
      SET amount = ?, notes = ?, edited = TRUE
      WHERE deposit_id = ?
    `;

    db.query(updateDepositSql, [amount, notes, deposit_id], (err2) => {
      if (err2) {
        console.error("❌ DB Error updating deposit:", err2);
        return res.status(500).json({ message: "Failed to update deposit" });
      }

      // Recalculate challenge current_amount
      const amountDifference = parseFloat(amount) - parseFloat(old_amount);

      const updateChallengeSql = `
        UPDATE savings_challenges 
        SET 
          current_amount = current_amount + ?,
          status = CASE 
            WHEN current_amount + ? >= target_amount THEN 'Completed'
            WHEN status = 'Completed' AND current_amount + ? < target_amount THEN 'Active'
            ELSE status
          END
        WHERE challenge_id = ?
      `;

      db.query(updateChallengeSql, [amountDifference, amountDifference, amountDifference, challenge_id], (err3) => {
        if (err3) {
          console.error("❌ DB Error updating challenge totals:", err3);
          return res.status(500).json({ 
            message: "Deposit updated but failed to update challenge totals" 
          });
        }

        res.json({ 
          message: "✅ Deposit updated successfully (one-time edit used)",
          amountDifference: amountDifference
        });
      });
    });
  });
});

// ===================== DELETE SAVINGS CHALLENGE ===================== (MICHELLE)
app.delete("/savings-challenge", (req, res) => {
  const { challenge_id } = req.query;

  if (!challenge_id) {
    return res.status(400).json({ message: "Challenge ID required" });
  }

  // Note: deposits will be automatically deleted due to ON DELETE CASCADE
  const sql = "DELETE FROM savings_challenges WHERE challenge_id = ?";

  db.query(sql, [challenge_id], (err, result) => {
    if (err) {
      console.error("❌ DB Error deleting challenge:", err);
      return res.status(500).json({ message: "Failed to delete challenge" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Challenge not found" });
    }

    res.json({ message: "✅ Challenge deleted successfully" });
  });
});

// ===================== UPDATE CHALLENGE STATUS ===================== (MICHELLE)
app.put("/savings-challenge-status", (req, res) => {
  const { challenge_id, status } = req.body;

  if (!challenge_id || !status) {
    return res.status(400).json({ message: "Missing required fields" });
  }

  const validStatuses = ['Active', 'Completed', 'Paused', 'Ended'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: "Invalid status" });
  }

  const sql = `
    UPDATE savings_challenges 
    SET status = ?
    WHERE challenge_id = ?
  `;

  db.query(sql, [status, challenge_id], (err, result) => {
    if (err) {
      console.error("❌ DB Error updating challenge status:", err);
      return res.status(500).json({ message: "Failed to update status" });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Challenge not found" });
    }

    res.json({ message: `✅ Challenge ${status.toLowerCase()} successfully` });
  });
});

// ===================== GET SAVINGS STATISTICS ===================== (MICHELLE)
app.get("/savings-statistics", (req, res) => {
  const { user_id } = req.query;

  if (!user_id) {
    return res.status(400).json({ message: "User ID required" });
  }

  const sql = `
    SELECT 
      COUNT(*) as total_challenges,
      SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) as active_challenges,
      SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completed_challenges,
      SUM(current_amount) as total_saved,
      SUM(target_amount) as total_goals
    FROM savings_challenges
    WHERE user_id = ?
  `;

  db.query(sql, [user_id], (err, results) => {
    if (err) {
      console.error("❌ DB Error fetching savings statistics:", err);
      return res.status(500).json({ message: "Error fetching statistics" });
    }

    res.json(results[0] || {
      total_challenges: 0,
      active_challenges: 0,
      completed_challenges: 0,
      total_saved: 0,
      total_goals: 0
    });
  });
});

// NOTIFICATIONS (ALDRYNE)

// COMBINED USER BUDGET SUMMARY (with range support)
app.get("/user-budgets-summary", async (req, res) => { //BAGO TO TEH
  const userId = req.query.user_id;
  const range = req.query.range || "all"; // daily, weekly, monthly, or all
  const date = req.query.date; // YYYY-MM-DD for daily
  const week_start = req.query.week_start; // YYYY-MM-DD
  const month = req.query.month; // YYYY-MM

  if (!userId) return res.status(400).json({ error: "Missing user_id" });

  try {
    // Filter for budget total: sum of budgets.total_income
    const [budgetResult] = await new Promise((resolve, reject) => {
      let query = `SELECT COALESCE(SUM(total_income),0) AS total_budget FROM budgets WHERE user_id = ?`;
      db.query(query, [userId], (err, results) => {
        if (err) return reject(err);
        resolve(results);
      });
    });

    // Filter for total spent depending on range
    const [spentResult] = await new Promise((resolve, reject) => {
      let query = `SELECT COALESCE(SUM(amount),0) AS total_spent FROM transactions WHERE user_id = ? AND transaction_type = 'Expense'`;
      const params = [userId];

      if (range === "daily" && date) {
        query += " AND DATE(transaction_date) = ?";
        params.push(date);
      } else if (range === "weekly" && week_start) {
        query += " AND WEEK(transaction_date, 1) = WEEK(?, 1)";
        params.push(week_start);
      } else if (range === "monthly" && month) {
        query += " AND DATE_FORMAT(transaction_date, '%Y-%m') = ?";
        params.push(month);
      }

      db.query(query, params, (err, results) => {
        if (err) return reject(err);
        resolve(results);
      });
    });

    return res.json({
      total_budget: Number(budgetResult.total_budget),
      total_spent: Number(spentResult.total_spent),
    });
  } catch (error) {
    console.error("Error fetching budget summary:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
});



// Generate notifications and push for a user
async function generateNotificationsForUser(user_id) { //BAGO TO TEH
  // 1️⃣ Fetch all budgets for this user
  const budgetsSql = `
    SELECT budget_id, budget_name, total_income, start_date, end_date
    FROM budgets
    WHERE user_id = ?
  `;
  const budgets = await new Promise((resolve, reject) =>
    db.query(budgetsSql, [user_id], (err, results) => (err ? reject(err) : resolve(results)))
  );

  // 2️⃣ Process each budget
  for (const budget of budgets) {
    const spentSql = `
      SELECT SUM(t.amount) AS total_spent
      FROM transactions t
      JOIN budget_allocations ba 
        ON t.category_id = ba.category_id
        AND t.wallet_id = ba.wallet_id
      WHERE t.user_id = ?
        AND ba.budget_id = ?
        AND t.transaction_type = 'Expense'
        AND t.transaction_date BETWEEN ? AND ?
    `;

    const spentResult = await new Promise((resolve, reject) =>
      db.query(spentSql, [user_id, budget.budget_id, budget.start_date, budget.end_date], (err, results) =>
        err ? reject(err) : resolve(results)
      )
    );

    const totalSpent = parseFloat(spentResult[0].total_spent || 0);
    const percentUsed = budget.total_income ? (totalSpent / budget.total_income) * 100 : 0;

    // 3️⃣ Determine notification level
    let level, title, message;
    if (percentUsed >= 70 && percentUsed < 85) {
      level = "soft";
      title = "Budget Alert";
      message = `${budget.budget_name}: You've used ${percentUsed.toFixed(1)}% of your budget.`;
    } else if (percentUsed >= 85 && percentUsed < 100) {
      level = "mild";
      title = "Budget Warning";
      message = `${budget.budget_name}: You're nearing your budget limit!`;
    } else if (percentUsed >= 100) {
      level = "heavy";
      title = "Budget Exceeded";
      message = `${budget.budget_name}: You've exceeded your budget!`;
    }

    // 4️⃣ Insert notification if needed
    if (level) {
      const checkSql = `
        SELECT id 
        FROM notifications
        WHERE user_id = ?
          AND budget_id = ?
          AND level = ?
          AND is_read = 0
        LIMIT 1
      `;
      const existing = await new Promise((resolve, reject) =>
        db.query(checkSql, [user_id, budget.budget_id, level], (err, results) =>
          err ? reject(err) : resolve(results)
        )
      );

      if (existing.length === 0) {
        const insertSql = `
          INSERT INTO notifications
          (user_id, budget_id, title, message, level, start_date, totalSpent, totalBudget)
          VALUES (?, ?, ?, ?, ?, NOW(), ?, ?)
        `;
        await new Promise((resolve, reject) =>
          db.query(
            insertSql,
            [user_id, budget.budget_id, title, message, level, totalSpent, budget.total_income],
            (err, results) => (err ? reject(err) : resolve(results))
          )
        );

        // 5️⃣ Send push notification if user has an Expo token
        const tokenSql = `SELECT expo_push_token FROM users WHERE user_id = ? LIMIT 1`;
        const userResult = await new Promise((resolve, reject) =>
          db.query(tokenSql, [user_id], (err, results) => (err ? reject(err) : resolve(results)))
        );

        if (userResult.length > 0 && userResult[0].expo_push_token) {
          await sendPushNotification(userResult[0].expo_push_token, title, message);
        }
      }
    }
  }
}

// Generate credit card notifications for a user
async function generateCreditCardNotifications(user_id) {
  // 1️⃣ Fetch all credit cards
  const cards = await new Promise((resolve, reject) =>
    db.query(
      `SELECT credit_card_id, card_alias, card_provider, current_balance, credit_limit FROM credit_card WHERE user_id = ?`,
      [user_id],
      (err, results) => (err ? reject(err) : resolve(results))
    )
  );

  for (const card of cards) {
    const balance = parseFloat(card.current_balance || 0);
    const limit = parseFloat(card.credit_limit || 0);
    const percentUsed = limit ? (balance / limit) * 100 : 0;

    let level, title, message;
    if (percentUsed >= 70 && percentUsed < 85) {
      level = "soft";
      title = "Credit Card Alert";
      message = `${card.card_alias || card.card_provider}: You've used ${percentUsed.toFixed(1)}% of your credit limit.`;
    } else if (percentUsed >= 85 && percentUsed < 100) {
      level = "mild";
      title = "Credit Card Warning";
      message = `${card.card_alias || card.card_provider}: You're nearing your credit limit!`;
    } else if (percentUsed >= 100) {
      level = "heavy";
      title = "Credit Limit Exceeded";
      message = `${card.card_alias || card.card_provider}: You've exceeded your credit limit!`;
    }

    if (!level) continue;

    // 2️⃣ Check if a notification already exists
    const existing = await new Promise((resolve, reject) =>
      db.query(
        `SELECT id FROM notifications WHERE user_id = ? AND card_id = ? AND level = ? AND is_read = 0 LIMIT 1`,
        [user_id, card.credit_card_id, level],
        (err, results) => (err ? reject(err) : resolve(results))
      )
    );

    if (existing.length === 0) {
      // 3️⃣ Insert notification
      await new Promise((resolve, reject) =>
        db.query(
          `INSERT INTO notifications (user_id, card_id, title, message, level, start_date, totalSpent, totalBudget)
           VALUES (?, ?, ?, ?, ?, NOW(), ?, ?)`,
          [user_id, card.credit_card_id, title, message, level, balance, limit],
          (err, results) => (err ? reject(err) : resolve(results))
        )
      );

      // 4️⃣ Send push notification
      const userResult = await new Promise((resolve, reject) =>
        db.query(`SELECT expo_push_token FROM users WHERE user_id = ? LIMIT 1`, [user_id], (err, results) =>
          err ? reject(err) : resolve(results)
        )
      );

      if (userResult.length && userResult[0].expo_push_token) {
        await sendPushNotification(userResult[0].expo_push_token, title, message);
      }
    }
  }
}





// Now your GET endpoint just fetches notifications
app.get("/user-notifications", async (req, res) => { //BAGO TO TEH
  const { user_id } = req.query;
  if (!user_id) return res.status(400).json({ message: "User ID required" });

  try {
    const notifSql = `
      SELECT id, title, message, level, start_date, totalSpent, totalBudget, is_read
      FROM notifications
      WHERE user_id = ? AND is_read = 0
      ORDER BY start_date DESC
    `;
    const notifications = await new Promise((resolve, reject) =>
      db.query(notifSql, [user_id], (err, results) => (err ? reject(err) : resolve(results)))
    );

    const enriched = notifications.map((n) => {
      const percentUsed = n.totalBudget ? ((n.totalSpent / n.totalBudget) * 100).toFixed(1) : null;
      const daysPassed = n.start_date
        ? Math.max(Math.floor((new Date() - new Date(n.start_date)) / (1000 * 60 * 60 * 24)), 1)
        : 1;
      const dailyAvg = n.totalSpent && daysPassed ? n.totalSpent / daysPassed : null;
      const daysLeft = dailyAvg ? Math.ceil((n.totalBudget - n.totalSpent) / dailyAvg) : null;
      const forecastDate = daysLeft ? new Date(new Date().setDate(new Date().getDate() + daysLeft)) : null;

      return {
        ...n,
        percentUsed,
        forecast: forecastDate ? forecastDate.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : null,
      };
    });

    res.json(enriched);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error fetching notifications" });
  }
});

app.post("/notifications-mark-all-read", async (req, res) => { //BAGO TO TEH
  const { user_id } = req.body;
  if (!user_id) return res.status(400).json({ message: "User ID required" });

  try {
    const sql = `UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0`;
    db.query(sql, [user_id], (err, results) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ message: "Error marking notifications as read" });
      }
      // Only marking unread notifications as read, so no duplicate issue
      res.json({ success: true, updated: results.affectedRows });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// CHANGE PASSWORD ROUTE BAGO TO TEH

app.post("/change-password", (req, res) => {
  const { user_id, old_password, new_password } = req.body;

  if (!user_id || !old_password || !new_password) {
    return res.status(400).json({ success: false, message: "All fields are required." });
  }

  // 1. Fetch current password hash
  db.query(
    "SELECT password_hash FROM users WHERE user_id = ?",
    [user_id],
    async (err, results) => {
      if (err) {
        console.error("DB SELECT error:", err);
        return res.status(500).json({ success: false, message: "Database error." });
      }

      if (results.length === 0) {
        return res.status(404).json({ success: false, message: "User not found." });
      }

      const currentHash = results[0].password_hash;

      try {
        // 2. Compare old password
        const isMatch = await bcrypt.compare(old_password, currentHash);
        if (!isMatch) {
          return res.status(401).json({ success: false, message: "Old password is incorrect." });
        }

        // 3. Hash new password
        const newHash = await bcrypt.hash(new_password, 10);

        // 4. Update password in DB
        db.query(
          "UPDATE users SET password_hash = ? WHERE user_id = ?",
          [newHash, user_id],
          (err2, results2) => {
            if (err2) {
              console.error("DB UPDATE error:", err2);
              return res.status(500).json({ success: false, message: "Failed to update password." });
            }

            console.log("Password updated successfully for user_id:", user_id);
            return res.json({ success: true, message: "Password updated successfully!" });
          }
        );
      } catch (bcryptErr) {
        console.error("Bcrypt error:", bcryptErr);
        return res.status(500).json({ success: false, message: "Server error." });
      }
    }
  );
});


app.post('/save-expo-token', (req, res) => { //BAGO TO TEH pero parang walang silbi HAHAHAHAHA
  const { user_id, expo_push_token } = req.body;
  if (!user_id || !expo_push_token) return res.status(400).json({ message: 'Missing fields' });

  db.query(
    'UPDATE users SET expo_push_token = ? WHERE user_id = ?',
    [expo_push_token, user_id],
    (err) => {
      if (err) return res.status(500).json({ message: 'DB error' });
      res.json({ message: 'Expo push token saved' });
    }
  );
});


// ===================== START SERVER =====================
app.listen(3000, "0.0.0.0", () => {
  console.log("🚀 Server running on port 3000");
});