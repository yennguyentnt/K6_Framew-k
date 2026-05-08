/*
 * Task 1 – GoREST: Create users (5 VUs × 1 iteration = 5 total)
 * Run: k6 run --env GOREST_TOKEN=<your_token> scenarios/gorest_create_users.test.js
 */

import { sleep, group }                from 'k6';
import { gorestCreateUsersOptions }    from '../config/options.js';
import { postJson, assertJson }        from '../helpers/http.js';
import { generateGorestUser }          from '../data/generators.js';
import { buildSummaryHandler }         from '../helpers/report.js';

var BASE_URL = 'https://gorest.co.in/public/v2';

export var options       = gorestCreateUsersOptions;
export var handleSummary = buildSummaryHandler('gorest-create-users');

export default function () {
  if (!__ENV.GOREST_TOKEN) {
    console.error('GOREST_TOKEN is required. Add it to your .env file.');
    return;
  }

  var token = __ENV.GOREST_TOKEN;
  var user  = generateGorestUser();

  group('01_create_user', function () {
    var res = postJson(
      BASE_URL + '/users',
      { name: user.name, gender: user.gender, email: user.email, status: user.status },
      token,
      { tags: { name: 'gorest_create_user' } }
    );

    assertJson(res, 'Create user', 201, 'id');

    if (res.status === 201) {
      var created = JSON.parse(res.body);
      console.log('VU ' + __VU + ': created user id=' + created.id + ' email=' + created.email);
    }
    sleep(1);
  });
}