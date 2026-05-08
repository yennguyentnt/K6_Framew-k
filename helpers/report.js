/**
 * helpers/report.js
 *
 * Shared handleSummary() — imported by every scenario.
 * Generates after each run:
 *   reports/<name>-<timestamp>.html  → open in any browser
 *   reports/<name>-<timestamp>.json  → raw data for CI / trend tracking
 *
 * htmlReport is loaded from vendor/k6-reporter.js (local, ES5-compatible).
 * This avoids two problems with fetching the CDN bundle at runtime:
 *   1. The remote URL may break or move (as we've already seen)
 *   2. K6's Babel compiler rejects modern JS syntax in remote bundles
 *
 * Usage:
 *   import { buildSummaryHandler } from '../helpers/report.js';
 *   export var handleSummary = buildSummaryHandler('register');
 */

import { htmlReport } from '../vendor/k6-reporter.js';
import { textSummary } from 'https://jslib.k6.io/k6-summary/0.0.2/index.js';

/**
 * @param {string} scenarioName  e.g. 'register' or 'browse-cart'
 * @returns {function}
 */
export function buildSummaryHandler(scenarioName) {
    return function (data) {
        var ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        var base = 'reports/' + scenarioName + '-' + ts;

        // Computed keys not supported by K6's Babel — build object explicitly
        var output = {};
        output[base + '.html'] = htmlReport(data);
        output[base + '.json'] = JSON.stringify(data, null, 2);
        output['stdout'] = textSummary(data, { indent: ' ', enableColors: true });
        return output;
    };
}