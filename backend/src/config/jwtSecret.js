import crypto from 'node:crypto';

// The value docker-compose.yml used as a fallback until v1.7. It is public (it is
// in the repository), so a token signed with it could be forged by anyone (DEF-28).
export const PUBLIC_DEMO_SECRET = 'change-me-in-production';
export const MIN_SECRET_LENGTH = 32;

// Returns the secret the server signs sessions with. A missing, public or short
// secret is replaced by a random one: nobody can forge tokens, and the only cost
// is that sessions end when the server restarts. Set JWT_SECRET in .env to keep them.
export const resolveJwtSecret = (configured, warn = console.warn) => {
    if (configured && configured !== PUBLIC_DEMO_SECRET && configured.length >= MIN_SECRET_LENGTH)
        return configured;
    warn(`WARNING: JWT_ACCESS_SECRET is ${configured ? 'weak or the public demo value' : 'not set'}; `
        + 'using a random secret instead (sessions end on restart). Set JWT_SECRET in .env to keep them.');
    return crypto.randomBytes(48).toString('base64url');
};
