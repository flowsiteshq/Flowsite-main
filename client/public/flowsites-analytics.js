(function () {
  "use strict";
  const script = document.currentScript;
  let token = script && script.dataset.token;
  if (!script || window.top !== window.self || window.FlowSitesAnalytics) return;
  const endpoint = new URL("/api/trpc/analytics.trackWebsite", script.src).href;
  let enabled = false;
  let paths = new Set();
  let sessionId = "";
  let lastPath = "";
  let campaign = {};
  const sessionKey = () => "flowsites-session:" + token;
  let generation = 0;

  function send(path, click) {
    if (!enabled || !paths.has(path) || !sessionId) return;
    const device = /iPad|tablet/i.test(navigator.userAgent) ? "tablet" : /mobile|android/i.test(navigator.userAgent) ? "mobile" : "desktop";
    const payload = { token, path, sessionId, device, ...campaign };
    if (click) payload.click = click;
    else if (document.referrer) {
      try { payload.referrer = new URL(document.referrer).origin; } catch {}
    }
    fetch(endpoint, {
      method: "POST", credentials: "omit", keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ json: payload }),
    }).catch(() => {});
  }
  function page() {
    if (!enabled || !sessionId) return;
    const path = location.pathname.replace(/\/$/, "") || "/";
    if (path === lastPath) return;
    lastPath = path;
    const search = new URLSearchParams(location.search);
    for (const [field, parameter] of [["utmSource", "utm_source"], ["utmMedium", "utm_medium"], ["utmCampaign", "utm_campaign"]]) {
      const value = search.get(parameter);
      if (value && /^[a-z0-9 _.-]{1,100}$/i.test(value)) campaign[field] = value;
    }
    if (paths.has(path)) send(path);
  }
  function click(event) {
    if (!enabled || !event.isTrusted) return;
    const path = location.pathname.replace(/\/$/, "") || "/";
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.scrollHeight;
    if (!paths.has(path) || !width || !height) return;
    send(path, {
      x: Math.min(1, Math.max(0, event.clientX / width)),
      y: Math.min(1, Math.max(0, (event.clientY + window.scrollY) / height)),
    });
  }
  let installed = false;
  function install() {
    if (installed) return;
    installed = true;
    for (const method of ["pushState", "replaceState"]) {
      const original = history[method];
      history[method] = function () {
        const result = original.apply(this, arguments);
        page();
        return result;
      };
    }
    window.addEventListener("popstate", page);
    document.addEventListener("click", click, { capture: true, passive: true });
  }
  window.FlowSitesAnalytics = {
    enable(options) {
      if (enabled) return;
      // Call only from the site's analytics consent integration.
      paths = new Set(Array.isArray(options && options.paths) ? options.paths : ["/"]);
      enabled = true;
      const current = ++generation;
      const start = () => {
        if (!enabled || current !== generation || !token) return;
        try {
          sessionId = sessionStorage.getItem(sessionKey()) || crypto.randomUUID();
          sessionStorage.setItem(sessionKey(), sessionId);
        } catch { sessionId = crypto.randomUUID(); }
        lastPath = "";
        install();
        page();
      };
      if (token) start();
      else {
        const configUrl = new URL("/api/trpc/analytics.bootstrapWebsite", script.src).href;
        fetch(configUrl, { credentials: "omit" })
          .then(response => response.ok ? response.json() : null)
          .then(response => {
            if (!enabled || current !== generation) return;
            token = response?.result?.data?.json?.token || "";
            if (token) start();
            else enabled = false;
          })
          .catch(() => { if (current === generation) enabled = false; });
      }
    },
    disable() {
      generation++; enabled = false; lastPath = ""; sessionId = ""; campaign = {};
      try { sessionStorage.removeItem(sessionKey()); } catch {}
    },
    page,
  };
  window.dispatchEvent(new Event("flowsites:analytics-ready"));
})();
