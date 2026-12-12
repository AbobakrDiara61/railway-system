import { sendEmail } from '../config/brevo.js';
import {
    WELCOME_EMAIL_TEMPLATE,
    OTP_VERIFICATION_EMAIL_TEMPLATE,
    ACCOUNT_DELETED_TEMPLATE,
    PASSWORD_RESET_REQUEST_TEMPLATE,
} from './templates.js';

export const sendVerificationEmail = async (email, OTPCode) => {
    try {
        await sendEmail({
            to:      email,
            subject: 'Verify Your Email',
            html:    OTP_VERIFICATION_EMAIL_TEMPLATE(OTPCode),
        });
    } catch (error) {
        console.error('Verification email failed:', error.message);
    }
};

export const sendPasswordResetEmail = async (email, resetLink, userName) => {
    try {
        await sendEmail({
            to:      email,
            subject: 'Reset Your Password',
            html:    PASSWORD_RESET_REQUEST_TEMPLATE(resetLink, userName),
        });
    } catch (error) {
        console.error('Password reset email failed:', error.message);
    }
};

export const sendWelcomeEmail = async (email, full_name) => {
    try {
        await sendEmail({
            to:      email,
            subject: 'Welcome to our platform',
            html:    WELCOME_EMAIL_TEMPLATE(full_name),
        });
    } catch (error) {
        console.error('Welcome email failed:', error.message);
    }
};

export const sendAccountDeletedEmail = async (email) => {
    try {
        await sendEmail({
            to:      email,
            subject: 'Your account has been deleted',
            html:    ACCOUNT_DELETED_TEMPLATE(),
        });
    } catch (error) {
        console.error('Account deleted email failed:', error.message);
    }
};

// kept for backward compat (used nowhere in routes, but exported)
export const sendTestEmail = async () => {
    try {
        await sendEmail({
            to:      'muhammad.bakr2005@gmail.com',
            subject: 'Test Email',
            html:    '<h1>Hello World</h1>',
        });
        console.log('Test email sent');
    } catch (error) {
        console.error('Test email failed:', error.message);
    }
};