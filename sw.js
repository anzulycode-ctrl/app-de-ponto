/* Calculadora de Ponto - Anzuly Code — service worker (offline de verdade)
   Guarda o casco do app (página, logos, ícones, manifest) e, em tempo de
   execução, as fontes do Google e as bibliotecas de CDN. Sem internet, a
   navegação recebe a página guardada e o app abre direto no Dashboard pela
   sessão salva no aparelho. As chamadas de dados ao Supabase NUNCA são
   cacheadas nem interceptadas: ponto é dado, não arquivo.
   Este arquivo deve ficar na RAIZ do site, ao lado do index.html (sw.js):
   o navegador só deixa o service worker controlar as páginas da pasta dele
   ou acima — dentro de assets/ ele não alcança a página principal. */
var CACHE = "ponto-app-v19";
var CORE = [
  "./",
  "index.html",
  "assets/logo-az.png",
  "assets/logo.png",
  "assets/logo-az-transp.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/manifest.webmanifest",
  "assets/site/mascote-avatar.webp",
  "assets/site/mascote-oi.webp"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(CORE.map(function (u) {
        return c.add(u).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function shellFallback() {
  return caches.match("./", { ignoreSearch: true }).then(function (hit) {
    return hit || caches.match("index.html", { ignoreSearch: true });
  }).then(function (hit) {
    return hit || new Response("", { status: 504, statusText: "offline" });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }

  /* Dados do Supabase: sempre rede, nunca cache, nunca intercepta. */
  if (url.hostname.indexOf("supabase.co") >= 0) return;

  /* Navegação (abrir o app): rede primeiro — com internet, a página é
     sempre a mais nova e uma cópia fresca fica guardada; sem internet,
     entra a cópia guardada neste aparelho. */
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put("./", copy); });
        return res;
      }).catch(function () { return shellFallback(); })
    );
    return;
  }

  var isFontOrCdn = url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com" ||
    url.hostname === "cdn.jsdelivr.net";

  if (isFontOrCdn) {
    /* Fontes do Google e bibliotecas de CDN: cache primeiro (são arquivos
       fixos por versão); o que faltar é buscado uma vez e guardado. */
    e.respondWith(
      caches.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
          return res;
        }).catch(function () {
          return new Response("", { status: 504, statusText: "offline" });
        });
      })
    );
    return;
  }

  /* Arquivos do próprio app: cache primeiro, rede preenche e atualiza a
     cópia guardada para a próxima abertura. */
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return new Response("", { status: 504, statusText: "offline" });
      });
    })
  );
});
