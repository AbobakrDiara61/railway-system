import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import validator from 'validator'

import { setupResponse/* , generateRefreshToken */ } from "../utils/auth.js";
import { 
    createUser,
    retrieveUserByEmail,
    retrieveUser,
    deleteUser,
    updateUsersPassword,
    updateUserProfile,
    setOTP,
    markVerified,
} from '../queries/users.repository.js';

import { 
    sendVerificationEmail,
    sendWelcomeEmail,
    sendAccountDeletedEmail
} from "../utils/emails.js";

// Six-digit one-time code from a cryptographic generator (Math.random is predictable)
const generateOtp = () => String(crypto.randomInt(100000, 1000000));

const register = async (req, res) => {
    try {
        // Never log req.body here: it carries the plaintext password.
        const { password, name } = req.body;
        const email = req.body.email?.trim().toLowerCase();
       let first_name = req.body.first_name?.trim();
let last_name = req.body.last_name?.trim();

if (!first_name && name) {
    const [f, ...rest] = name.trim().split(/\s+/);
    first_name = f;
    last_name = last_name || rest.join(' ') || f;
}
        if (!first_name || !last_name)
            return res.status(400).json({ success: false, message: "First name and last name are required" });

        if (!email || !validator.isEmail(email))
            return res.status(400).json({ success: false, message: "Invalid email address" });

        if (!password || !validator.isStrongPassword(password))
            return res.status(400).json({ success: false, message: "Password is not strong enough" });

        const exits = await retrieveUserByEmail(email);
        if (exits)
            return res.status(400).json({ success: false, message: "User already exists" });

        const password_hash = await bcrypt.hash(password, 10);
        const OTPCode = generateOtp();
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
            is_verified: true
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
        if(!user)
            return res.status(404).json({ message: "User not found" });
        
        const isPasswordValid = await bcrypt.compare(password, user.password_hash);
        if(!isPasswordValid)
            return res.status(401).json({ message: "Invalid Password" });

        // Phase 3 — reject login for unverified accounts (EMAIL_NOT_VERIFIED)
        // super_admin accounts seeded via script are pre-verified (is_verified=TRUE)
        if (!user.is_verified) {
            return res.status(403).json({
                success: false,
                code: 'EMAIL_NOT_VERIFIED',
                message: 'Please verify your email before logging in',
            });
        }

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
        const deleted = await deleteUser(user_id);
        if (!deleted)
            return res.status(404).json({ success: false, message: "User not found" });

        // The user row is gone, so the cookie must go too
        res.clearCookie('token');
        await sendAccountDeletedEmail(email);
        return res.status(200).json({ success: true, message: "Account deleted successfully"});
    } catch (error) {
        // A user with bookings cannot be deleted (booking.user_id is ON DELETE RESTRICT)
        if (error.errno === 1451)
            return res.status(409).json({
                success: false,
                code: 'USER_HAS_BOOKINGS',
                message: "An account with bookings cannot be deleted. Contact an administrator.",
            });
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

        const OTPCode = generateOtp();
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

        if (desiredPassword.length < 8) {
            return res.status(400).json({ success: false, message: "New password must be at least 8 characters" });
        }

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
                role: user.role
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
        const { name, first_name, last_name, email, phone } = req.body;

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
            email,
            phone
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
                role: updatedUser.role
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
};

