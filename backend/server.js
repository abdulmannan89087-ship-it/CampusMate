
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const path = require("path");
require("dotenv").config();

const User = require("./models/User");
const itemRoutes = require("./routes/items");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// SERVE UPLOADED PHOTOS
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// TEST API
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to CampusMate Backend!",
  });
});

// LOST AND FOUND ROUTES
app.use("/api/items", itemRoutes);

// STUDENT REGISTRATION
app.post("/api/auth/register", async (req, res) => {
  try {
    const { studentId, name, collegeEmail, password } = req.body;

    if (!studentId || !name || !collegeEmail || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long.",
      });
    }

    const cleanStudentId = studentId.trim();
    const cleanEmail = collegeEmail.trim().toLowerCase();

    const existingUser = await User.findOne({
      $or: [
        { studentId: cleanStudentId },
        { collegeEmail: cleanEmail },
      ],
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Student ID or college email is already registered.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = await User.create({
      studentId: cleanStudentId,
      name: name.trim(),
      collegeEmail: cleanEmail,
      password: hashedPassword,
    });

    return res.status(201).json({
      success: true,
      message: "Student registered successfully!",
      user: {
        id: newUser._id,
        studentId: newUser.studentId,
        name: newUser.name,
        collegeEmail: newUser.collegeEmail,
      },
    });
  } catch (error) {
    console.error("Registration error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Registration failed.",
    });
  }
});

// STUDENT LOGIN
app.post("/api/auth/login", async (req, res) => {
  try {
    const { studentId, password } = req.body;

    if (!studentId || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide Student ID and password.",
      });
    }

    const user = await User.findOne({
      studentId: studentId.trim(),
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid Student ID or password.",
      });
    }

    const isPasswordCorrect = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: "Invalid Student ID or password.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Login successful!",
      user: {
        id: user._id,
        studentId: user.studentId,
        name: user.name,
        collegeEmail: user.collegeEmail,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Login failed.",
    });
  }
});

// START SERVER
async function startServer() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB connected successfully!");

    app.listen(PORT, () => {
      console.log(`CampusMate server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
  }
}

startServer();
