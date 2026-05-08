/**
 * scripts/generate-products.js
 *
 * Node.js script — run with:
 *   node scripts/generate-products.js
 *   npm run generate-products
 *
 * Scans NopCommerce categories, finds every product that can be added
 * to cart WITHOUT selecting required attributes, and writes the result
 * to data/addable_products.json.
 *
 * Uses Node.js built-in fetch (Node 18+) — no extra dependencies.
 */

import { config }               from 'dotenv';
import { writeFileSync, mkdirSync } from 'fs';
import { resolve, dirname }     from 'path';
import { fileURLToPath }        from 'url';

var __dirname = dirname(fileURLToPath(import.meta.url));
var ROOT      = resolve(__dirname, '..');

// ── Load .env ─────────────────────────────────────────────────────────────────
config({ path: resolve(ROOT, '.env') });

// ── Base URL ──────────────────────────────────────────────────────────────────
var BASE_URLS = {
  local:      process.env.BASE_URL || 'http://localhost',
  staging:    'https://staging.yourapp.com',
  production: 'https://yourapp.com',
};
var envKey   = process.env.ENV || 'local';
var BASE_URL = BASE_URLS[envKey] || BASE_URLS.local;

var CATEGORY_PATHS = [
  '/desktops','/notebooks', '/software', '/camera-photo', '/cell-phones', '/others',
  '/shoes', '/clothing', '/accessories', '/digital-downloads', '/books', '/jewelry', '/gift-cards'
];

var OUTPUT_FILE = resolve(ROOT, 'data', 'addable_products.json');

var BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
  'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// ── HTTP ──────────────────────────────────────────────────────────────────────

async function getPage(url) {
  try {
    var res = await fetch(url, {
      headers: { 'User-Agent': BROWSER_UA, 'Accept': 'text/html' },
      redirect: 'follow',
    });
    return res.ok ? res.text() : null;
  } catch (e) {
    console.warn('  [fetch] ' + url + ' — ' + e.message);
    return null;
  }
}

// ── HTML helpers ──────────────────────────────────────────────────────────────

/**
 * Strip <script> and <style> blocks so their content can't
 * trigger false positives / negatives in our attribute checks.
 */
function stripScriptsAndStyles(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');
}

/**
 * Collect all product page URLs listed on a category page.
 * Handles NopCommerce pagination (?pagenumber=N).
 */
function extractProductLinks(html, baseUrl) {
  var links = [];

  // NopCommerce renders product links inside .product-title elements
  // Handles nested tags between the wrapper and the <a>
  var patterns = [
    /class="item-box"[\s\S]{0,500}?href="(\/[^"#?][^"]*)"/gi,
  ];

  for (var pi = 0; pi < patterns.length; pi++) {
    var re = patterns[pi];
    var m;
    re.lastIndex = 0;
    while ((m = re.exec(html)) !== null) {
      var href = m[1];
      if (!href || href === '/') continue;
      if (href.indexOf('http') !== 0) href = baseUrl + href;
      if (links.indexOf(href) === -1) links.push(href);
    }
    if (links.length > 0) break; // stop at first pattern that gives results
  }

  return links;
}

/**
 * Determine whether a product page requires attribute selection.
 *
 * NopCommerce signals required attributes in several ways:
 *   1. <label class="required">          — asterisk label next to the field
 *   2. name="product_attribute_..."      — any attribute input (select/radio/checkbox/text)
 *   3. <input ... required>              — HTML5 required attribute
 *   4. <div class="attributes"> ... </div> — wrapper div for all attribute controls
 *
 * Strategy: strip JS/CSS first to avoid false matches inside inline code,
 * then check all four signals. If ANY fires, the product needs attributes.
 */
