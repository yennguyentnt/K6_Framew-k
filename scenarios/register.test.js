/*
 * Scenario 1 – Register new accounts on NopCommerce
 * Run: k6 run scenarios/register.test.js  
 */

import { sleep, check, group } from 'k6';
import { getEnv }              from '../config/environments.js';
import { registerOptions }     from '../config/options.js';
import { getPage, submitForm } from '../helpers/http.js';
import { assertPageLoaded }    from '../helpers/checks.js';
import { generateUser }        from '../data/generators.js';
import { buildSummaryHandler } from '../helpers/report.js';

var env = getEnv();

export var options       = registerOptions;
export var handleSummary = buildSummaryHandler('register');

export default function () {
  var user        = generateUser();
  var registerUrl = env.baseUrl + '/register';
  var token       = null;

  group('01_load_register_page', function () {
    var page = getPage(registerUrl, { tags: { name: 'register_page' } });
    assertPageLoaded(page, 'Registration page', 'Register');
    token = page.html().find('input[name="__RequestVerificationToken"]').first().attr('value');
    sleep(env.thinkTime);
  });

  group('02_submit_registration', function () {
    var res = submitForm(
      registerUrl,
      {
        Gender:                     'M',
        FirstName:                  user.firstName,
        LastName:                   user.lastName,
        Email:                      user.email,
        Company:                    user.company,
        Password:                   user.password,
        ConfirmPassword:            user.password,
        DateOfBirthDay:             '1',
        DateOfBirthMonth:           '1',
        DateOfBirthYear:            '1990',
        __RequestVerificationToken: token,
      },
      { redirects: 5, tags: { name: 'register_submit' } }
    );

    var checks = {};
    checks['registration successful'] = function (r) {
      return r.url.includes('registerresult') ||
        (r.body != null && r.body.includes('Your registration completed'));
    };
    check(res, checks);
    sleep(env.thinkTime);
  });
}