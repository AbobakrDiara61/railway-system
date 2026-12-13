import bcrypt from 'bcryptjs';

import {
    createUser,
    retrieveUserByEmail,
    deleteUserWithBookings,
    updateUsersPassword,
    updateUserProfile,
    setOTP,
    setResetCode,
    markVerified,
    retrieveUser,
} from '../queries/users.repository.js';
import {
    sendVerificationEmail,
    sendWelcomeEmail,
    sendAccountDeletedEmail,
    sendPasswordResetEmail,
} from '../utils/emails.js';
import { startSession, endSession, toPublicUser } from '../utils/auth.js';
import { issueCode, isUnexpiredMatch } from '../utils/codes.js';
import { ok, created } from '../utils/http.js';
import { badRequest, conflict, unauthorized, HttpError } from '../utils/httpError.js';
import {
    requireFields, assertStrongPassword, assertEmail, normalizeEmail, validDate, assertNationalId, assertTextFields,
} from '../utils/validate.js';
import { ROLES, OTP_TTL_MS, PASSWORD_RESET_TTL_MS } from '../config/constants.js';

const BCRYPT_COST = 10; // NFR-S01

const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);

const newOtp = (ttlMs) => {
    const { code, expiresAt } = issueCode(ttlMs);
    return { OTPCode: code, OTPCodeExpiryDate: expiresAt };
};

// The email-verification OTP (FR-04) and the password-reset code (FR-21) live in
// separate columns, so requesting one never cancels the other.
const isValidCode = (user, code) => isUnexpiredMatch(user?.OTPCode, user?.OTPCodeExpiryDate, code);
const isValidResetCode = (user, code) => isUnexpiredMatch(user?.ResetCode, user?.ResetCodeExpiryDate, code);

// One guess per code: a wrong code burns it, so 6 digits cannot be brute-forced.
const burnCode = (user) => setOTP({ user_id: user.user_id, OTPCode: null, OTPCodeExpiryDate: null });
const burnResetCode = (user) => setResetCode({ user_id: user.user_id, ResetCode: null, ResetCodeExpiryDate: null });

const USER_TEXT_FIELDS = ['first_name', 'last_name', 'email', 'password', 'phone', 'birth_date',
    'national_id', 'passport_number', 'city', 'street', 'building'];

const onDuplicateAccount = (error) => {
    throw error.code === 'ER_DUP_ENTRY'
        ? conflict('An account with this email or National ID already exists')
        : error;
};

// POST /api/auth/register — FR-01
export const register = async (req, res) => {
    requireFields(req.body, ['first_name', 'last_name', 'email', 'password', 'national_id', 'phone', 'birth_date']);
    assertTextFields(req.body, USER_TEXT_FIELDS);
    const email = normalizeEmail(req.body.email);
    assertEmail(email);
    assertStrongPassword(req.body.password);
    validDate(req.body.birth_date, 'birth_date');
    assertNationalId(req.body.national_id);

    if (await retrieveUserByEmail(email))
        throw conflict('An account with this email already exists');

    const otp = newOtp(OTP_TTL_MS);
    const user_id = await createUser({
        first_name:      req.body.first_name.trim(),
        last_name:       req.body.last_name.trim(),
        email,
        password_hash:   await hashPassword(req.body.password),
        phone:           req.body.phone,
        birth_date:      req.body.birth_date,
        national_id:     String(req.body.national_id).trim(),
        passport_number: req.body.passport_number,
        city:            req.body.city,
        street:          req.body.street,
        building:        req.body.building,
        role:            ROLES.PASSENGER, // self-registration is always a passenger
        is_verified:     false,           // FR-04: usable while unverified
        ...otp,
    }).catch(onDuplicateAccount);

    const user = await retrieveUser(user_id);
    startSession(res, user);
    sendVerificationEmail(email, otp.OTPCode); // fire-and-forget: email failure must not fail signup
    return created(res, toPublicUser(user), 'Account created successfully');
};

// POST /api/auth/login — FR-02 (generic error: never reveal which field was wrong)
export const login = async (req, res) => {
    requireFields(req.body, ['email', 'password']);
    const user = await retrieveUserByEmail(normalizeEmail(req.body.email));
    const valid = user && await bcrypt.compare(String(req.body.password), user.password_hash);
    if (!valid) throw unauthorized('Invalid email or password');

    startSession(res, user);
    return ok(res, toPublicUser(user), 'Login successful');
};