function hasRequiredAttributes(html) {
  var clean = stripScriptsAndStyles(html);

  // Signal 1: label with class "required" (both quote styles)
  if (/class\s*=\s*["'][^"']*\brequired\b[^"']*["']/i.test(clean)) {
    return true;
  }

  // Signal 2: any product_attribute_ named input (both quote styles)
  if (/name\s*=\s*["']product_attribute_/i.test(clean)) {
    return true;
  }

  // Signal 3: HTML5 required attribute on an input/select/textarea
  if (/<(?:input|select|textarea)[^>]+\srequired[\s/>]/i.test(clean)) {
    return true;
  }

  // Signal 4: NopCommerce attribute wrapper div exists and is non-empty
  // The div.attributes contains all product attribute controls.
  // If it exists and has any <dt> / <dd> / <li> children, attributes are present.
  var attrDivMatch = clean.match(
    /<div[^>]+class\s*=\s*["'][^"']*\battributes\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i
  );
  if (attrDivMatch) {
    var attrContent = attrDivMatch[1];
    if (/<(?:dt|dd|li|input|select|textarea)/i.test(attrContent)) {
      return true;
    }
  }

  return false;
}

/**
 * Return true if the product page has an add-to-cart form.
 */
function hasAddToCartForm(html) {
  return /addproducttocart/i.test(html);
}

/**
 * Extract the numeric product ID from the add-to-cart form action.
 */
function extractProductId(html) {
  var m;
  m = html.match(/addproducttocart\/details\/(\d+)/);
  if (m) return m[1];

  m = html.match(/name\s*=\s*["']addtocart_(\d+)_EnteredQuantity["']/i);
  if (m) return m[1];

  m = html.match(/data-productid\s*=\s*["'](\d+)["']/i);
  if (m) return m[1];

  return null;
}

/**
 * Extract the product name from the <h1> on the product detail page.
 */
function extractProductName(html) {
  // Try the semantic product name wrapper first
  var m = html.match(/<h1[^>]*itemprop\s*=\s*["']name["'][^>]*>([\s\S]*?)<\/h1>/i);
  if (!m) m = html.match(/<h1[^>]*class\s*=\s*["'][^"']*product[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i);
  if (!m) m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (!m) return '';
  return m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim();
}

/**
 * Return true if the category page has a "next page" pagination link.
 */
function hasNextPage(html) {
  return /class\s*=\s*["'][^"']*\bnext-page\b/i.test(html) ||
         /<a[^>]+class\s*=\s*["'][^"']*\bnext\b/i.test(html);
}

// ── Scanner ───────────────────────────────────────────────────────────────────

async function collectProductUrls(categoryPath) {
  var urls    = [];
  var pageNum = 1;
  var hasMore = true;

  while (hasMore) {
    var pageUrl = pageNum === 1
      ? BASE_URL + categoryPath
      : BASE_URL + categoryPath + '?pagenumber=' + pageNum;

    var html = await getPage(pageUrl);
    if (!html) break;

    var links = extractProductLinks(html, BASE_URL);

    if (links.length === 0) {
      hasMore = false;
    } else {
      for (var i = 0; i < links.length; i++) {
        if (urls.indexOf(links[i]) === -1) urls.push(links[i]);
      }
      hasMore = hasNextPage(html);
      pageNum++;
    }
  }

  console.log('  ' + categoryPath + ' → ' + urls.length + ' URL(s)');
  return urls;
}

async function inspectProduct(productUrl, categoryPath) {

  // ── STEP 1: Open product page ────────────────────
  var pageRes = await fetch(productUrl, {
    method: 'GET',
    headers: {
      'User-Agent': BROWSER_UA,
      'Accept': 'text/html,application/xhtml+xml',
    },
  });

  if (!pageRes.ok) {
    console.log(
      '  skip (failed page): ' +
      productUrl
    );

    return null;
  }

  // ── IMPORTANT: preserve cookies ──────────────────
  var rawCookies =
    pageRes.headers.get('set-cookie') || '';

  // Convert Set-Cookie header → Cookie header
  var cookies = rawCookies
    .split(',')
    .map(function (c) {
      return c.split(';')[0].trim();
    })
    .join('; ');

  var html =
    await pageRes.text();

  // ── Must have add-to-cart ────────────────────────
  if (!hasAddToCartForm(html)) {

    console.log(
      '  skip (no cart form): ' +
      productUrl
    );

    return null;
  }

  // ── Product ID ───────────────────────────────────
  var productId =
    extractProductId(html);

  if (!productId) {

    console.log(
      '  skip (no productId): ' +
      productUrl
    );

    return null;
  }

  // ── Product Name ─────────────────────────────────
  var productName =
    extractProductName(html);

  // ── CSRF Token ───────────────────────────────────
  var tokenMatch = html.match(
    /name="__RequestVerificationToken"[^>]*value="([^"]+)"/i
  );

  var token =
    tokenMatch
      ? tokenMatch[1]
      : '';

  // ── Build form body ──────────────────────────────
  var form =
    new URLSearchParams();

  form.append(
    'addtocart_' +
      productId +
      '_EnteredQuantity',
    '1'
  );

  if (token) {
    form.append(
      '__RequestVerificationToken',
      token
    );
  }

  // ── STEP 2: REAL Add-To-Cart API ─────────────────
  var apiUrl =
    BASE_URL +
    '/addproducttocart/details/' +
    productId +
    '/1';

  try {

    var apiRes = await fetch(apiUrl, {

      method: 'POST',

      redirect: 'manual',

      headers: {

        'Content-Type':
          'application/x-www-form-urlencoded; charset=UTF-8',

        'User-Agent':
          BROWSER_UA,

        'Accept':
          'application/json, text/javascript, */*; q=0.01',

        'X-Requested-With':
          'XMLHttpRequest',

        'Origin':
          BASE_URL,

        'Referer':
          productUrl,

        'Cookie':
          cookies,
      },

      body: form.toString(),
    });

    var text =
      await apiRes.text();

    // DEBUG
    console.log(
      '  API status=' +
      apiRes.status +
      ' product=' +
      productName
    );

    console.log(
      '  API body=' +
      text.substring(0, 200)
    );

    // ── SUCCESS ────────────────────────────────────
    try {

      var json =
        JSON.parse(text);

      if (json.success === true) {

        console.log(
          '  ✓ "' +
          productName +
          '" id=' +
          productId
        );

        return {
          url: productUrl,
          productId: productId,
          productName: productName,
          categoryPath: categoryPath,
        };
      }

    } catch (_) {
    }

    console.log(
      '  skip (requires input): ' +
      productName
    );

    return null;

  } catch (e) {

    console.log(
      '  API error: ' +
      productName +
      ' — ' +
      e.message
    );

    return null;
  }
}
async function main() {
  console.log('');
  console.log('[generate-products] ENV     : ' + envKey);
  console.log('[generate-products] Base URL: ' + BASE_URL);
  console.log('[generate-products] Output  : data/addable_products.json');
  console.log('');

  var allProducts = [];

  for (var ci = 0; ci < CATEGORY_PATHS.length; ci++) {
    var cat = CATEGORY_PATHS[ci];
    console.log('[' + cat + ']');
    var urls = await collectProductUrls(cat);
    for (var pi = 0; pi < urls.length; pi++) {
      var product = await inspectProduct(urls[pi], cat);
      if (product) allProducts.push(product);
    }
    console.log('');
  }

  // Write file
  mkdirSync(resolve(ROOT, 'data'), { recursive: true });
  writeFileSync(OUTPUT_FILE, JSON.stringify(allProducts, null, 2));

  // Summary
  console.log('[generate-products] ─────────────────────────────────────');
  console.log('[generate-products] Total addable: ' + allProducts.length);
  console.log('');

  var byCategory = {};
  for (var ai = 0; ai < allProducts.length; ai++) {
    var p = allProducts[ai];
    if (!byCategory[p.categoryPath]) byCategory[p.categoryPath] = [];
    byCategory[p.categoryPath].push(p.productName);
  }
  var cats = Object.keys(byCategory);
  for (var ki = 0; ki < cats.length; ki++) {
    var names = byCategory[cats[ki]];
    console.log('[generate-products] ' + cats[ki] + ' (' + names.length + ')');
    for (var ni = 0; ni < names.length; ni++) {
      console.log('[generate-products]   • ' + names[ni]);
    }
  }
  console.log('[generate-products] ─────────────────────────────────────');

  if (allProducts.length === 0) {
    console.error('\nWARNING: 0 products found. Check NopCommerce is running on ' + BASE_URL);
    process.exit(1);
  }

  console.log('[generate-products] Written: data/addable_products.json');
  console.log('');
}

main().catch(function (e) {
  console.error('[generate-products] Fatal: ' + e.message);
  process.exit(1);
});