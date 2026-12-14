const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { Resend } = require("resend");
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

const getVerificationCode = () =>
  crypto.randomInt(100000, 1000000).toString();

const hashVerificationCode = (code) =>
  crypto.createHash("sha256").update(code).digest("hex");

const sendVerificationEmail = async (email, code) => {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    throw createError("Email verification is not configured", 503);
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM,
    to: email,
    subject: "Verify your Lunara account",
    html: `
      <p>Welcome to Lunara.</p>
      <p>Your email verification code is:</p>
      <h2>${code}</h2>
      <p>This code expires in 10 minutes.</p>
    `,
  });

  if (error) {
    throw createError(`Verification email could not be sent: ${error.message}`, 502);
  }
};

const issueEmailVerification = async (user) => {
  const code = getVerificationCode();
  user.emailVerificationCodeHash = hashVerificationCode(code);
  user.emailVerificationExpiresAt = new Date(
    Date.now() + Number(process.env.EMAIL_VERIFICATION_TTL_MINUTES || 10) * 60 * 1000
  );
  await user.save();
  await sendVerificationEmail(user.email, code);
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
  emailVerified: user.emailVerified !== false,
  role: user.role,
});

const registerUser = async (name, email, password, mobileNumber) => {
  const normalizedEmail = String(email).trim().toLowerCase();
  const normalizedMobileNumber = normalizeMobileNumber(mobileNumber);
  const existingUser = await User.findOne({ email: normalizedEmail });

  if (existingUser && existingUser.emailVerified !== false) {
    throw createError("User already exists", 409);
  }

  const existingMobileUser = await User.findOne({
    mobileNumber: normalizedMobileNumber,
    ...(existingUser ? { _id: { $ne: existingUser._id } } : {}),
  });

  if (existingMobileUser) {
    throw createError("Mobile number already registered", 409);
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  try {
    const user =
      existingUser ||
      (await User.create({
        name: String(name).trim(),
        email: normalizedEmail,
        password: hashedPassword,
        mobileNumber: normalizedMobileNumber,
        emailVerified: false,
      }));

    if (existingUser) {
      user.name = String(name).trim();
      user.password = hashedPassword;
      user.mobileNumber = normalizedMobileNumber;
      user.emailVerified = false;
    }

    await issueEmailVerification(user);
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

  if (user.emailVerified === false) {
    throw createError("Verify your email before signing in", 403);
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

const verifyEmail = async (email, code) => {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    throw createError("Account not found", 404);
  }

  if (user.emailVerified !== false) {
    return { token: createAuthToken(user), user: toAuthUser(user) };
  }

  const suppliedCode = String(code || "").trim();
  const codeMatches =
    suppliedCode.length === 6 &&
    user.emailVerificationCodeHash === hashVerificationCode(suppliedCode);

  if (
    !codeMatches ||
    !user.emailVerificationExpiresAt ||
    user.emailVerificationExpiresAt.getTime() < Date.now()
  ) {
    throw createError("Invalid or expired verification code", 400);
  }

  user.emailVerified = true;
  user.emailVerificationCodeHash = null;
  user.emailVerificationExpiresAt = null;
  await user.save();

  return { token: createAuthToken(user), user: toAuthUser(user) };
};

const resendVerification = async (email) => {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    throw createError("Account not found", 404);
  }

  if (user.emailVerified !== false) {
    throw createError("Email is already verified", 409);
  }

  await issueEmailVerification(user);
  return { success: true };
};

const getProfile = async (userId) => {
  const user = await User.findById(userId).select(
    "-password -emailVerificationCodeHash -emailVerificationExpiresAt"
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

  let emailChanged = false;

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
      user.emailVerified = false;
      emailChanged = true;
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

  if (emailChanged) {
    await issueEmailVerification(user);
  }

  return {
    user: toAuthUser(user),
    emailVerificationRequired: emailChanged,
  };
};


module.exports = {
  registerUser,
  loginUser,
  verifyEmail,
  resendVerification,
  getProfile,
  updateProfile
};