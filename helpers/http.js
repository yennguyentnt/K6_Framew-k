/**
 * helpers/http.js
 *
 * Single HTTP helper for ALL request types in this framework:
 *   - getPage()    → browser-style GET  (HTML pages, tracks page_load_duration)
 *   - submitForm() → HTML form POST     (application/x-www-form-urlencoded)
 *   - getJson()    → REST API GET       (JSON, Bearer token)
 *   - postJson()   → REST API POST      (JSON, Bearer token)
 *   - putJson()    → REST API PUT       (JSON, Bearer token)
 *   - patchJson()  → REST API PATCH     (JSON, Bearer token)
 *   - deleteJson() → REST API DELETE    (JSON, Bearer token)
 *   - assertJson() → check status + optional body field
 *
 * Written entirely in ES5 — no arrow functions, no template literals,
 * no const/let, no spread — avoids all K6 Babel compiler issues.
 */

import http          from 'k6/http';
import { check }     from 'k6';
import { Trend }     from 'k6/metrics';

// Custom metric — only populated by getPage(), not by JSON calls.
// Scenarios that never call getPage() must use apiThresholds (no page_load_duration).
export var pageLoadDuration = new Trend('page_load_duration', true);

// ── Header presets ────────────────────────────────────────────────────────────

var HTML_HEADERS = {
  'Accept':          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.5',
};

// Realistic browser User-Agent prevents WAF/Cloudflare 403 blocks on public APIs
var BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/**
 * Build JSON API headers.
 * Includes Content-Type, Accept, User-Agent, and optional Bearer token.
 * @param {string|null} token
 * @returns {object}
 */
function buildJsonHeaders(token) {
  var h = {};
  h['Content-Type'] = 'application/json';
  h['Accept']       = 'application/json';
  h['User-Agent']   = BROWSER_UA;
  if (token) {
    h['Authorization'] = 'Bearer ' + token;
  }
  return h;
}

// ── HTML helpers (NopCommerce / browser-style flows) ─────────────────────────

/**
 * GET an HTML page. Records duration in the page_load_duration Trend.
 * @param {string} url
 * @param {object} params  - extra k6 params (tags, redirects, etc.)
 * @returns {Response}
 */
export function getPage(url, params) {
  params = params || {};
  var h = {};
  h['Accept']          = HTML_HEADERS['Accept'];
  h['Accept-Language'] = HTML_HEADERS['Accept-Language'];
  if (params.headers) {
    var keys = Object.keys(params.headers);
    for (var i = 0; i < keys.length; i++) {
      h[keys[i]] = params.headers[keys[i]];
    }
  }
  params.headers = h;

  var res = http.get(url, params);
  pageLoadDuration.add(res.timings.duration);

  var checks = {};
  checks['GET ' + url + ' \u2192 200'] = function (r) { return r.status === 200; };
  check(res, checks);

  return res;
}

/**
 * Submit an HTML form via POST (application/x-www-form-urlencoded).
 * @param {string} url
 * @param {object} formData  - matches <input name="..."> fields
 * @param {object} params
 * @returns {Response}
 */
export function submitForm(url, formData, params) {
  params = params || {};
  var h = {};
  h['Accept']          = HTML_HEADERS['Accept'];
  h['Accept-Language'] = HTML_HEADERS['Accept-Language'];
  if (params.headers) {
    var keys = Object.keys(params.headers);
    for (var i = 0; i < keys.length; i++) {
      h[keys[i]] = params.headers[keys[i]];
    }
  }
  params.headers = h;

  var res = http.post(url, formData, params);

  var checks = {};
  checks['POST ' + url + ' \u2192 200/302'] = function (r) {
    return r.status === 200 || r.status === 302;
  };
  check(res, checks);

  return res;
}

// ── JSON / REST API helpers ───────────────────────────────────────────────────

/**
 * GET a JSON endpoint.
 * @param {string}      url
 * @param {string|null} token  - Bearer token
 * @param {object}      params
 * @returns {Response}
 */
export function getJson(url, token, params) {
  params = params || {};
  params.headers = buildJsonHeaders(token || null);
  return http.get(url, params);
}

/**
 * POST JSON to a REST endpoint.
 * @param {string}      url
 * @param {object}      payload   - will be JSON.stringify'd
 * @param {string|null} token
 * @param {object}      params
 * @returns {Response}
 */
export function postJson(url, payload, token, params) {
  params = params || {};
  params.headers = buildJsonHeaders(token || null);
  return http.post(url, JSON.stringify(payload), params);
}

/**
 * PUT JSON to a REST endpoint (full replace).
 * @param {string}      url
 * @param {object}      payload
 * @param {string|null} token
 * @param {object}      params
 * @returns {Response}
 */
export function putJson(url, payload, token, params) {
  params = params || {};
  params.headers = buildJsonHeaders(token || null);
  return http.put(url, JSON.stringify(payload), params);
}

/**
 * PATCH JSON to a REST endpoint (partial update).
 * @param {string}      url
 * @param {object}      payload
 * @param {string|null} token
 * @param {object}      params
 * @returns {Response}
 */
export function patchJson(url, payload, token, params) {
  params = params || {};
  params.headers = buildJsonHeaders(token || null);
  return http.patch(url, JSON.stringify(payload), params);
}

/**
 * DELETE a REST endpoint.
 * @param {string}      url
 * @param {string|null} token
 * @param {object}      params
 * @returns {Response}
 */
export function deleteJson(url, token, params) {
  params = params || {};
  params.headers = buildJsonHeaders(token || null);
  return http.del(url, null, params);
}

/**
 * Assert a JSON response has the expected HTTP status and optionally
 * contains a specific field in the parsed body.
 * Logs a warning with the response body when status does not match —
 * makes failures easy to diagnose without adding log calls to scenarios.
 *
 * @param {Response} res
 * @param {string}   label           - prefix shown in k6 check output
 * @param {number}   expectedStatus
 * @param {string}   [bodyField]     - key that must exist in JSON body
 */
export function assertJson(res, label, expectedStatus, bodyField) {
  if (res.status !== expectedStatus) {
    console.warn(
      label + ' — unexpected status ' + res.status +
      ' (expected ' + expectedStatus + ')' +
      '\n  URL : ' + res.url +
      '\n  Body: ' + (res.body ? res.body.substring(0, 300) : 'null')
    );
  }

  var checks = {};

  checks[label + ': status ' + expectedStatus] = function (r) {
    return r.status === expectedStatus;
  };

  checks[label + ': body not empty'] = function (r) {
    return r.body != null && r.body.length > 0;
  };

  if (bodyField) {
    checks[label + ': has field "' + bodyField + '"'] = function (r) {
      try {
        var json = JSON.parse(r.body);
        return json[bodyField] !== undefined;
      } catch (_) {
        return false;
      }
    };
  }

  check(res, checks);
}