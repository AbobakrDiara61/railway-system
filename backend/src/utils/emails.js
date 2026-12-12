import { sendEmail } from '../config/brevo.js';
import {
    WELCOME_EMAIL_TEMPLATE,
    OTP_VERIFICATION_EMAIL_TEMPLATE,
    ACCOUNT_DELETED_TEMPLATE,
    PASSWORD_RESET_REQUEST_TEMPLATE,
} from './templates.js';

// Transactional emails are best-effort: a failed send is logged and never
// fails the request that triggered it (callers don't await these).
const deliver = (to, subject, html) =>
    sendEmail({ to, subject, html })
        .catch(error => console.error(`Email "${subject}" to ${to} failed:`, error.message));

export const sendVerificationEmail = (email, otpCode) =>
    deliver(email, 'Verify your Rail Egypt email', OTP_VERIFICATION_EMAIL_TEMPLATE(otpCode));

export const sendWelcomeEmail = (email, fullName) =>
    deliver(email, 'Welcome to Rail Egypt', WELCOME_EMAIL_TEMPLATE(fullName));

export const sendPasswordResetEmail = (email, resetLink, fullName) =>
    deliver(email, 'Reset your Rail Egypt password', PASSWORD_RESET_REQUEST_TEMPLATE(resetLink, fullName));

export const sendAccountDeletedEmail = (email) =>
    deliver(email, 'Your Rail Egypt account has been deleted', ACCOUNT_DELETED_TEMPLATE());
