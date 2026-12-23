// Passwords and login sessions, using Node's built-in cryptography.
const { randomBytes, scryptSync, timingSafeEqual, createHash } = require('node:crypto');

const hashPassword = (password) => {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(password, salt, 32).toString('hex')}`;
};
const samePassword = (password, stored) => {
  const [salt, hash] = stored.split(':').map((p) => Buffer.from(p, 'hex'));
  return timingSafeEqual(scryptSync(password, salt, 32), hash);
};
// Only a fingerprint of the session token is stored, so a leaked database cannot be used to log in.
const fingerprint = (token) => createHash('sha256').update(token).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');

module.exports = { hashPassword, samePassword, fingerprint, newToken };
