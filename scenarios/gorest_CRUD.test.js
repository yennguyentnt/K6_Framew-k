/*
 * Task 2 – GoREST: Full CRUD flow (5 iter/s × 30 s, 10 VUs)
 *
 * Flow: Create → Get → Update → Delete
 *  * Run: k6 run --env GOREST_TOKEN=<your_token> scenarios/gorest_CRUD.test.js
 */

import { sleep, check, group } from 'k6';
import { gorestCrudOptions } from '../config/options.js';
import { postJson, getJson, patchJson, deleteJson, assertJson } from '../helpers/http.js';
import { generateGorestUser, generateGorestUserUpdate } from '../data/generators.js';
import { buildSummaryHandler } from '../helpers/report.js';

var BASE_URL = 'https://gorest.co.in/public/v2';

export var options = gorestCrudOptions;
export var handleSummary = buildSummaryHandler('gorest-crud');

export default function () {
    if (!__ENV.GOREST_TOKEN) {
        console.error('GOREST_TOKEN is required. Add it to your .env file.');
        return;
    }

    var token = __ENV.GOREST_TOKEN;
    var user = generateGorestUser();
    var userId = null;

    // ── Step 1: CREATE ─────────────────────────────────────────────────────────
    group('01_create_user', function () {
        var res = postJson(
            BASE_URL + '/users',
            { name: user.name, gender: user.gender, email: user.email, status: user.status },
            token,
            { tags: { name: 'gorest_create' } }
        );

        assertJson(res, 'Create', 201, 'id');

        if (res.status === 201) {
            try {
                userId = JSON.parse(res.body).id;
                console.log('VU ' + __VU + ' iter ' + __ITER + ': created id=' + userId);
            } catch (_) { }
        }
        sleep(0.5);
    });

    // Abort if create failed — remaining steps need the id
    if (!userId) {
        console.warn('VU ' + __VU + ': CREATE failed — aborting iteration');
        return;
    }

    // ── Step 2: GET ────────────────────────────────────────────────────────────
    group('02_get_user', function () {
        var res = getJson(
            BASE_URL + '/users/' + userId,
            token,
            { tags: { name: 'gorest_get' } }
        );

        assertJson(res, 'Get', 200, 'id');

        var checks = {};
        checks['Get: id matches'] = function (r) {
            try { return JSON.parse(r.body).id === userId; }
            catch (_) { return false; }
        };
        check(res, checks);
        sleep(0.5);
    });

    // ── Step 3: UPDATE (PATCH) ─────────────────────────────────────────────────
    group('03_update_user', function () {
        var update = generateGorestUserUpdate();
        var res = patchJson(
            BASE_URL + '/users/' + userId,
            { name: update.name, status: update.status },
            token,
            { tags: { name: 'gorest_update' } }
        );

        assertJson(res, 'Update', 200, 'id');

        var checks = {};
        checks['Update: name was changed'] = function (r) {
            try { return JSON.parse(r.body).name === update.name; }
            catch (_) { return false; }
        };
        checks['Update: status is inactive'] = function (r) {
            try { return JSON.parse(r.body).status === 'inactive'; }
            catch (_) { return false; }
        };
        check(res, checks);
        sleep(0.5);
    });

    // ── Step 4: DELETE ─────────────────────────────────────────────────────────
    group('04_delete_user', function () {
        var res = deleteJson(
            BASE_URL + '/users/' + userId,
            token,
            { tags: { name: 'gorest_delete' } }
        );

        var checks = {};
        checks['Delete: status 204'] = function (r) { return r.status === 204; };
        check(res, checks);

        if (res.status === 204) {
            console.log('VU ' + __VU + ' iter ' + __ITER + ': deleted id=' + userId);
        }
        sleep(1);
    });
}