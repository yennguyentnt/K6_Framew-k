/**
 * scenarios/browse_and_cart.test.js
 *
 * Scenario 2 – Login → Browse → View Product → Add to cart → View Cart
 *
 * Products are pre-scanned — run gển scan_products.test.js to populate the list before running this test.
 * Run: npm run productAdd  
 * Run:
 *   node scripts/k6run.js scenarios/browse_and_cart.test.js
 */

import { sleep, check, group } from 'k6';
import { SharedArray }          from 'k6/data';
import { getEnv }               from '../config/environments.js';
import { browseAndCartOptions } from '../config/options.js';
import { login }                from '../helpers/auth.js';
import { getPage, submitForm }  from '../helpers/http.js';
import { assertPageLoaded }     from '../helpers/checks.js';
import { buildSummaryHandler }  from '../helpers/report.js';

var env = getEnv();

export var options       = browseAndCartOptions;
export var handleSummary = buildSummaryHandler('browse-cart');

// ── Load pre-scanned addable products ─────────────────────────────────────────
var addableProducts = new SharedArray('addableProducts', function () {
  try {
    var arr = JSON.parse(open('../data/addable_products.json'));
    if (!arr || arr.length === 0) throw new Error('file is empty');
    return arr;
  } catch (e) {
    throw new Error(
      '[browse_and_cart] Cannot load addable_products.json: ' + e + '\n' +
      '  Fix: run  node scripts/k6run.js scenarios/scan_products.test.js  first.'
    );
  }
});

// ── Load users ────────────────────────────────────────────────────────────────
var usersFromFile = new SharedArray('usersFromFile', function () {
  try {
    var arr = JSON.parse(open('../data/users.json'));
    if (!arr || arr.length === 0) throw new Error('file is empty');
    return arr;
  } catch (e) {
    throw new Error(
      '[browse_and_cart] Cannot load users.json: ' + e + '\n' +
      '  Fix: run  npm run seed  first.'
    );
  }
});

// ── setup() ───────────────────────────────────────────────────────────────────
export function setup() {
  var users    = usersFromFile.slice();
  var products = addableProducts.slice();

  console.log('');
  console.log('[setup] ─────────────────────────────────────────────');
  console.log('[setup] Users    : ' + users.length + '  (source: data/users.json)');
  console.log('[setup] Products : ' + products.length + '  (source: data/addable_products.json)');
  console.log('[setup] Base URL : ' + env.baseUrl);
  console.log('');
  console.log('[setup] Addable products:');
  for (var i = 0; i < products.length; i++) {
    console.log('[setup]   ' + (i + 1) + '. [' + products[i].categoryPath + '] ' +
      '"' + products[i].productName + '" id=' + products[i].productId);
  }
  console.log('[setup] ─────────────────────────────────────────────');
  console.log('');

  if (users.length === 0)    throw new Error('[setup] No users.    Run: npm run seed');
  if (products.length === 0) throw new Error('[setup] No products. Run: node scripts/k6run.js scenarios/scan_products.test.js');

  return { users: users, products: products };
}

