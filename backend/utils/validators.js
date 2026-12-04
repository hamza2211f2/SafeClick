const { URL } = require('url');

/**
 * Basic URL format validation.
 * Only http/https protocols are allowed for scanning.
 */
const isValidUrl = (value) => {
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
};

/**
 * Basic email format validation.
 * This checks shape only; it does not verify mailbox ownership.
 */
const isValidEmail = (value) => {
  if (typeof value !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
};

module.exports = {
  isValidUrl,
  isValidEmail,
};
