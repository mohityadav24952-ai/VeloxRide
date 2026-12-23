const { isProduction } = require('../utils/config');

// Sends through Brevo's HTTP API (free plan). Render's free plan blocks SMTP ports,
// so an HTTP API is needed. Without a key, development prints the email instead.
const isConfigured = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);
const isAvailable = () => isConfigured() || !isProduction;

async function sendMail({ to, subject, text }) {
    if (!isConfigured()) {
        if (!isProduction) console.log(`\n--- Email to ${to}: ${subject}\n${text}\n---\n`);
        return;
    }
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-key': process.env.BREVO_API_KEY },
        body: JSON.stringify({
            sender: { name: 'VeloxRide', email: process.env.MAIL_FROM },
            to: [ { email: to } ],
            subject,
            textContent: text,
        }),
        signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Brevo answered ${response.status}: ${await response.text()}`);
}

module.exports = { isAvailable, sendMail };
