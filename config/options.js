/**
 * config/options.js
 *
 * Centralised K6 options for every scenario.
 * All scenarios use uiThresholds from config/thresholds.js.
 *
 * Grafana Cloud streaming is enabled by setting K6_CLOUD=true.
 */

import { uiThresholds } from './thresholds.js';

// ── Grafana Cloud block (injected when K6_CLOUD=true) ─────────────────────────
function cloudOutput() {
  if (__ENV.K6_CLOUD !== 'true') return {};
  return {
    cloud: {
      token:     __ENV.K6_CLOUD_TOKEN,
      projectID: Number(__ENV.K6_CLOUD_PROJECT_ID),
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Scenario 1 – NopCommerce: Register new accounts
// Shape: ramp up 10 s → 5 VUs, hold 1 min, ramp down 10 s
// ─────────────────────────────────────────────────────────────────────────────
export var registerOptions = Object.assign(
  {
    thresholds: uiThresholds,
    scenarios: {
      register_users: {
        executor:         'ramping-vus',
        startVUs:          0,
        gracefulRampDown: '5s',
        stages: [
          { duration: '10s', target: 5 },
          { duration: '1m',  target: 5 },
          { duration: '10s', target: 0 },
        ],
      },
    },
  },
  cloudOutput()
);

// ─────────────────────────────────────────────────────────────────────────────
// Scenario 2 – NopCommerce: Login → Browse → Add to cart
// Shape: 10 VUs × 5 iterations each
// ─────────────────────────────────────────────────────────────────────────────
export var browseAndCartOptions = Object.assign(
  {
    thresholds: uiThresholds,
    scenarios: {
      browse_and_cart: {
        executor:    'per-vu-iterations',
        vus:          10,
        iterations:   5,
        maxDuration: '5m',
      },
    },
  },
  cloudOutput()
);

// ─────────────────────────────────────────────────────────────────────────────
// Task 1 – GoREST: Create users
// Shape: 5 VUs × 1 iteration each = 5 total user creations
// ─────────────────────────────────────────────────────────────────────────────
export var gorestCreateUsersOptions = Object.assign(
  {
    thresholds: uiThresholds,
    scenarios: {
      gorest_create_users: {
        executor:    'shared-iterations',
        vus:          5,
        iterations:   5,
        maxDuration: '2m',
      },
    },
  },
  cloudOutput()
);

// ─────────────────────────────────────────────────────────────────────────────
// Task 2 – GoREST: Full CRUD (Create → Get → Update → Delete)
// Shape: constant-arrival-rate 5 iter/s for 30 s, 10 pre-allocated VUs
// ─────────────────────────────────────────────────────────────────────────────
export var gorestCrudOptions = Object.assign(
  {
    thresholds: uiThresholds,
    scenarios: {
      gorest_crud: {
        executor:        'constant-arrival-rate',
        rate:             5,
        timeUnit:        '1s',
        duration:        '30s',
        preAllocatedVUs:  10,
        maxVUs:           10,
      },
    },
  },
  cloudOutput()
);

// ─────────────────────────────────────────────────────────────────────────────
// Smoke – 1 VU × 1 iteration (quick sanity check before a full run)
// ─────────────────────────────────────────────────────────────────────────────
export var smokeOptions = Object.assign(
  {
    thresholds: uiThresholds,
    scenarios: {
      smoke: {
        executor:    'per-vu-iterations',
        vus:          1,
        iterations:   1,
        maxDuration: '1m',
      },
    },
  },
  cloudOutput()
);

// ─────────────────────────────────────────────────────────────────────────────
// loadOptions(peakVUs, holdDuration) — generic ramp-up factory
// Example: export var options = loadOptions(20, '5m');
// ─────────────────────────────────────────────────────────────────────────────
export function loadOptions(peakVUs, holdDuration) {
  peakVUs      = peakVUs      || 10;
  holdDuration = holdDuration || '2m';
  return Object.assign(
    {
      thresholds: uiThresholds,
      scenarios: {
        load: {
          executor:         'ramping-vus',
          startVUs:          0,
          gracefulRampDown: '10s',
          stages: [
            { duration: '30s',        target: peakVUs },
            { duration: holdDuration, target: peakVUs },
            { duration: '20s',        target: 0 },
          ],
        },
      },
    },
    cloudOutput()
  );
}