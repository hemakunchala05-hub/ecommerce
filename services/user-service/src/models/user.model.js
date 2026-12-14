const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },

    password: {
      type: String,
      required: true,
    },

    mobileNumber: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },

    emailVerified: {
      type: Boolean,
      default: false,
      required: true,
    },

    emailVerificationCodeHash: {
      type: String,
      default: null,
    },

    emailVerificationExpiresAt: {
      type: Date,
      default: null,
    },

    role: {
      type: String,
      enum: ["user", "creator", "admin"],
      default: "user",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model("User", userSchema);

module.exports = User;
