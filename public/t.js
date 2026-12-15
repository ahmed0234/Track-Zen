/*! TrackZen page-view tracker. No cookies, no local storage. */
(function () {
  "use strict";

  // The tag that loaded this script. `document.currentScript` is null in
  // module scripts and some script loaders, so fall back to finding the tag.
  var script = document.currentScript;
  if (!script || !/\/t\.js(\?|$)/.test(script.src)) {
    var tags = document.querySelectorAll('script[src*="/t.js"]');
    script = tags[tags.length - 1];
  }
  if (!script) return;

  // The tracking ID comes from data-site, or from ?id= in the script URL for
  // installs that can't add attributes (WordPress wp_enqueue_script, site
  // builders and tag managers that only take a script URL).
  var src = new URL(script.src, location.href);
  var site = script.getAttribute("data-site") || src.searchParams.get("id");
  // Skip automated browsers and pages without a tracking ID.
  if (!site || navigator.webdriver) return;

  // Run once per site and page, even when the snippet is installed twice
  // (theme and plugin, tag manager and hardcoded, layout and page). Each copy
  // would otherwise count every page view again.
  var loaded = (window.__trackzen = window.__trackzen || {});
  if (loaded[site]) return;
  loaded[site] = true;

  var endpoint = new URL("/api/collect", src).href;
  var referrer = document.referrer || null;
  var lastPath = null;

  function send() {
    var body = JSON.stringify({
      t: site,
      u: location.href.split("#")[0],
      r: referrer,
      w: window.innerWidth,
    });
    // The first page view carries the external referrer; later in-app
    // navigations don't.
    referrer = null;

    // A string body is sent as text/plain, so no CORS preflight is needed.
    if (navigator.sendBeacon && navigator.sendBeacon(endpoint, body)) return;
    fetch(endpoint, {
      method: "POST",
      body: body,
      keepalive: true,
      credentials: "omit",
      headers: { "Content-Type": "text/plain" },
    }).catch(function () {});
  }

  // One page view per page. Pages are paths: changes to only the query string
  // (filters, search boxes, removed tracking parameters) or the hash are not
  // new pages.
  function track() {
    // A page prerendered in the background is counted when it's shown.
    if (document.prerendering) return;
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    send();
  }

  // Single-page apps (Next.js, SvelteKit, Nuxt, React Router, Astro view
  // transitions, ...): client-side navigations change the URL through the
  // History API instead of loading a page.
  ["pushState", "replaceState"].forEach(function (name) {
    var original = history[name];
    history[name] = function () {
      var result = original.apply(this, arguments);
      track();
      return result;
    };
  });
  window.addEventListener("popstate", track);

  // Back/Forward can restore a page from the browser's cache without running
  // any script; it's still a page view.
  window.addEventListener("pageshow", function (event) {
    if (!event.persisted) return;
    lastPath = null;
    track();
  });

  if (document.prerendering) {
    document.addEventListener("prerenderingchange", track, { once: true });
  } else {
    track();
  }
})();
