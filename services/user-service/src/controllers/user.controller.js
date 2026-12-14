// Phase 1: Write your user registration, login, and profile controller logic here
const {
    registerUser: registerUserService,
    loginUser: loginUserService,
    verifyEmail: verifyEmailService,
    resendVerification: resendVerificationService,
    updateProfile: updateProfileService
} = require("../services/auth.service");
const User = require('../models/user.model');

const registerUser = async (req, res) => {
    try {
        const { name, email, password, mobileNumber } = req.body;

        if (!name || !email || !password || !mobileNumber) {
            return res.status(400).json({
                success: false,
                message: 'Name, email, password, and mobile number are required'
            });
        }

        const user = await registerUserService(
            name,
            email,
            password,
            mobileNumber
        );

        res.status(201).json({
            success: true,
            message: 'Verification code sent',
            needsVerification: true,
            user
        });

    } catch (error) {
        const statusCode = error.statusCode || 500;
        res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

const verifyEmail = async (req, res) => {
    try {
        const { email, code } = req.body;

        if (!email || !code) {
            return res.status(400).json({
                success: false,
                message: 'Email and verification code are required'
            });
        }

        const result = await verifyEmailService(email, code);

        res.status(200).json({
            success: true,
            message: 'Email verified successfully',
            ...result
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            success: false,
            message: error.message
        });
    }
};

const resendVerification = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                success: false,
                message: 'Email is required'
            });
        }

        await resendVerificationService(email);

        res.status(200).json({
            success: true,
            message: 'Verification code sent'
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            success: false,
            message: error.message
        });
    }
};

const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required'
            });
        }

        const result = await loginUserService(
            email,
            password
        );

        res.status(200).json({
            success: true,
            message: 'Login successful',
            ...result
        });

    } catch (error) {
        const statusCode = error.statusCode || 401;
        res.status(statusCode).json({
            success: false,
            message: error.message
        });
    }
};

const getProfile = async (req, res) => {
    try {
        const userId = req.user?.id || req.user?._id;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: 'User ID not found in token'
            });
        }

        const user = await User.findById(userId).select(
            '-password -emailVerificationCodeHash -emailVerificationExpiresAt'
        );

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        res.status(200).json({
            success: true,
            user
        });

    } catch (error) {
        res.status(error.statusCode || 500).json({
            success: false,
            message: error.message
        });
    }
};


const updateProfile = async (req, res) => {
    try {
        const { name, email, mobileNumber } = req.body;

        const result = await updateProfileService(
            req.user.id,
            name,
            email,
            mobileNumber
        );
        if (!result) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            user: result.user,
            emailVerificationRequired: result.emailVerificationRequired
        });

    } catch (error) {
        res.status(error.statusCode || 500).json({
            success: false,
            message: error.message
        });
    }
};


module.exports = {
    registerUser,
    loginUser,
    verifyEmail,
    resendVerification,
    getProfile,
    updateProfile
};