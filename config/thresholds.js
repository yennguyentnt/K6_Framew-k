/**
 * config/thresholds.js
 *  uiThresholds  → for HTML/browser scenarios (register, browse_and_cart)
 *                  includes page_load_duration which is only registered
 *                  when helpers/http.js is imported.
 */

export var uiThresholds = {
  http_req_duration:   ['p(95)<2000'],  // 95% of requests under 2 s
  http_req_failed:     ['rate<0.02'],   // less than 2% failures
  page_load_duration:  ['p(95)<3000'],  // custom metric from helpers/http.js
};



// Legacy export so existing imports of `thresholds` keep working unchanged
export var thresholds = uiThresholds;