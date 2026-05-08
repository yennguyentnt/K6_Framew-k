/**
 * vendor/k6-reporter.js
 *
 * Self-contained HTML report generator compatible with K6's Babel compiler.
 * Written in ES5 — no arrow functions, no template literals, no computed keys,
 * no spread operators — all of which K6's bundled Babel chokes on.
 *
 * Produces a self-contained single-file HTML report you can open in any browser.
 *
 * To update: download the latest bundle and replace this file:
 *   curl -o vendor/k6-reporter.js \
 *     https://raw.githubusercontent.com/benc-uk/k6-reporter/main/dist/bundle.js
 * If the bundle has syntax errors in K6, keep this local version.
 */

export function htmlReport(data) {
  var metrics  = data.metrics  || {};
  var checks   = data.root_group && data.root_group.checks ? data.root_group.checks : {};

  // ── helpers ──────────────────────────────────────────────────────────────
  function fmt(v, unit) {
    if (v === undefined || v === null) return 'n/a';
    var n = Math.round(v * 100) / 100;
    return unit ? n + ' ' + unit : String(n);
  }

  function fmtMs(v) {
    if (v === undefined || v === null) return 'n/a';
    return (Math.round(v * 100) / 100) + ' ms';
  }

  function metricRow(label, key, prop) {
    var m = metrics[key];
    if (!m) return '';
    var val = m.values ? m.values[prop || 'avg'] : null;
    return '<tr><td>' + label + '</td>' +
           '<td>' + fmtMs(m.values ? m.values['avg']  : null) + '</td>' +
           '<td>' + fmtMs(m.values ? m.values['med']  : null) + '</td>' +
           '<td>' + fmtMs(m.values ? m.values['p(90)'] : null) + '</td>' +
           '<td>' + fmtMs(m.values ? m.values['p(95)'] : null) + '</td>' +
           '<td>' + fmtMs(m.values ? m.values['max']  : null) + '</td>' +
           '</tr>';
  }

  // ── checks table ─────────────────────────────────────────────────────────
  var checksHtml = '';
  var checkKeys  = Object.keys(checks);
  for (var ci = 0; ci < checkKeys.length; ci++) {
    var ck = checkKeys[ci];
    var c  = checks[ck];
    var ok = c.fails === 0;
    checksHtml += '<tr>' +
      '<td>' + ck + '</td>' +
      '<td style="color:' + (ok ? '#27500A' : '#A32D2D') + '">' + (ok ? 'PASS' : 'FAIL') + '</td>' +
      '<td>' + (c.passes || 0) + '</td>' +
      '<td>' + (c.fails  || 0) + '</td>' +
      '</tr>';
  }

  // ── summary numbers ───────────────────────────────────────────────────────
  var httpReqs    = metrics.http_reqs         ? metrics.http_reqs.values.count        : 0;
  var httpFailed  = metrics.http_req_failed   ? metrics.http_req_failed.values.rate   : 0;
  var iterations  = metrics.iterations        ? metrics.iterations.values.count       : 0;
  var vusMax      = metrics.vus_max           ? metrics.vus_max.values.max            : 0;
  var dataSent    = metrics.data_sent         ? metrics.data_sent.values.count        : 0;
  var dataRecv    = metrics.data_received     ? metrics.data_received.values.count    : 0;

  function fmtBytes(b) {
    if (b > 1048576) return fmt(b / 1048576) + ' MB';
    if (b > 1024)    return fmt(b / 1024)    + ' kB';
    return b + ' B';
  }

  // ── thresholds table ──────────────────────────────────────────────────────
  var thresholdsHtml = '';
  var thresholdKeys  = Object.keys(data.metrics || {});
  for (var ti = 0; ti < thresholdKeys.length; ti++) {
    var tk = thresholdKeys[ti];
    var tm = data.metrics[tk];
    if (!tm || !tm.thresholds) continue;
    var tNames = Object.keys(tm.thresholds);
    for (var tni = 0; tni < tNames.length; tni++) {
      var tn  = tNames[tni];
      var thr = tm.thresholds[tn];
      var pass = !thr.ok === false; // thr.ok === true means passed
      thresholdsHtml += '<tr>' +
        '<td>' + tk + '</td>' +
        '<td><code>' + tn + '</code></td>' +
        '<td style="color:' + (thr.ok ? '#27500A' : '#A32D2D') + '">' + (thr.ok ? 'PASS' : 'FAIL') + '</td>' +
        '</tr>';
    }
  }

  // ── full HTML page ────────────────────────────────────────────────────────
  return '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>K6 Performance Report</title>' +
    '<style>' +
      'body{font-family:system-ui,sans-serif;margin:0;padding:24px;background:#f5f5f3;color:#1a1a18}' +
      'h1{font-size:22px;font-weight:500;margin:0 0 4px}' +
      'p.sub{color:#5f5e5a;font-size:13px;margin:0 0 24px}' +
      '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:24px}' +
      '.card{background:#fff;border:0.5px solid #d3d1c7;border-radius:8px;padding:16px}' +
      '.card .label{font-size:12px;color:#888780;margin:0 0 4px}' +
      '.card .value{font-size:22px;font-weight:500;margin:0}' +
      '.card .note{font-size:11px;color:#888780;margin:4px 0 0}' +
      'section{background:#fff;border:0.5px solid #d3d1c7;border-radius:12px;padding:16px 20px;margin-bottom:16px}' +
      'section h2{font-size:14px;font-weight:500;margin:0 0 12px}' +
      'table{width:100%;border-collapse:collapse;font-size:13px}' +
      'th{text-align:left;padding:6px 8px;border-bottom:1px solid #d3d1c7;color:#888780;font-weight:400}' +
      'td{padding:6px 8px;border-bottom:0.5px solid #f1efe8}' +
      'tr:last-child td{border-bottom:none}' +
      'code{font-family:monospace;font-size:12px}' +
    '</style></head><body>' +
    '<h1>K6 Performance Report</h1>' +
    '<p class="sub">Generated ' + new Date().toUTCString() + '</p>' +

    '<div class="grid">' +
      '<div class="card"><p class="label">Total requests</p><p class="value">' + httpReqs + '</p></div>' +
      '<div class="card"><p class="label">Iterations</p><p class="value">' + iterations + '</p></div>' +
      '<div class="card"><p class="label">Peak VUs</p><p class="value">' + vusMax + '</p></div>' +
      '<div class="card"><p class="label">Failure rate</p>' +
        '<p class="value" style="color:' + (httpFailed > 0.02 ? '#A32D2D' : '#27500A') + '">' +
        (Math.round(httpFailed * 10000) / 100) + '%</p></div>' +
      '<div class="card"><p class="label">Data sent</p><p class="value">' + fmtBytes(dataSent) + '</p></div>' +
      '<div class="card"><p class="label">Data received</p><p class="value">' + fmtBytes(dataRecv) + '</p></div>' +
    '</div>' +

    '<section><h2>Response times</h2>' +
      '<table><thead><tr>' +
        '<th>Metric</th><th>Avg</th><th>Median</th><th>p90</th><th>p95</th><th>Max</th>' +
      '</tr></thead><tbody>' +
        metricRow('HTTP request duration', 'http_req_duration') +
        metricRow('Time to first byte',    'http_req_waiting') +
        metricRow('Receiving',             'http_req_receiving') +
        metricRow('Sending',               'http_req_sending') +
        metricRow('Connecting',            'http_req_connecting') +
        metricRow('Page load duration',    'page_load_duration') +
        metricRow('Iteration duration',    'iteration_duration') +
      '</tbody></table>' +
    '</section>' +

    (thresholdsHtml ? '<section><h2>Thresholds</h2>' +
      '<table><thead><tr><th>Metric</th><th>Condition</th><th>Result</th></tr></thead>' +
      '<tbody>' + thresholdsHtml + '</tbody></table></section>' : '') +

    (checksHtml ? '<section><h2>Checks</h2>' +
      '<table><thead><tr><th>Check</th><th>Result</th><th>Passes</th><th>Fails</th></tr></thead>' +
      '<tbody>' + checksHtml + '</tbody></table></section>' : '') +

    '</body></html>';
}