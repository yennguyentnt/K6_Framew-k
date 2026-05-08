/**
 * environments.js
 * Centralised environment configuration.
 * Usage: ENV=local k6 run scenarios/register.test.js
 */

const environments = {
  local: {
    baseUrl: 'http://localhost:5000',
    thinkTime: 1,       // seconds between steps (simulates real user)
  },
  staging: {
    baseUrl: 'https://staging.yourapp.com',
    thinkTime: 2,
  },
  production: {
    baseUrl: 'https://yourapp.com',
    thinkTime: 3,
  },
};

export function getEnv() {
  const key = __ENV.ENV || 'local';
  const env = environments[key];
  if (!env) throw new Error(`Unknown ENV "${key}". Choose: ${Object.keys(environments).join(', ')}`);
  return env;
}
