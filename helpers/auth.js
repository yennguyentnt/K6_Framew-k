
import { check } from 'k6';
import { getPage, submitForm } from './http.js';

export function login(baseUrl, email, password) {
  var loginUrl = baseUrl + '/login';

  var loginPage = getPage(loginUrl, { tags: { name: 'login_page' } });

  var token = loginPage.html()
    .find('input[name="__RequestVerificationToken"]')
    .first()
    .attr('value');

  var res = submitForm(
    loginUrl,
    {
      Email:                      email,
      Password:                   password,
      RememberMe:                 'false',
      __RequestVerificationToken: token,
    },
    { redirects: 5, tags: { name: 'login_submit' } }
  );

  var checks = {};
  checks['login successful'] = function (r) {
    return r.status === 200 && r.url.indexOf('/login') === -1;
  };
  check(res, checks);

  return res;
}