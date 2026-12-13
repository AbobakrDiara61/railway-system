import express from 'express';
import {
    register,
    login,
    logout,
    deleteAccount,
    verifyOTP,
    generateOTPCode,
    isAuthenticated,
    changePassword,
    getProfile,
    updateProfile,
    forgotPassword,
    resetPassword,
} from '../controllers/auth.controller.js';
import { protect } from '../middlewares/authMiddleware.js';
import { authLimiter, passwordChangeLimiter } from '../middlewares/rateLimiters.js';

const router = express.Router();

router.post('/register',        authLimiter, register);
router.post('/login',           authLimiter, login);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password',  authLimiter, resetPassword);
router.post('/logout',          logout); // clearing the cookie needs no valid session
router.get('/is-authenticated', protect, isAuthenticated);
router.post('/verify-otp',      protect, authLimiter, verifyOTP);
router.post('/generate-otp',    protect, authLimiter, generateOTPCode);
router.get('/profile',          protect, getProfile);
router.put('/profile',          protect, updateProfile);
router.put('/change-password',  protect, passwordChangeLimiter, changePassword);
router.delete('/delete-account', protect, deleteAccount);

export default router;
