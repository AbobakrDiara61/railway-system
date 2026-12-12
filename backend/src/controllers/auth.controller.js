import bcrypt from 'bcryptjs'
import validator from 'validator'

import { setupResponse/* , generateRefreshToken */ } from "../utils/auth.js";
import { 
    createUser,
    retrieveUserByEmail,
    retrieveUser,
    deleteUser,
    deleteUserWithBookings,
    updateUsersPassword,
    updateUserProfile,
    setOTP,
    markVerified,
} from '../queries/users.repository.js';

import {
    sendVerificationEmail,
    sendWelcomeEmail,
    sendAccountDeletedEmail,
    sendPasswordResetEmail
} from "../utils/emails.js";

const register = async (req, res) => {
    try {
        console.log('register body:', req.body);   // مؤقت للتشخيص، امسحيه بعدين

        const { password, name } = req.body;
        const email = req.body.email?.trim().toLowerCase();
       let first_name = req.body.first_name?.trim();
let last_name = req.body.last_name?.trim();

if (!first_name && name) {
    const [f, ...rest] = name.trim().split(/\s+/);
    first_name = f;
    last_name = last_name || rest.join(' ') || f;
}
        if (!email || !validator.isEmail(email))
            return res.status(400).json({ success: false, message: "Invalid email address" });

        if (!password || !validator.isStrongPassword(password))
            return res.status(400).json({ success: false, message: "Password is not strong enough" });

        const exits = await retrieveUserByEmail(email);
        if (exits)
            return res.status(400).json({ success: false, message: "User already exists" });

        const password_hash = await bcrypt.hash(password, 10);
        const OTPCode = String(Math.floor(100000 + 900000 * Math.random()));
        const OTPCodeExpiryDate = Date.now() + 3 * 60 * 1000;

        const user_id = await createUser({
            ...req.body,
            email,
            first_name,
            last_name,
            role: 'passenger',
            password: undefined,
            password_hash,
            OTPCode,
            OTPCodeExpiryDate,
            is_verified: false // PDF FR-01/FR-04: unverified accounts are fully usable; OTP is optional
        });
        const user = await retrieveUser(user_id);

        const payload = { email, user_id, role: 'passenger' };
        const token = setupResponse(res, payload);

        sendVerificationEmail(email, OTPCode).catch(err =>
            console.error('Verification email failed:', err)
        );

        return res.status(201).json({
            success: true,
            message: "User created successfully",
            token,
            user: {
                ...user,
                password_hash: undefined,
                OTPCode: undefined,
                OTPCodeExpiryDate: undefined,
                refresh_token: undefined
            }
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY")
            return res.status(400).json({ success: false, message: "An account with this email or National ID already exists" });
        console.error("Error in register controller", error);
        return res.status(500).json({ success: false, message: "The registration has failed" });
    }
};
const login = async (req, res) => {
    try {
        const { email, password } = req.body;
  
        if(!email) 
            return res.status(400).json({ message: "Email is required" });
        if(!password) 
            return res.status(400).json({ message: "Password is required" });
        
        const user = await retrieveUserByEmail(email);
        const isPasswordValid = user ? await bcrypt.compare(password, user.password_hash) : false;
        // PDF FR-02: never reveal whether email or password was wrong.
        // PDF FR-04: unverified accounts can still log in and book (OTP optional).
        if(!user || !isPasswordValid)
            return res.status(401).json({ success: false, message: "Invalid email or password" });

        const payload = { email, user_id: user.user_id, role: user.role };
        const token = setupResponse(res, payload);

        return res.status(200).json({
            success: true,
            message: "Login successful",
            token,
            user: {
                ...user,
                password_hash: undefined,
                OTPCode: undefined,
                OTPCodeExpiryDate: undefined,
                refresh_token: undefined
            }
        });

    } catch (error) {
        console.error("Error In login controller", error);
        return res.status(500).json({ success: false, message: "The login has failed" });
    }
};

const logout = async (req, res) => {
    try {
        const { user_id } = req.user;
        const user = await retrieveUser(user_id);
        if(!user)
            return res.status(404).json({ message: "User not found" });
        // await updateRefreshToken({ refreshToken: null, user_id });
        
        res.clearCookie('token');
        // res.clearCookie('refreshToken');
        return res.status(200).json({ success: true, message: "Logged out successfully" });
    } catch (error) {
        console.error("Error in Logout controller", error);
        return res.status(500).json({ success: false, message: "The logout has failed" });
    }
};

const verifyOTP = async (req, res) => {
    try {
        const { code } = req.body;
        const { user_id } = req.user;
        const user = await retrieveUser(user_id);
        if(!user)
            return res.status(404).json({ message: "User not found" });

        if(user.is_verified)
            return res.status(400).json({ success: false, message: "Account is already verified" });

        // Fixed: compare as strings — OTPCode stored as VARCHAR, generated as Number
        if(String(code) !== String(user.OTPCode))
            return res.status(401).json({ message: "Incorrect OTP Code"});

        if(Number(user.OTPCodeExpiryDate) < Date.now())
            return res.status(401).json({ message: "OTP Code has expired"});

        // Phase 3: persist verification to DB (was TODO comment in Phase 2)
        await markVerified(user_id);

        // Send welcome email once, non-blocking, only after OTP verified (fixed B-10)
        sendWelcomeEmail(user.email, user.full_name).catch(err =>
            console.error('Welcome email failed:', err)
        );
        return res.status(200).json({ success: true, message: "Account Verified successfully"});
    } catch (error) {
        console.error("Error in Verify controller", error);
        return res.status(500).json({ success: false, message: "The account verification has failed" });
    }
}

const deleteAccount = async (req, res) => {
    try {
        const { user_id } = req.user;
        const user = await retrieveUser(user_id);
        if(!user)
            return res.status(404).json({ message: "User not found" });

        const email = user.email;
        await deleteUserWithBookings(user_id); // users with bookings must still be deletable (FR-05)

        await sendAccountDeletedEmail(email);
        return res.status(200).json({ success: true, message: "Account deleted successfully"});
    } catch (error) {
        console.error("Error in deleteAccount controller", error);
        return res.status(500).json({ success: false, message: "The account deletion has failed" });
    }
}

const generateOTPCode = async (req, res) => {
    try {
        const { user_id } = req.user;
        const user = await retrieveUser(user_id);
        if(!user)
            return res.status(404).json({ message: "User not found" });

        if(user.is_verified)
            return res.status(400).json({ success: false, message: "Account is already verified" });

        // Phase 3: simple rate-limit — block re-request if existing OTP is still valid
        if(user.OTPCode && Number(user.OTPCodeExpiryDate) > Date.now())
            return res.status(429).json({
                success: false,
                message: 'An OTP was recently sent. Please wait before requesting a new one.',
            });

        const OTPCode = String(Math.floor(100000 + 900000 * Math.random()));
        const OTPCodeExpiryDate = Date.now() + 3 * 60 * 1000; // 3 minutes

        // Phase 3: persist OTP + expiry to DB
        await setOTP({ user_id, OTPCode, OTPCodeExpiryDate });

        // Non-blocking send — email failure must not fail the request
        sendVerificationEmail(user.email, OTPCode).catch(err =>
            console.error('OTP email failed:', err)
        );
        return res.status(201).json({ success: true, message: "OTP sent successfully" });
    } catch (error) {
        console.error("Error in generateOTPCode controller", error);
        return res.status(500).json({ success: false, message: "The OTP generating process has failed" });
    }
}


// ── Forgot / reset password (beyond PDF v1.3 — UI had a dead button) ──
// Always answers the same way so emails cannot be enumerated.
const forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        if (email && validator.isEmail(email)) {
            const user = await retrieveUserByEmail(email);
            if (user) {
                const code = String(Math.floor(100000 + 900000 * Math.random()));
                await setOTP({ user_id: user.user_id, OTPCode: code, OTPCodeExpiryDate: Date.now() + 10 * 60 * 1000 });
                const base = process.env.FRONTEND_URL || 'http://localhost:5173';
                const link = `${base}/reset-password?email=${encodeURIComponent(email)}&code=${code}`;
                await sendPasswordResetEmail(email, link, user.full_name);
            }
        }
        return res.status(200).json({ success: true, message: "If an account exists for that email, a password reset link has been sent" });
    } catch (error) {
        console.error("Error in forgotPassword controller", error);
        return res.status(500).json({ success: false, message: "Failed to send reset email" });
    }
};

