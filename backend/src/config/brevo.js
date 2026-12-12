// Transactional email through the Brevo HTTP API (PDF §8.2, C-10).
const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

/** @param {{ to: string, subject: string, html: string }} options */
export const sendEmail = async ({ to, subject, html }) => {
    const apiKey = process.env.BREVO_API_KEY;
    const sender = process.env.SMTP_SENDER;
    if (!apiKey || !sender) throw new Error('email disabled (BREVO_API_KEY / SMTP_SENDER not set)');

    const res = await fetch(BREVO_API_URL, {
        method:  'POST',
        headers: { accept: 'application/json', 'content-type': 'application/json', 'api-key': apiKey },
        body:    JSON.stringify({ sender: { email: sender }, to: [{ email: to }], subject, htmlContent: html }),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(`Brevo API error ${res.status}: ${err.message ?? JSON.stringify(err)}`);
    }
    return res.json();
};
