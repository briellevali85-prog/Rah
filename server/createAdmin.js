
import "dotenv/config";
import mongoose from "mongoose";
import readline from "node:readline/promises";
import bcrypt from "bcryptjs";

import { connectDB } from "./config/database.js";
import User from "./models/User.js";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

async function createAdmin() {
  try {
    await connectDB();

    const email = String(process.env.ADMIN_EMAIL || "valientbrielle@gmail.com").trim().toLowerCase();

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      console.log(`An account already exists for ${email}.`);
      console.log(`Current role: ${existingUser.role}`);
      console.log("No changes have been made.");
      return;
    }

    const fullName = process.env.ADMIN_FULL_NAME || await rl.question("Administrator full name: ");
    const password = process.env.ADMIN_PASSWORD || await rl.question("Create administrator password: ");

    if (fullName.trim().length < 2) {
      throw new Error("Full name must contain at least 2 characters.");
    }

    if (password.length < 8) {
      throw new Error("Password must contain at least 8 characters.");
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
      fullName: fullName.trim(),
      email,
      password: hashedPassword,
      role: "admin",
      accountStatus: "active",
    });

    console.log("\nAdministrator account created successfully.");
    console.log(`Email: ${email}`);
    console.log("Role: admin");
    console.log("Account status: active");
  } catch (error) {
    console.error("\nAdministrator setup failed:", error.message);
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
}

createAdmin();
