/* Consent-gated Google Analytics 4 and the cookie banner.
   Analytics is never requested until the visitor accepts. */
(function () {
  "use strict";

  var GA_ID = "G-N8294W9LHR";
  var STORAGE_KEY = "ng_consent";
  var analyticsLoaded = false;

  function currentLang() {
    try {
      var qs = new URLSearchParams(location.search).get("lang");
      var saved = localStorage.getItem("ng_lang");
      var doc = (document.documentElement.lang || "en").slice(0, 2);
      return (qs || saved || doc) === "ar" ? "ar" : "en";
    } catch (e) {
      return "en";
    }
  }

  function readConsent() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function writeConsent(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch (e) {}
  }

  function ensureGtag() {
    window.dataLayer = window.dataLayer || [];
    if (!window.gtag) {
      window.gtag = function () { window.dataLayer.push(arguments); };
    }
    return window.gtag;
  }

  function loadAnalytics() {
    if (analyticsLoaded) return;
    analyticsLoaded = true;
    var gtag = ensureGtag();
    gtag("consent", "default", {
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "denied"
    });
    gtag("consent", "update", { analytics_storage: "granted" });
    gtag("js", new Date());
    gtag("config", GA_ID, { anonymize_ip: true });
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA_ID);
    document.head.appendChild(script);
  }

  function denyAnalytics() {
    if (window.gtag) {
      window.gtag("consent", "update", { analytics_storage: "denied" });
    }
    document.cookie.split(";").forEach(function (cookie) {
      var name = cookie.split("=")[0].trim();
      if (name === "_ga" || name.indexOf("_ga_") === 0 || name === "_gid") {
        document.cookie = name + "=; Max-Age=0; path=/; SameSite=Lax";
      }
    });
  }

  function removeBanner() {
    var existing = document.getElementById("ngConsentBanner");
    if (existing) existing.remove();
  }

  function addStyles() {
    if (document.getElementById("ngConsentStyles")) return;
    var style = document.createElement("style");
    style.id = "ngConsentStyles";
    style.textContent = [
      "#ngConsentBanner{position:fixed;z-index:120;inset-inline:16px;bottom:16px;margin:0 auto;max-width:760px;",
      "background:#ffffff;color:#20281f;border:1px solid #e6ddc9;border-radius:14px;padding:16px 18px;",
      "box-shadow:0 18px 50px -20px rgba(36,69,58,.45);font:14px/1.6 system-ui,-apple-system,sans-serif;",
      "display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap}",
      "#ngConsentBanner[dir=rtl]{direction:rtl}",
      "#ngConsentBanner p{margin:0;flex:1 1 300px;max-width:52ch}",
      "#ngConsentBanner a{color:#2f5c4c;text-decoration:underline;text-underline-offset:2px}",
      "#ngConsentBanner .ng-consent-actions{display:flex;gap:8px;flex-wrap:wrap}",
      "#ngConsentBanner button{font:inherit;font-weight:600;border-radius:9px;padding:8px 14px;cursor:pointer;border:1px solid #cfc4ab;background:#f3ede1;color:#20281f}",
      "#ngConsentBanner button.ng-accept{background:#24453a;border-color:#24453a;color:#ffffff}",
      "#ngConsentBanner button:hover{filter:brightness(.96)}",
      "#ngConsentBanner button:focus-visible{outline:3px solid #8a5f24;outline-offset:2px}",
      "@media (prefers-color-scheme:dark){#ngConsentBanner{background:#1e2722;color:#ece8df;border-color:#2e3a33}",
      "#ngConsentBanner button{background:#242f29;color:#ece8df;border-color:#3a4a40}",
      "#ngConsentBanner button.ng-accept{background:#9cc5b3;color:#121714;border-color:#9cc5b3}}",
      "@media (max-width:520px){#ngConsentBanner{inset-inline:10px;bottom:10px;padding:14px}}"
    ].join("");
    document.head.appendChild(style);
  }

  function showBanner() {
    removeBanner();
    addStyles();
    var lang = currentLang();
    var copy = lang === "ar" ? {
      dir: "rtl",
      title: "الخصوصية والتحليلات",
      text: "أستخدم Google Analytics لمعرفة الصفحات المفيدة. التحليلات متوقفة حتى توافق، ولا توجد إعلانات أو روابط عمولة. ",
      link: "اقرأ إشعار الخصوصية",
      accept: "أوافق على التحليلات",
      decline: "رفض"
    } : {
      dir: "ltr",
      title: "Privacy and analytics",
      text: "I use Google Analytics to learn which pages are useful. Analytics stays off until you accept. There are no ads or affiliate links. ",
      link: "Read the privacy notice",
      accept: "Accept analytics",
      decline: "Decline"
    };

    var banner = document.createElement("section");
    banner.id = "ngConsentBanner";
    banner.dir = copy.dir;
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", copy.title);
    banner.innerHTML =
      '<p><strong>' + copy.title + '.</strong> ' + copy.text +
      '<a href="privacy.html">' + copy.link + "</a></p>" +
      '<div class="ng-consent-actions">' +
      '<button type="button" class="ng-decline">' + copy.decline + "</button>" +
      '<button type="button" class="ng-accept">' + copy.accept + "</button>" +
      "</div>";
    document.body.appendChild(banner);

    banner.querySelector(".ng-accept").addEventListener("click", function () {
      writeConsent("granted");
      removeBanner();
      loadAnalytics();
    });
    banner.querySelector(".ng-decline").addEventListener("click", function () {
      writeConsent("denied");
      removeBanner();
      denyAnalytics();
    });
  }

  window.ngOpenConsent = showBanner;

  function init() {
    var consent = readConsent();
    if (consent === "granted") loadAnalytics();
    else if (consent !== "denied") showBanner();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