// ── Default function ──────────────────────────────────────────────────────────
export default function (data) {
  var users    = data.users;
  var products = data.products;
  var user     = users[(__VU - 1) % users.length];

  // Pick a RANDOM addable product for this iteration
  var product  = products[Math.floor(Math.random() * products.length)];

  if (__ITER === 0) {
    console.log('[VU ' + __VU + '] account  : ' + user.email);
    console.log('[VU ' + __VU + '] products : ' + products.length + ' available');
  }
  console.log('[VU ' + __VU + '] iter ' + __ITER + ' → "' + product.productName +
    '" (' + product.categoryPath + ')');

  // ── Step 1: Login ─────────────────────────────────────────────────────────
  group('01_login', function () {
    login(env.baseUrl, user.email, user.password);
    sleep(env.thinkTime);
  });

  // ── Step 2: Home page ─────────────────────────────────────────────────────
  group('02_home_page', function () {
    var home = getPage(env.baseUrl, { tags: { name: 'home_page' } });
    assertPageLoaded(home, 'Home page', 'nopCommerce');
    sleep(env.thinkTime);
  });

  // ── Step 3: Browse category page the product belongs to ───────────────────
  group('03_browse_category', function () {
    var catPage = getPage(
      env.baseUrl + product.categoryPath,
      { tags: { name: 'category_page' } }
    );
    assertPageLoaded(catPage, 'Category ' + product.categoryPath);
    sleep(env.thinkTime);
  });

  // ── Step 4: View the specific product page ────────────────────────────────
  var productPage = null;

  group('04_view_product', function () {
    productPage = getPage(product.url, { tags: { name: 'product_page' } });
    assertPageLoaded(productPage, 'Product: ' + product.productName, 'Add to cart');
    sleep(env.thinkTime);
  });

  if (!productPage || productPage.status !== 200) return;

  // ── Step 5: Add to cart ───────────────────────────────────────────────────
  var addedProductName = null;

  group('05_add_to_cart', function () {
    // Re-read the CSRF token live from the product page
    // (token changes per session — the scanned list does NOT store it)
    var token = productPage.html()
      .find('input[name="__RequestVerificationToken"]')
      .first()
      .attr('value') || null;

    var cartBody = {};
    cartBody['addtocart_' + product.productId + '_EnteredQuantity'] = '1';
    if (token) cartBody['__RequestVerificationToken'] = token;

    console.log('[VU ' + __VU + '] POST body: ' + JSON.stringify(cartBody));

    var res = submitForm(
      env.baseUrl + '/addproducttocart/details/' + product.productId + '/1',
      cartBody,
      { redirects: 0, tags: { name: 'add_to_cart' } }
    );

    console.log('[VU ' + __VU + '] Response: status=' + res.status +
      ' body=' + (res.body ? res.body.substring(0, 300) : 'null'));

    var success = res.status === 200 &&
      res.body != null &&
      res.body.includes('"success":true');

    if (success) {
      addedProductName = product.productName;
      console.log('[VU ' + __VU + '] ✓ Added "' + product.productName + '" to cart');
    } else {
      try {
        var json = JSON.parse(res.body);
        console.warn('[VU ' + __VU + '] ✗ Rejected: ' + (json.message || JSON.stringify(json)));
      } catch (_) {
        console.warn('[VU ' + __VU + '] ✗ Add-to-cart failed (non-JSON response)');
      }
    }

    var addCheck = {};
    addCheck['add to cart success'] = function (r) {
      return r.status === 200 && r.body != null && r.body.includes('"success":true');
    };
    check(res, addCheck);
    sleep(env.thinkTime);
  });

  // ── Step 6: View cart and verify product is present ───────────────────────
  group('06_view_cart', function () {
    var cartPage = getPage(env.baseUrl + '/cart', { tags: { name: 'cart_page' } });
    assertPageLoaded(cartPage, 'Shopping cart', 'Shopping cart');

    var cartChecks = {};

    cartChecks['cart has items'] = function (r) {
      return r.body != null && (
        r.body.includes('cart-item-row') ||
        (r.body.includes('shopping-cart-page') &&
         !r.body.includes('Your Shopping Cart is empty'))
      );
    };

    if (addedProductName) {
      var nameToFind = addedProductName;
      cartChecks['cart contains "' + addedProductName + '"'] = function (r) {
        return r.body != null && r.body.includes(nameToFind);
      };
    }

    check(cartPage, cartChecks);

    if (addedProductName) {
      if (cartPage.body && cartPage.body.includes(addedProductName)) {
        console.log('[VU ' + __VU + '] ✓ Cart verified — "' + addedProductName + '" present');
      } else {
        console.warn('[VU ' + __VU + '] ✗ "' + addedProductName + '" NOT found in cart');
      }
    }

    sleep(env.thinkTime);
  });
}