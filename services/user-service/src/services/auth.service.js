const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/user.model");

const createError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const throwDuplicateError = (error) => {
  if (error?.code === 11000) {
    throw createError("Email or mobile number already registered", 409);
  }
  throw error;
};

const normalizeMobileNumber = (mobileNumber) => {
  const value = String(mobileNumber || "").trim();
  const digits = value.replace(/\D/g, "");

  if (
    !/^\+?[0-9\s()-]+$/.test(value) ||
    !digits ||
    digits.length < 10 ||
    digits.length > 15
  ) {
    throw createError("Enter a valid mobile number", 400);
  }

  if (value.startsWith("+")) {
    return `+${digits}`;
  }

  if (digits.length === 10 && process.env.DEFAULT_COUNTRY_CODE) {
    return `+${process.env.DEFAULT_COUNTRY_CODE.replace(/\D/g, "")}${digits}`;
  }

  return digits;
};

const createAuthToken = (user) =>
  jwt.sign(
    {
      userId: user._id,
      email: user.email,
      role: user.role,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "1d",
    }
  );

const toAuthUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  mobileNumber: user.mobileNumber,
  emailVerified: true,
  role: user.role,
});

const registerUser = async (name, email, password, mobileNumber) => {
  const normalizedEmail = String(email).trim().toLowerCase();
  const normalizedMobileNumber = normalizeMobileNumber(mobileNumber);
  const existingUser = await User.findOne({ email: normalizedEmail });

  if (existingUser) {
    throw createError("User already exists", 409);
  }

  const existingMobileUser = await User.findOne({
    mobileNumber: normalizedMobileNumber,
  });

  if (existingMobileUser) {
    throw createError("Mobile number already registered", 409);
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  try {
    const user = await User.create({
        name: String(name).trim(),
        email: normalizedEmail,
        password: hashedPassword,
        mobileNumber: normalizedMobileNumber,
        emailVerified: true,
      });

    return toAuthUser(user);
  } catch (error) {
    throwDuplicateError(error);
  }
};


const loginUser = async (email, password) => {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    throw createError("Invalid email or password", 401);
  }

  if (!user.password) {
    throw createError("Invalid email or password", 401);
  }

  const isPasswordCorrect = await bcrypt.compare(password, user.password);

  if (!isPasswordCorrect) {
    throw createError("Invalid email or password", 401);
  }

  const token = createAuthToken(user);

  return {
    token,
    user: toAuthUser(user),
  };
};

const getProfile = async (userId) => {
  const user = await User.findById(userId).select(
    "-password"
  );

  if (!user) {
    throw createError("User not found", 404);
  }

  return user;
};


const updateProfile = async (userId, name, email, mobileNumber) => {
  const user = await User.findById(userId);

  if (!user) {
    throw createError("User not found", 404);
  }

  if (name) {
    user.name = String(name).trim();
  }

  if (email) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const existingUser = await User.findOne({
      email: normalizedEmail,
      _id: { $ne: userId }
    });

    if (existingUser) {
      throw createError("Email already in use", 409);
    }

    if (normalizedEmail !== user.email) {
      user.email = normalizedEmail;
      user.emailVerified = true;
    }
  }

  if (mobileNumber) {
    const normalizedMobileNumber = normalizeMobileNumber(mobileNumber);
    const existingMobileUser = await User.findOne({
      mobileNumber: normalizedMobileNumber,
      _id: { $ne: userId },
    });

    if (existingMobileUser) {
      throw createError("Mobile number already in use", 409);
    }

    user.mobileNumber = normalizedMobileNumber;
  }

  try {
    await user.save();
  } catch (error) {
    throwDuplicateError(error);
  }

  return {
    user: toAuthUser(user),
  };
};


module.exports = {
  registerUser,
  loginUser,
  getProfile,
  updateProfile
};