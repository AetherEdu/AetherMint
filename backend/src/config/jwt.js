const MIN_JWT_SECRET_LENGTH = 32;

const INSECURE_JWT_SECRETS = new Set([
  'your-secret-key',
  'your-super-secret-jwt-key-change-this-in-production',
  'your-jwt-secret',
  'secret',
  'jwt-secret',
  'changeme',
  'change-me',
  'default',
  'password',
]);

/**
 * Validate a JWT signing/verification secret.
 * Refuses missing, empty, known placeholder, or short secrets.
 *
 * @param {string | undefined} secret
 * @returns {string}
 */
function validateJwtSecret(secret = process.env.JWT_SECRET) {
  if (typeof secret !== 'string' || secret.trim().length === 0) {
    throw new Error(
      'JWT_SECRET environment variable is required and must be set to a strong secret (minimum 32 characters, e.g. `openssl rand -hex 32`).'
    );
  }

  const normalized = secret.trim().toLowerCase();
  if (INSECURE_JWT_SECRETS.has(normalized)) {
    throw new Error(
      'JWT_SECRET is set to a known insecure placeholder value. Generate a strong secret (e.g. `openssl rand -hex 32`).'
    );
  }

  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long (received ${secret.length}). Generate a strong secret (e.g. \`openssl rand -hex 32\`).`
    );
  }

  return secret;
}

/**
 * Retrieve and validate the active JWT secret from the environment.
 * Never falls back to a hardcoded default.
 *
 * @returns {string}
 */
function getJwtSecret() {
  return validateJwtSecret(process.env.JWT_SECRET);
}

/**
 * Startup guard that fails fast if JWT_SECRET is missing or insecure.
 *
 * @returns {string}
 */
function assertJwtSecretConfigured() {
  return validateJwtSecret(process.env.JWT_SECRET);
}

module.exports = {
  MIN_JWT_SECRET_LENGTH,
  INSECURE_JWT_SECRETS,
  validateJwtSecret,
  getJwtSecret,
  assertJwtSecretConfigured,
};