// POST /api/auth/logout — FR-03
export const logout = (req, res) => {
    endSession(res);
    return ok(res, null, 'Logged out successfully');
};

// GET /api/auth/is-authenticated
export const isAuthenticated = (req, res) => ok(res, toPublicUser(req.user));

// POST /api/auth/verify-otp — FR-04
export const verifyOTP = async (req, res) => {
    requireFields(req.body, ['code']);
    if (req.user.is_verified) throw badRequest('Account is already verified');
    if (!isValidCode(req.user, req.body.code)) {
        await burnCode(req.user);
        throw badRequest('Invalid or expired OTP code. Please request a new one');
    }

    await markVerified(req.user.user_id);
    sendWelcomeEmail(req.user.email, req.user.full_name);
    return ok(res, null, 'Account verified successfully');
};

// POST /api/auth/generate-otp — FR-04 resend
export const generateOTPCode = async (req, res) => {
    if (req.user.is_verified) throw badRequest('Account is already verified');
    if (isValidCode(req.user, req.user.OTPCode))
        throw new HttpError(429, 'An OTP was sent recently. Please wait for it to expire before requesting a new one.');

    const otp = newOtp(OTP_TTL_MS);
    await setOTP({ user_id: req.user.user_id, ...otp });
    sendVerificationEmail(req.user.email, otp.OTPCode);
    return ok(res, null, 'OTP sent successfully to email');
};

// DELETE /api/auth/delete-account — FR-05
export const deleteAccount = async (req, res) => {
    await deleteUserWithBookings(req.user.user_id);
    endSession(res);
    sendAccountDeletedEmail(req.user.email);
    return ok(res, null, 'Account deleted successfully');
};

// POST /api/auth/forgot-password — same answer whether or not the email exists.
export const forgotPassword = async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const user = email && await retrieveUserByEmail(email);
    if (user) {
        const { code, expiresAt } = issueCode(PASSWORD_RESET_TTL_MS);
        await setResetCode({ user_id: user.user_id, ResetCode: code, ResetCodeExpiryDate: expiresAt });
        const base = process.env.FRONTEND_URL || 'http://localhost:5173';
        const link = `${base}/reset-password?email=${encodeURIComponent(email)}&code=${code}`;
        sendPasswordResetEmail(email, link, user.full_name);
    }
    return ok(res, null, 'If an account exists for that email, a password reset link has been sent');
};

// POST /api/auth/reset-password
export const resetPassword = async (req, res) => {
    requireFields(req.body, ['email', 'code', 'new_password']);
    assertStrongPassword(req.body.new_password);

    const user = await retrieveUserByEmail(normalizeEmail(req.body.email));
    if (!isValidResetCode(user, req.body.code)) {
        if (user) await burnResetCode(user);
        throw badRequest('Invalid or expired reset code. Please request a new one');
    }

    await updateUsersPassword({ user_id: user.user_id, password_hash: await hashPassword(req.body.new_password) });
    await burnResetCode(user);
    return ok(res, null, 'Password reset successfully. Please log in with your new password');
};

// PUT /api/auth/change-password — FR-06
export const changePassword = async (req, res) => {
    requireFields(req.body, ['current_password', 'new_password']);
    if (!await bcrypt.compare(String(req.body.current_password), req.user.password_hash))
        throw badRequest('Current password is incorrect');
    assertStrongPassword(req.body.new_password);

    await updateUsersPassword({ user_id: req.user.user_id, password_hash: await hashPassword(req.body.new_password) });
    return ok(res, null, 'Password updated successfully');
};

// GET /api/auth/profile — FR-05
export const getProfile = (req, res) => ok(res, toPublicUser(req.user));

// PUT /api/auth/profile — FR-05 (email and role are not editable here)
export const updateProfile = async (req, res) => {
    assertTextFields(req.body, USER_TEXT_FIELDS);
    for (const field of ['first_name', 'last_name'])
        if (req.body[field] !== undefined && !String(req.body[field]).trim())
            throw badRequest(`${field} cannot be empty`);
    if (req.body.birth_date) validDate(req.body.birth_date, 'birth_date');
    if (req.body.national_id !== undefined) assertNationalId(req.body.national_id);

    await updateUserProfile(req.user.user_id, req.body).catch(onDuplicateAccount);
    return ok(res, toPublicUser(await retrieveUser(req.user.user_id)), 'Profile updated successfully');
};
