import dotenv from 'dotenv';
dotenv.config({ quiet: true });

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Send a transactional email via Brevo HTTP API.
 * Uses native fetch (Node ≥ 18) — no extra packages needed.
 *
 * @param {{ to: string, subject: string, html: string }} options
 */
export const sendEmail = async ({ to, subject, html }) => {
    const apiKey = process.env.BREVO_API_KEY;
    const sender = process.env.SMTP_SENDER;

    if (!apiKey) throw new Error('BREVO_API_KEY is not set in .env');
    if (!sender) throw new Error('SMTP_SENDER is not set in .env');

    const body = {
        sender:      { email: sender },
        to:          [{ email: to }],
        subject,
        htmlContent: html,
    };

    const res = await fetch(BREVO_API_URL, {
        method:  'POST',
        headers: {
            'accept':       'application/json',
            'content-type': 'application/json',
            'api-key':      apiKey,
        },
        body: JSON.stringify(body),
    });

    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(`Brevo API error ${res.status}: ${err.message ?? JSON.stringify(err)}`);
    }

    return res.json();
};
