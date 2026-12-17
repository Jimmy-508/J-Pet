/* 電子Muse寵（GitHub Pages 版）離線快取
   發布新版時：同步改 index.html 的 APP_VERSION 與這裡的 VERSION，
   快取名稱跟著換，舊快取在啟用時清掉，玩家下次開啟就是新版。 */
var VERSION = "v78";
var APP_CACHE = "j-pet-app-" + VERSION;
var RUNTIME_CACHE = "j-pet-runtime"; /* 跨源檔案（IS-Net 去背模型、字型）長期快取，不隨版本清掉 */
var PRECACHE = ["./", "./index.html", "./packs.js", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then(function (cache) { return cache.addAll(PRECACHE); })
      .then(function () { return self.skipWaiting(); })
      .catch(function () { /* 預快取失敗不阻擋安裝，之後靠 fetch 時補快取 */ })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== APP_CACHE && key !== RUNTIME_CACHE) return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }

  if (url.origin === self.location.origin) {
    /* 同源：stale-while-revalidate——先給快取（離線能開、開啟快），
       背景抓新版更新快取，下次開啟就是新版。
       「檢查更新」帶 ?_v= 時間戳，網址不同會直接抓網路新版。 */
    event.respondWith(
      caches.open(APP_CACHE).then(function (cache) {
        return cache.match(req, { ignoreSearch: req.mode === "navigate" ? false : true })
          .then(function (cached) {
            var network = fetch(req).then(function (res) {
              if (res && res.ok) cache.put(req, res.clone());
              return res;
            }).catch(function () {
              if (cached) return cached;
              if (req.mode === "navigate") return cache.match("./index.html");
              throw new Error("offline");
            });
            event.waitUntil(network.catch(function () {})); /* 背景更新跑完才休眠 */
            return cached || network;
          });
      })
    );
    return;
  }

  /* 跨源（IS-Net 去背模型 onnxruntime / staticimgly、Google 字型）：
     cache-first runtime 快取——第一次線上下載後，離線也能去背；
     抓不到就讓請求照常失敗，遊戲本身不受影響。 */
  event.respondWith(
    caches.open(RUNTIME_CACHE).then(function (cache) {
      return cache.match(req).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (res) {
          if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
          return res;
        });
      });
    })
  );
});
