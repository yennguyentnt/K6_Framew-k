/**
 * scripts/k6run.js
 *
 * K6 wrapper that auto-loads .env before running any scenario.
 * Replaces typing `k6 run` directly — all env vars from .env are
 * forwarded to k6 automatically via --env flags.
 *
 * Usage (same as k6 run, just replace "k6" with "node scripts/k6run.js"):
 *   node scripts/k6run.js scenarios/gorest_create_users.test.js
 *   node scripts/k6run.js scenarios/gorest_crud.test.js
 *   node scripts/k6run.js --env USE_DB=true scenarios/browse_and_cart.test.js
 *
 * How it works:
 *   1. Reads .env from the project root via dotenv
 *   2. Converts every key=value into a k6 --env key=value flag
 *   3. Spawns: k6 run --env KEY1=VAL1 --env KEY2=VAL2 ... <your args>
 *
 * Extra --env flags passed on the command line OVERRIDE .env values,
 * so you can still do:
 *   node scripts/k6run.js --env ENV=staging scenarios/register.test.js
 */

import { spawnSync } from 'child_process';
import { config } from 'dotenv';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

var __dirname = dirname(fileURLToPath(import.meta.url));

// ── Load .env from project root ───────────────────────────────────────────────
var envPath = resolve(__dirname, '../.env');
var result = config({ path: envPath });

if (result.error) {
    // .env not found is a soft warning — not all environments need it
    console.warn('[k6run] .env not found at ' + envPath +
        ' — using system environment variables only');
} else {
    console.log('[k6run] Loaded .env from ' + envPath);
}

// ── Build --env flags from .env values ────────────────────────────────────────
// Only forward keys that k6 scenarios actually use — skip Node/system internals.
// Add any new env vars your scenarios need to this list.
var K6_ENV_KEYS = [
    'ENV',
    'K6_CLOUD',
    'K6_CLOUD_TOKEN',
    'K6_CLOUD_PROJECT_ID',
    'DB_HOST',
    'DB_PORT',
    'DB_NAME',
    'DB_USER',
    'DB_PASSWORD',
    'DB_TEST_PASSWORD',
    'DB_USER_LIMIT',
    'USE_DB',
    'GOREST_TOKEN',
    'K6API_USERNAME',
    'K6API_PASSWORD',
];

var envFlags = [];
for (var i = 0; i < K6_ENV_KEYS.length; i++) {
    var key = K6_ENV_KEYS[i];
    var val = process.env[key];
    if (val !== undefined && val !== '') {
        envFlags.push('--env');
        envFlags.push(key + '=' + val);
    }
}

// ── Build final k6 command ────────────────────────────────────────────────────
// argv: [ 'node', 'scripts/k6run.js', ...user args ]
var userArgs = process.argv.slice(2);

// Detect if the user passed a cloud run (k6 cloud vs k6 run)
var subCommand = 'run';
var filteredArgs = [];
for (var j = 0; j < userArgs.length; j++) {
    if (userArgs[j] === 'cloud') {
        subCommand = 'cloud';
    } else {
        filteredArgs.push(userArgs[j]);
    }
}

// k6 run --env KEY=VAL ... <user args>
// User args may include their own --env overrides — k6 uses the last one,
// so putting envFlags first means user args win.
var k6Args = [subCommand].concat(envFlags).concat(filteredArgs);

console.log('[k6run] k6 ' + k6Args.join(' ') + '\n');

// ── Spawn k6 ──────────────────────────────────────────────────────────────────
var proc = spawnSync('k6', k6Args, { stdio: 'inherit' });

// Mirror k6's exit code so CI correctly marks the build as passed or failed
process.exit(proc.status !== null ? proc.status : 1);