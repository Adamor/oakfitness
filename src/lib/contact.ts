/**
 * Where people send privacy and deletion requests. Set CONTACT_EMAIL in
 * Vercel (Settings → Environment Variables) so the address isn't in the repo.
 */
export const contactEmail = () => process.env.CONTACT_EMAIL?.trim() || null;