const resetPassword = async (req, res) => {
    try {
        const { email, code, newPassword, new_password } = req.body;
        const desiredPassword = newPassword || new_password;
        if (!email || !code || !desiredPassword)
            return res.status(400).json({ success: false, message: "Email, code and new password are required" });
        if (!validator.isStrongPassword(desiredPassword))
            return res.status(400).json({ success: false, message: "New password must be at least 8 characters and include uppercase, lowercase, a number and a symbol" });

        const user = await retrieveUserByEmail(email);
        const valid = user && String(code) === String(user.OTPCode) && Number(user.OTPCodeExpiryDate) > Date.now();
        if (!valid)
            return res.status(400).json({ success: false, message: "Invalid or expired reset code" });

        const password_hash = await bcrypt.hash(desiredPassword, 10);
        await updateUsersPassword({ password_hash, user_id: user.user_id });
        await setOTP({ user_id: user.user_id, OTPCode: null, OTPCodeExpiryDate: null });
        return res.status(200).json({ success: true, message: "Password reset successfully. Please log in with your new password" });
    } catch (error) {
        console.error("Error in resetPassword controller", error);
        return res.status(500).json({ success: false, message: "Failed to reset password" });
    }
};

const isAuthenticated = async (req, res) => {
    try {
        const { user_id } = req.user;
        const user = await retrieveUser(user_id);
        if(!user)
            return res.status(404).json({ success: false, message: "User not found" });
        return res.status(200).json({
            success: true, 
            user: { 
                ...user, 
                password_hash: undefined, 
                OTPCode: undefined, 
                OTPCodeExpiryDate: undefined, 
                refresh_token: undefined 
            } 
        });
    } catch (error) {
        console.error("Error in isAuthenticated controller", error);
        return res.status(500).json({ success: false, message: "The authentication process has failed" });
    }
}

