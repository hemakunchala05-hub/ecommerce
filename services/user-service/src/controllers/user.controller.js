// Phase 1: Write your user registration, login, and profile controller logic here
const {
    registerUser: registerUserService,
    loginUser: loginUserService,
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
            message: 'Account created successfully',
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

        const user = await User.findById(userId).select('-password');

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
            user: result.user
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
    getProfile,
    updateProfile
};