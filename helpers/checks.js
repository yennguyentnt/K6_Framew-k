

import { check } from 'k6';

/**
 * Assert a page loaded successfully and optionally contains expected text.
 * Guards against null body (e.g. when a request fails with a network error).
 *
 * @param {Response} res
 * @param {string}   pageName  - label for the check (e.g. "Product list")
 * @param {string}   bodyText  - substring expected in the response body (optional)
 */
export function assertPageLoaded(res, pageName, bodyText) {
    var checks = {};
    checks[pageName + ': status 200'] = function (r) { return r.status === 200; };
    checks[pageName + ': body not empty'] = function (r) { return r.body != null && r.body.length > 0; };
    if (bodyText) {
        checks[pageName + ': contains "' + bodyText + '"'] = function (r) {
            return r.body != null && r.body.includes(bodyText);
        };
    }
    check(res, checks);
}

/**
 * Assert a form submission succeeded (200 or redirect).
 * @param {Response} res
 * @param {string}   actionName - label for the check (e.g. "Add to cart")
 */
export function assertFormSubmit(res, actionName) {
    var checks = {};
    checks[actionName + ': success (200/302)'] = function (r) {
        return r.status === 200 || r.status === 302;
    };
    check(res, checks);
}