const changePassword = async (req, res) => {
    try {
        const { user_id } = req.user;
        const { oldPassword, old_password, newPassword, new_password } = req.body;
        const currentPassword = oldPassword || old_password;
        const desiredPassword = newPassword || new_password;

        if (!currentPassword || !desiredPassword) {
            return res.status(400).json({ success: false, message: "Both current and new passwords are required" });
        }

        const user = await retrieveUser(user_id);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
        if (!isMatch) {
            return res.status(400).json({ success: false, message: "Current password is incorrect" });
        }

        if (!validator.isStrongPassword(desiredPassword)) {
            return res.status(400).json({ success: false, message: "New password must be at least 8 characters and include uppercase, lowercase, a number and a symbol" });
        } // PDF FR-06 / NFR-S06

        const salt = await bcrypt.genSalt(10);
        const password_hash = await bcrypt.hash(desiredPassword, salt);

        await updateUsersPassword({ password_hash, user_id });
        return res.status(200).json({ success: true, message: "Password updated successfully" });
    } catch (error) {
        console.error("Error in changePassword controller", error);
        return res.status(500).json({ success: false, message: "Failed to update password" });
    }
};

const getProfile = async (req, res) => {
    try {
        const { user_id } = req.user;
        const user = await retrieveUser(user_id);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }
        return res.status(200).json({
            success: true,
            data: {
                user_id: user.user_id,
                name: user.full_name || `${user.first_name || ''} ${user.last_name || ''}`.trim(),
                first_name: user.first_name,
                last_name: user.last_name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                city: user.city, street: user.street, building: user.building,
                birth_date: user.birth_date, national_id: user.national_id,
                is_verified: !!user.is_verified
            }
        });
    } catch (error) {
        console.error("Error in getProfile controller", error);
        return res.status(500).json({ success: false, message: "Failed to retrieve profile" });
    }
};

const updateProfile = async (req, res) => {
    try {
        const { user_id } = req.user;
        const { name, first_name, last_name, email, phone, city, street, building, birth_date, national_id } = req.body;

        let fName = first_name;
        let lName = last_name;
        if (name && (!fName || !lName)) {
            const parts = name.trim().split(/\s+/);
            fName = parts[0];
            lName = parts.slice(1).join(' ') || '';
        }

        await updateUserProfile({
            user_id,
            first_name: fName,
            last_name: lName,
            email: email || undefined,
            phone,
            city, street, building, birth_date, national_id
        });

        const updatedUser = await retrieveUser(user_id);
        return res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            data: {
                user_id: updatedUser.user_id,
                name: updatedUser.full_name || `${updatedUser.first_name || ''} ${updatedUser.last_name || ''}`.trim(),
                first_name: updatedUser.first_name,
                last_name: updatedUser.last_name,
                email: updatedUser.email,
                phone: updatedUser.phone,
                role: updatedUser.role,
                city: updatedUser.city, street: updatedUser.street, building: updatedUser.building,
                birth_date: updatedUser.birth_date, national_id: updatedUser.national_id,
                is_verified: !!updatedUser.is_verified
            }
        });
    } catch (error) {
        console.error("Error in updateProfile controller", error);
        return res.status(500).json({ success: false, message: "Failed to update profile" });
    }
};

export {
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
};

