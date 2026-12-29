/*
 * Fichero Studio — local /api/* shim for the bundled (file://) Android build.
 *
 * When the WebView loads `file:///android_asset/www/index.html`, there is no Node
 * server: every relative `fetch('/api/...')` in the studio bundle would 404. This
 * classic script is loaded BEFORE the app module and patches `window.fetch` so the
 * JSON endpoints are answered by the native bridge (`window.FicheroHost`, see
 * LocalStudioApi.kt). Binary asset GETs (/api/assets/images/..., /api/assets/fonts/...)
 * are answered by WebViewClient.shouldInterceptRequest instead, because those come
 * from <img src> / FontFace url(), not from fetch().
 *
 * It only activates when `window.FicheroHost && window.location.protocol === 'file:'`
 * (i.e. in the APK without the LAN server). With the http origin (Node reachable)
 * nothing is intercepted.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;
  if (window.location.protocol !== 'file:') return;      // served by the real server
  var host = window.FicheroHost;
  if (!host || typeof host.listAssets !== 'function') return; // not in the APK shell
  if (window.__ficheroLocalApiInstalled) return;
  window.__ficheroLocalApiInstalled = true;

  var origFetch = window.fetch ? window.fetch.bind(window) : null;

  function jsonResponse(obj, status) {
    var body = JSON.stringify(obj == null ? {} : obj);
    return new Response(body, {
      status: status || 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  function errResponse(obj, status) {
    return jsonResponse(obj, status || 400);
  }

  function parseJson(text) {
    try { return JSON.parse(text); } catch (e) { return null; }
  }

  function parseQuery(url) {
    var out = {};
    var qi = url.indexOf('?');
    if (qi < 0) return out;
    var qs = url.slice(qi + 1).split('#')[0];
    if (!qs) return out;
    var parts = qs.split('&');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split('=');
      var k = decodeURIComponent((kv[0] || '').replace(/\+/g, ' '));
      var v = decodeURIComponent((kv.slice(1).join('=') || '').replace(/\+/g, ' '));
      if (k) out[k] = v;
    }
    return out;
  }

  function toInt(v, dflt) {
    var n = parseInt(v, 10);
    return isNaN(n) ? dflt : n;
  }

  function readBody(init) {
    if (!init || init.body == null) return null;
    var b = init.body;
    if (typeof b === 'string') return b;
    if (typeof URLSearchParams !== 'undefined' && b instanceof URLSearchParams) return b.toString();
    if (typeof Blob !== 'undefined' && b instanceof Blob) return null; // not used by the studio
    return String(b);
  }

  function handle(url, init) {
    var method = ((init && init.method) || 'GET').toUpperCase();
    var path = url.split('#')[0].split('?')[0];
    var body = readBody(init);

    // POST /api/assets/image  { originalName, mimeType, dataBase64 }
    if (path === '/api/assets/image' && method === 'POST') {
      var p = parseJson(body) || {};
      var r = parseJson(host.saveAsset('image', p.originalName || '', p.mimeType || '', p.dataBase64 || ''));
      if (r && r.error) return errResponse(r, 400);
      return jsonResponse(r, r && r.deduplicated ? 200 : 201);
    }

    // POST /api/assets/font  { originalName, mimeType, dataBase64 }
    if (path === '/api/assets/font' && method === 'POST') {
      var pf = parseJson(body) || {};
      var rf = parseJson(host.saveAsset('font', pf.originalName || '', pf.mimeType || '', pf.dataBase64 || ''));
      if (rf && rf.error) return errResponse(rf, 400);
      return jsonResponse(rf, rf && rf.deduplicated ? 200 : 201);
    }

    // GET /api/assets
    if (path === '/api/assets' && method === 'GET') {
      var la = parseJson(host.listAssets());
      if (la && la.error) return errResponse(la, 500);
      return jsonResponse(la);
    }

    // POST /api/assets/gc  { keepIds: [] }
    if (path === '/api/assets/gc' && method === 'POST') {
      var pg = parseJson(body) || {};
      var rg = parseJson(host.gcAssets(JSON.stringify(pg.keepIds || [])));
      if (rg && rg.error) return errResponse(rg, 500);
      return jsonResponse(rg);
    }

    // GET /api/scene
    if (path === '/api/scene' && method === 'GET') {
      var ls = parseJson(host.loadScene());
      if (ls && ls.error) return errResponse(ls, 500);
      return jsonResponse(ls);
    }

    // PUT /api/scene  { scene }
    if (path === '/api/scene' && (method === 'PUT' || method === 'POST')) {
      var ps = parseJson(body) || {};
      var scene = ps.scene !== undefined ? ps.scene : ps;
      var rs = parseJson(host.saveScene(JSON.stringify(scene)));
      if (rs && rs.error) return errResponse(rs, 400);
      return jsonResponse(rs);
    }

    // GET /api/assets/images/<file>  and  /api/assets/fonts/<file>
    // (normally answered by WebViewClient.shouldInterceptRequest for <img src>/FontFace;
    //  this covers the case where the page fetches them through fetch() instead)
    if (method === 'GET' && (path.indexOf('/api/assets/images/') === 0 || path.indexOf('/api/assets/fonts/') === 0)) {
      if (typeof host.readAssetDataUrl === 'function') {
        var durl = host.readAssetDataUrl(path);
        if (durl) {
          var comma = durl.indexOf(',');
          var bin = atob(durl.slice(comma + 1));
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          var mime = durl.slice(5, durl.indexOf(';', 5)) || 'application/octet-stream';
          return new Response(bytes, { status: 200, headers: { 'Content-Type': mime } });
        }
        return errResponse({ error: 'Asset not found on disk' }, 404);
      }
    }

    // POST /api/preview  { scene, previewSeq }
    if (path === '/api/preview' && method === 'POST') {
      var pv = parseJson(body) || {};
      var rp = parseJson(host.preview(JSON.stringify(pv.scene || {}), pv.previewSeq || 0));
      if (rp && rp.error) return errResponse(rp, 400);
      return jsonResponse(rp);
    }

    // ---- catalogue (vendor templates/fonts/stickers/manuals) ----------
    // GET /api/catalogue  -> { available: boolean }
    if (path === '/api/catalogue' && method === 'GET') {
      var av = false;
      try { av = !!host.catalogueAvailable(); } catch (e) { av = false; }
      return jsonResponse({ available: av });
    }

    // GET /api/catalogue/templates?q=…&page=…&per=…
    if (path === '/api/catalogue/templates' && method === 'GET') {
      var qp = parseQuery(url);
      var rt = parseJson(host.catalogueTemplates(qp.q || '', toInt(qp.page, 1), toInt(qp.per, 60)));
      if (rt && rt.error) return errResponse(rt, 500);
      return jsonResponse(rt);
    }

    // GET /api/catalogue/fonts
    if (path === '/api/catalogue/fonts' && method === 'GET') {
      var rfz = parseJson(host.catalogueFonts());
      if (rfz && rfz.error) return errResponse(rfz, 500);
      return jsonResponse(rfz);
    }

    // GET /api/catalogue/stickers
    if (path === '/api/catalogue/stickers' && method === 'GET') {
      var rsk = parseJson(host.catalogueStickers());
      if (rsk && rsk.error) return errResponse(rsk, 500);
      return jsonResponse(rsk);
    }

    // GET /api/catalogue/manuals
    if (path === '/api/catalogue/manuals' && method === 'GET') {
      var rmn = parseJson(host.catalogueManuals());
      if (rmn && rmn.error) return errResponse(rmn, 500);
      return jsonResponse(rmn);
    }

    // ---- roll feed / reverse (ESC J / ESC K via native AndroidBle) ----
    // POST /api/feed  { direction: 'forward' | 'reverse', mm: number }
    if (path === '/api/feed' && method === 'POST') {
      var fp = parseJson(body) || {};
      var direction = fp.direction === 'reverse' ? 'reverse' : 'forward';
      var rawMm = Number(fp.mm);
      if (!isFinite(rawMm) || rawMm <= 0) {
        return errResponse({ ok: false, movedMm: 0, aborted: false, error: 'Invalid feed distance.' }, 400);
      }
      var ble = window.AndroidBle;
      if (!ble || typeof ble.write !== 'function' || typeof ble.isReady !== 'function' || !ble.isReady()) {
        return errResponse({ ok: false, movedMm: 0, aborted: false, error: 'Printer not connected (BLE).' }, 503);
      }
      if (window.__ficheroFeedBusy) {
        return errResponse({ ok: false, movedMm: 0, aborted: false, error: 'Printer is busy with another operation.' }, 409);
      }
      var DOTS_PER_MM = 1648 / 210;
      var MAX_STEP_DOTS = 120;
      var targetMm = Math.max(1, Math.round(rawMm));
      var totalDots = Math.max(1, Math.round(targetMm * DOTS_PER_MM));
      var cmdHex = direction === 'reverse' ? '4b' : '4a';
      var signal = init && init.signal;
      var sentDots = 0;
      var sessionOpened = false;

      function feedHex2(n) {
        var s = (n & 0xff).toString(16);
        return s.length < 2 ? '0' + s : s;
      }
      function feedSleep(ms) {
        return new Promise(function (resolve) { setTimeout(resolve, ms); });
      }
      function feedWriteHex(h) {
        if (!ble.write(h)) throw new Error('BLE write failed');
      }
      function feedMovedMm() {
        return Math.round((sentDots / DOTS_PER_MM) * 10) / 10;
      }
      function feedStep() {
        if (signal && signal.aborted) {
          return Promise.resolve(jsonResponse({ ok: true, movedMm: feedMovedMm(), aborted: true, error: '' }));
        }
        if (sentDots >= totalDots) {
          return Promise.resolve(jsonResponse({ ok: true, movedMm: targetMm, aborted: false, error: '' }));
        }
        var step = Math.min(MAX_STEP_DOTS, totalDots - sentDots);
        feedWriteHex('1b' + cmdHex + feedHex2(step));
        sentDots += step;
        if (sentDots < totalDots) {
          return feedSleep(80).then(feedStep);
        }
        return Promise.resolve(jsonResponse({ ok: true, movedMm: targetMm, aborted: false, error: '' }));
      }
      function feedFinish(resp) {
        var close = sessionOpened
          ? feedSleep(120).then(function () {
              try { ble.write('10fffe45'); } catch (ignore) {}
            })
          : Promise.resolve();
        return close.then(function () {
          window.__ficheroFeedBusy = false;
          return resp;
        });
      }

      window.__ficheroFeedBusy = true;
      return Promise.resolve()
        .then(function () {
          // Exact verified wakeup + enable handshake matching webBleTransport.feedRoll()
          feedWriteHex('000000000000000000000000');
          return feedSleep(150);
        })
        .then(function () {
          feedWriteHex('10fffe01');
          return feedSleep(150);
        })
        .then(function () {
          sessionOpened = true;
          return feedStep();
        })
        .then(feedFinish, function (err) {
          var aborted = !!(signal && signal.aborted);
          var errRes = errResponse({
            ok: false,
            movedMm: feedMovedMm(),
            aborted: aborted,
            error: String(err && err.message || err)
          }, 500);
          return feedFinish(errRes);
        });
    }

    return null; // not handled here
  }

  window.fetch = function (input, init) {
    try {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.indexOf('/api/') === 0) {
        var res = handle(url, init);
        if (res) return Promise.resolve(res);
      }
    } catch (e) {
      return Promise.resolve(errResponse({ error: String(e && e.message || e) }, 500));
    }
    return origFetch ? origFetch(input, init) : Promise.reject(new Error('fetch unavailable'));
  };
})();
