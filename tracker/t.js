/*! TrackZen tracker: page views, engagement, CTA clicks and form submissions. No cookies, no local storage. */
// Source of public/t.js, which `bun run build:tracker` minifies from this
// file (`bun run build` does it too). Edit this file, not public/t.js.
// ES5 style on purpose (it runs on customers' sites): `catch (e)` bindings
// are required there.
/* eslint-disable @typescript-eslint/no-unused-vars */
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
  // would otherwise count every event again.
  var loaded = (window.__trackzen = window.__trackzen || {});
  if (loaded[site]) return;
  loaded[site] = true;

  var endpoint = new URL("/api/collect", src).href;
  // Where this page load came from, for traffic attribution: the referrer,
  // and the landing URL's campaign parameters (UTM tags and ad click IDs).
  var referrer = document.referrer || null;
  var CAMPAIGN = /^(utm_(source|medium|campaign|content|term)|gclid|gbraid|wbraid|dclid|fbclid|msclkid|ttclid|li_fat_id|twclid|sccid|epik|igshid|igsh)$/i;
  var landing = (function () {
    var parts = [];
    try {
      // The address the page was loaded from: still has the parameters when
      // a script on the site has already removed them from the address bar.
      var nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      var from = nav && nav.name && nav.name.indexOf(location.origin) === 0 ? nav.name : location.href;
      new URL(from).searchParams.forEach(function (value, name) {
        if (CAMPAIGN.test(name)) parts.push(encodeURIComponent(name) + "=" + encodeURIComponent(value.slice(0, 200)));
      });
    } catch (e) {}
    return parts.join("&").slice(0, 1000);
  })();
  // The first page view of a page load is the visit's entry; later in-app
  // navigations aren't.
  var entry = true;
  var lastPath = null;
  // What the site collects ({ p: page views, c: conversions }), from the
  // server. Nothing is sent until it's known; events wait in `queue`.
  var config = null;
  var queue = [];
  // Conversions already sent for the current page view (deduplication).
  var sent = {};
  // The current page view: a random key made here, in memory only, that ties
  // its engagement reports to it (null until a page view has been sent), and
  // its URL (the address bar moves on before a single-page app's report).
  var pageKey = null;
  var pageUrl = null;

  function post(data) {
    data.t = site;
    data.u = (data.u || location.href).split("#")[0];
    data.w = window.innerWidth;
    var body = JSON.stringify(data);
    // A string body is sent as text/plain, so no CORS preflight is needed.
    // sendBeacon also survives the page unloading (a clicked link, a form
    // posting to another page).
    if (navigator.sendBeacon && navigator.sendBeacon(endpoint, body)) return;
    if (!window.fetch) return;
    fetch(endpoint, {
      method: "POST",
      body: body,
      keepalive: true,
      credentials: "omit",
      headers: { "Content-Type": "text/plain" },
    }).catch(function () {});
  }

  // ---------------------------------------------------------------------------
  // Page views

  // One page view per page. Pages are paths: changes to only the query string
  // (filters, search boxes, removed tracking parameters) or the hash are not
  // new pages.
  function track() {
    // A page prerendered in the background is counted when it's shown.
    if (document.prerendering || !config) return;
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    // The previous page view of a single-page app ends here. Its scroll depth
    // isn't measured again: the page on screen is already the next one.
    leave(false);
    // A new page view: its conversions are counted afresh.
    sent = {};
    formNavigated();
    if (!config.p) return;
    pageKey = newKey();
    pageUrl = location.href;
    // n: 1 marks the entry, which carries the referrer and the landing
    // parameters captured at load (the site may have removed them from the
    // URL by now).
    post(entry ? { r: referrer, n: 1, q: landing, i: pageKey } : { n: 0, i: pageKey });
    startEngagement(entry);
    entry = false;
  }

  function newKey() {
    var key = "";
    while (key.length < 16) key += Math.random().toString(36).slice(2);
    return key.slice(0, 16);
  }

  // ---------------------------------------------------------------------------
  // Engagement: how long each page view is in use, and how far down it's
  // scrolled. Reported when the visitor hides or leaves the page, or moves on
  // to another page of a single-page app; a page shown again and hidden again
  // is reported again. Every report carries the page view's totals so far, so
  // the server keeps the largest per page view and a repeated or lost report
  // can't skew the numbers.

  // Input pauses the clock after this long without any (a tab left open).
  var IDLE = 300000;
  var MAX_ENGAGED = 3600000;
  var engaged = 0; // ms counted in closed intervals
  var since = 0; // start of the open interval, 0 while paused
  var lastInput = 0;
  var depth = 0; // deepest milestone reached: 0, 25, 50, 75, 100
  // The page fit on screen when last measured, so all of it was seen.
  var fits = false;
  // A large inner element scrolls instead of the document (app-like layouts).
  var inner = false;
  // What the last report said, to skip one with nothing new.
  var reportedMs = -1;
  var reportedDepth = -1;
  var measureTimer = 0;

  function clock() {
    return window.performance && performance.now ? performance.now() : new Date().getTime();
  }

  function shown() {
    return document.visibilityState !== "hidden";
  }

  // Closes the open interval, at the moment input stopped if it went idle.
  function pause() {
    if (!since) return;
    var end = Math.min(clock(), lastInput + IDLE);
    if (end > since) engaged += end - since;
    since = 0;
  }

  function resume() {
    if (since || !pageKey || !shown()) return;
    since = lastInput = clock();
  }

  function onInput() {
    if (!pageKey) return;
    var now = clock();
    // Back from idle: the time in between isn't counted.
    if (since && now - lastInput > IDLE) {
      pause();
      since = now;
    } else if (!since && shown()) {
      since = now;
    }
    lastInput = now;
  }

  function engagedSoFar() {
    var open = since ? Math.max(0, Math.min(clock(), lastInput + IDLE) - since) : 0;
    return Math.min(Math.round(engaged + open), MAX_ENGAGED);
  }

  function milestone(seen, height) {
    // Within 2 px of the end (rounding, mobile toolbars) is the end.
    if (seen >= height - 2) return 100;
    var ratio = seen / height;
    return ratio >= 0.75 ? 75 : ratio >= 0.5 ? 50 : ratio >= 0.25 ? 25 : 0;
  }

  function reach(value) {
    if (value > depth) depth = value;
  }

  // A large element that scrolls its content (app-like layouts where the
  // document itself doesn't scroll). Small scroll areas such as menus and
  // carousels don't count.
  function scroller(el) {
    return !!(el && el.nodeType === 1 && el.clientHeight >= (window.innerHeight || 0) * 0.7 &&
      el.scrollHeight > el.clientHeight + 2 && /auto|scroll|overlay/.test(window.getComputedStyle(el).overflowY));
  }

  function measureInner(el) {
    inner = true;
    reach(milestone(el.scrollTop + el.clientHeight, el.scrollHeight));
  }

  // How much of the document has been on screen.
  function measure() {
    if (!pageKey) return;
    var doc = document.documentElement;
    var body = document.body;
    var height = Math.max(doc.scrollHeight, body ? body.scrollHeight : 0);
    var view = window.innerHeight || doc.clientHeight;
    if (!height || !view) return;
    fits = height <= view + 2;
    if (!fits) return reach(milestone((window.pageYOffset || doc.scrollTop || 0) + view, height));
    // The document fits: the content may scroll inside an element instead.
    var el = document.elementFromPoint && document.elementFromPoint((window.innerWidth || 0) / 2, view / 2);
    for (; el && el !== body && el !== doc; el = el.parentElement) {
      if (scroller(el)) return measureInner(el);
    }
  }

  var scrollQueued = false;

  function onScroll(event) {
    onInput();
    if (pageKey && scroller(event.target)) measureInner(event.target);
    if (scrollQueued) return;
    scrollQueued = true;
    (window.requestAnimationFrame || setTimeout)(function () {
      scrollQueued = false;
      measure();
    });
  }

  // `first`: the page load's first page view. The visitor may already have
  // scrolled while the site's settings loaded, so where they are counts now.
  // After a single-page app's navigation the scroll position may still be
  // the previous screen's, so that waits for the timer.
  function startEngagement(first) {
    engaged = since = depth = 0;
    fits = inner = false;
    reportedMs = reportedDepth = -1;
    resume();
    if (first) measure();
    // A page that fits on screen is never scrolled; measure it once it has
    // rendered.
    clearTimeout(measureTimer);
    measureTimer = setTimeout(measure, 1500);
  }

  // Reports the current page view's engagement. `remeasure`: the page on
  // screen is still this page view's (hidden or left, not replaced).
  function report(remeasure) {
    if (!pageKey || !config || !config.p) return;
    if (remeasure) measure();
    var ms = engagedSoFar();
    var reached = fits && !inner ? 100 : depth;
    // Nothing new since the last report (a pagehide right after hiding).
    if (reportedMs >= 0 && reached === reportedDepth && ms - reportedMs < 1000) return;
    reportedMs = ms;
    reportedDepth = reached;
    post({ e: "g", i: pageKey, m: ms, d: reached, u: pageUrl });
  }

  // The current page view ends (navigation, page restored from the cache).
  function leave(remeasure) {
    pause();
    report(remeasure);
    clearTimeout(measureTimer);
    pageKey = null;
  }

  // ---------------------------------------------------------------------------
  // Conversions: what an element is, and where it is

  function clean(text, max) {
    text = (text || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
    return text.length > max ? text.slice(0, max) : text;
  }

  function attr(el, name) {
    return (el.getAttribute && el.getAttribute(name)) || "";
  }

  // Ordered: the first match names the conversion. More specific phrases
  // come first ("book a consultation" is a consultation, not a booking).
  var KINDS = [
    ["callback", /\b(call ?back|call me back|request (a |an )?(phone )?call)\b/],
    ["consultation", /\b(consultation|consult|discovery call|strategy call|free (assessment|audit|evaluation)|(book|schedule|request|get) (a |an |your )?(free )?(demo|call|meeting))\b/],
    ["quote", /\b(quote|quotes|quotation|estimate|estimates)\b|\bpricing proposal\b/],
    ["hire", /\b(hire (me|us|now|our|an?)\b|work with (me|us)|start (a|your) project)\b/],
    ["booking", /^(book|reserve|schedule)$|\b(book|reserve|schedule) (it|now|today|online|in|your|a|an|my|the|appointment|visit|service|session|table|room|stay|class|lesson|tour|time|slot|cleaning|repair|inspection|pickup|delivery)\b|\b(make|request|schedule|book|get) (an |a |your )?(appointment|reservation|booking)\b|\bbooking (now|online|today)\b/],
    ["call", /^(call|phone|ring)\b|\b(call|phone|ring) (us|now|today|me|our)\b|\bgive us a (call|ring)\b|\bspeak (to|with) (an?|our) (expert|advisor|specialist|agent|team|someone)\b/],
    ["contact", /\b(contact (us|me|now|today|our|the team|sales)|get in touch|reach out|(enquire|inquire|enquiry|inquiry)( now| today)?|send (us |me )?(a |an )?(message|email|enquiry|inquiry)|(email|message|text|whatsapp|chat with) (us|me)|talk to (us|sales|an expert|our team)|let'?s talk|let'?s chat)\b/],
  ];
  // Text that names navigation or reading, never a conversion.
  var NOT_CTA = /\b(learn|read|see|view|more|details|explore|discover|results|about|blog|faq|close|back|next|prev|previous|show|hide|toggle|menu|search|log ?in|sign ?in|cart|share|download|watch|play|load|reviews?|portfolio|gallery)\b/;
  var BOOKING_HOSTS = /(^|\.)(calendly\.com|cal\.com|acuityscheduling\.com|as\.me|setmore\.com|simplybook\.(me|it)|youcanbook\.me|booksy\.com|vagaro\.com|fresha\.com|mindbodyonline\.com|opentable\.com|resy\.com|tidycal\.com|zcal\.co|savvycal\.com|picktime\.com|appointy\.com|square\.site|squareup\.com|schedulicity\.com|10to8\.com|zocdoc\.com|housecallpro\.com|getjobber\.com)$/;
  var BOOKING_PATHS = /\/(book|booking|bookings|appointments?|schedule|reserve|reservations?|meetings)(\/|$)/;
  var PATH_KINDS = [
    ["consultation", /(^|[\/_-])(consultation|consult|demo)([\/_-]|$)/],
    ["quote", /(^|[\/_-])(quote|estimate|pricing-request)([\/_-]|$)/],
    ["booking", /(^|[\/_-])(book|booking|appointment|schedule|reserve|reservation)s?([\/_-]|$)/],
    ["hire", /(^|[\/_-])(hire|hire-me|hire-us|work-with-(me|us)|start-a-project)([\/_-]|$)/],
    ["callback", /(^|[\/_-])(callback|call-back)([\/_-]|$)/],
    ["contact", /(^|[\/_-])(contact|contact-us|get-in-touch|enquiry|inquiry)([\/_-]|$)/],
  ];

  function kindOfText(text) {
    text = text.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ");
    for (var i = 0; i < KINDS.length; i++) {
      if (KINDS[i][1].test(text)) return KINDS[i][0];
    }
    return null;
  }

  // Kind implied by a link's destination, and how strong that signal is:
  // "scheme" (tel:, mailto:, WhatsApp: always a conversion), "host" (a
  // booking service) or "path" (an internal page such as /contact).
  function kindOfHref(href) {
    var url;
    try {
      url = new URL(href, location.href);
    } catch (e) {
      return null;
    }
    var protocol = url.protocol;
    if (protocol === "tel:") return ["call", "scheme"];
    if (protocol === "sms:" || protocol === "mailto:" || protocol === "whatsapp:") return ["contact", "scheme"];
    if (protocol !== "http:" && protocol !== "https:") return null;
    var host = url.hostname.replace(/^www\./, "");
    if (/^(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com|m\.me)$/.test(host)) return ["contact", "scheme"];
    if (BOOKING_HOSTS.test(host) || (host === "meetings.hubspot.com") ||
        (/(^|\.)(google\.com|app\.google|office365\.com|outlook\.com)$/.test(host) && BOOKING_PATHS.test(url.pathname))) {
      return ["booking", "host"];
    }
    if (url.host !== location.host) return null;
    var path = url.pathname.toLowerCase();
    for (var i = 0; i < PATH_KINDS.length; i++) {
      if (PATH_KINDS[i][1].test(path)) return [PATH_KINDS[i][0], "path"];
    }
    return null;
  }

  var BUTTON_CLASS = /(^|[\s_-])(btn|button|cta)([\s_-]|$)|wp-block-button|elementor-button|et_pb_button|fl-button|vc_btn|sqs-block-button|w-button|menu-button|menu-cta/i;

  // Styled to look like a button rather than a text link.
  function looksLikeButton(el) {
    var tag = el.tagName;
    if (tag === "BUTTON" || tag === "INPUT" || attr(el, "role") === "button") return true;
    var parent = el.parentElement;
    if (BUTTON_CLASS.test(attr(el, "class")) || (parent && parent.tagName === "LI" && BUTTON_CLASS.test(attr(parent, "class")))) {
      return true;
    }
    var style = window.getComputedStyle(el);
    var background = style.backgroundColor;
    var filled = background && background !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(background);
    var bordered = parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderLeftWidth) > 0;
    return (filled || bordered || style.backgroundImage !== "none") && parseFloat(style.paddingLeft) >= 6;
  }

  function inMenu(el) {
    return !!el.closest('nav, [role="navigation"], [role="menu"], [role="menubar"], .menu, .nav, .navbar, .navigation');
  }

  function labelOf(el) {
    var named = attr(el, "data-tz-cta");
    if (named && !/^(true|1)$/i.test(named)) return clean(named, 100);
    var labelledBy = attr(el, "aria-labelledby");
    var labelEl = labelledBy && document.getElementById(labelledBy.split(" ")[0]);
    var img = el.querySelector && el.querySelector("img[alt]");
    return clean(
      attr(el, "aria-label") ||
        (labelEl && labelEl.textContent) ||
        // textContent, not innerText: CSS text-transform must not split
        // "Book now" and "BOOK NOW" into two CTAs.
        el.textContent ||
        el.value ||
        attr(el, "title") ||
        (img && img.alt),
      100,
    );
  }

  // header and footer are the page's banner and footer only outside
  // sectioning content; inside an article or a card they're local.
  var SECTIONING = "article, aside, main, nav, section";
  var SITE_HEADER = /(^|\s)(site-header|main-header|global-header|masthead|top-?bar|elementor-location-header)(\s|$)|^header$/i;
  var SITE_FOOTER = /(^|\s)(site-footer|main-footer|global-footer|colophon|elementor-location-footer)(\s|$)|^footer$/i;

  function placementOf(el) {
    var found = {};
    for (var node = el; node && node !== document.body && node.nodeType === 1; node = node.parentElement) {
      var tag = node.tagName;
      var role = attr(node, "role");
      var names = attr(node, "id") + " " + attr(node, "class");
      if (tag === "DIALOG" || role === "dialog" || role === "alertdialog" || attr(node, "aria-modal") === "true" || /(^|[\s_-])(modal|popup|lightbox)([\s_-]|$)/i.test(names)) {
        found.popup = true;
      }
      if (role === "banner" || (tag === "HEADER" && !(node.parentElement && node.parentElement.closest(SECTIONING))) ||
          SITE_HEADER.test(attr(node, "id")) || SITE_HEADER.test(attr(node, "class")) || attr(node, "data-elementor-type") === "header") {
        found.header = true;
      }
      if (role === "contentinfo" || (tag === "FOOTER" && !(node.parentElement && node.parentElement.closest(SECTIONING))) ||
          SITE_FOOTER.test(attr(node, "id")) || SITE_FOOTER.test(attr(node, "class")) || attr(node, "data-elementor-type") === "footer") {
        found.footer = true;
      }
      if (tag === "NAV" || role === "navigation") found.navigation = true;
      if (tag === "ASIDE" || role === "complementary" || /(^|[\s_-])sidebar([\s_-]|$)/i.test(names)) found.sidebar = true;
      if (!found.floating) {
        var position = window.getComputedStyle(node).position;
        // Small fixed elements (a sticky call bar, a round chat button), not
        // full-page wrappers used by smooth-scrolling libraries.
        if ((position === "fixed" || position === "sticky") && node.getBoundingClientRect().height < window.innerHeight / 2) {
          found.floating = true;
        }
      }
    }
    var order = ["popup", "header", "footer", "navigation", "sidebar", "floating"];
    for (var i = 0; i < order.length; i++) {
      if (found[order[i]]) return order[i];
    }
    return "main";
  }

  // The named page section around an element ("Pricing", "Our services").
  function sectionOf(el) {
    var marked = el.closest("[data-tz-section]");
    if (marked) return clean(attr(marked, "data-tz-section"), 80);
    var section = el.closest('section, article, [role="region"]');
    if (!section) return "";
    var labelledBy = attr(section, "aria-labelledby");
    var labelEl = labelledBy && document.getElementById(labelledBy.split(" ")[0]);
    var heading = section.querySelector("h1, h2, h3");
    var id = attr(section, "id");
    return clean(
      attr(section, "aria-label") ||
        (labelEl && labelEl.textContent) ||
        (heading && heading.textContent) ||
        // Human-written ids only ("pricing", "our-services"), not generated ones.
        (/^[a-z][a-z-_]{2,40}$/i.test(id) ? id.replace(/[-_]+/g, " ") : ""),
      80,
    );
  }

  function selectorOf(el) {
    var id = attr(el, "id");
    return el.tagName.toLowerCase() + (/^[A-Za-z_][\w-]{0,80}$/.test(id) ? "#" + id : "");
  }

  function ignored(el) {
    return !!el.closest("[data-tz-ignore]") || /^(false|0|off)$/i.test(attr(el, "data-tz-cta"));
  }

  // What gets reported about a conversion element. Taken when the visitor
  // acts, before a form is removed or the page moves on.
  function describe(type, kind, label, el, target) {
    var data = {
      e: type,
      k: kind,
      n: label,
      l: placementOf(el),
      s: sectionOf(el),
      x: selectorOf(el),
      u: location.href,
    };
    // Without query string or hash: they can carry visitor data (an email
    // address prefilled into a booking link, a mailto: body).
    if (target) data.h = String(target).split(/[?#]/)[0];
    return data;
  }

  function emit(data) {
    // Once per element per page view: repeated clicks, double submits and
    // several success signals for one form count once.
    var key = [data.e, data.k, data.n, data.l].join("|");
    if (sent[key]) return;
    sent[key] = true;
    // The page load's origin, so the server can attribute the conversion
    // even when page views aren't collected or the URL has changed since.
    data.r = referrer;
    data.q = landing;
    if (!config) queue.push(data);
    else if (config.c) post(data);
  }

  // ---------------------------------------------------------------------------
  // CTA clicks

  // Forms with something to fill in. Their submit buttons are reported as
  // form submissions (when they succeed), not as clicks.
  function fillable(form) {
    return !!(form && form.querySelector('textarea, select, input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="image"]):not([type="reset"])'));
  }

  function onClick(event) {
    if (event.type === "auxclick" && event.button !== 1) return;
    var target = event.composedPath ? event.composedPath()[0] : event.target;
    if (!target || target.nodeType !== 1) target = target && target.parentElement;
    if (!target || !target.closest) return;

    var el = target.closest('[data-tz-cta], a[href], button, input[type="submit"], input[type="button"], [role="button"], [role="link"]');
    if (!el || el.disabled || ignored(el)) return;

    var label = labelOf(el);
    if (attr(el, "data-tz-cta")) {
      emit(describe("c", kindOfText(label) || "other", label || "CTA", el, el.href));
      return;
    }
    // Submit buttons of real forms are tracked as form submissions instead.
    var form = el.form;
    if (form && (el.type === "submit" || el.type === "image") && fillable(form)) return;

    var href = el.tagName === "A" ? el.href : "";
    var fromHref = href ? kindOfHref(href) : null;
    // Long text is a sentence or a card, not a button label.
    var short = label.length > 0 && label.length <= 60;
    var fromText = short && !NOT_CTA.test(label.toLowerCase()) ? kindOfText(label) : null;
    var kind = null;

    if (fromHref && fromHref[1] === "scheme") {
      // A phone, email or chat link is a conversion whatever its text says.
      kind = fromHref[0];
    } else if (fromText) {
      kind = fromText;
      // In a menu, plain "Contact us" links are navigation. Menu items that
      // ask for an action (Book now, Get a quote), and any item styled as a
      // button, are CTAs.
      if (kind === "contact" && inMenu(el) && !looksLikeButton(el)) kind = null;
    } else if (fromHref && short && !NOT_CTA.test(label.toLowerCase()) && label.split(" ").length <= 4 && looksLikeButton(el) && (fromHref[1] === "host" || !inMenu(el))) {
      // A button with generic text ("Get started", "Let's go") leading to a
      // booking service or a contact/quote/booking page.
      kind = fromHref[0];
    }
    if (!kind) return;
    emit(describe("c", kind, label || (kind === "call" ? "Call" : "Contact"), el, href));
  }

  // ---------------------------------------------------------------------------
  // Form submissions
  //
  // A submission counts only when it succeeds. A form that posts to the
  // server the classic way has passed the browser's validation once its
  // submit event goes through. Forms submitted by JavaScript (WordPress form
  // plugins, React, Next.js Server Actions) cancel that event and report the
  // outcome in the page, so after a cancelled submit the form is watched for
  // up to 20 seconds:
  //   success: a success message appears, the form is replaced or hidden, the
  //            page moves on (a thank-you page), the form is cleared, or the
  //            plugin reports success (Contact Form 7, Elementor, WPForms…);
  //   failure: error messages or invalid fields appear, or the plugin reports
  //            a failure. Nothing is counted then, nor if nothing happens.
  // Field values are never read.

  var SUCCESS_TEXT = /\b(thank(s| you)|success(ful(ly)?)?|(has|have|was|were) been (sent|received|submitted|booked|scheduled|confirmed)|(was|were) (sent|received|submitted)|message sent|request sent|(we('ll| will)|someone will) (be in touch|get back|contact you|reach out|respond|call you)|(we('ve| have)) received|(is|are) confirmed|you('re| are) (booked|all set|subscribed)|(booking|appointment|reservation|order|request|subscription|message|submission|enquiry|inquiry|application) (is |was |has been )?(confirmed|received|sent|submitted|scheduled|booked))\b/i;
  var ERROR_TEXT = /\b(error|errors|invalid|failed|failure|required|incorrect|not valid|try again|please (enter|fill|provide|select|correct|check|complete|choose)|couldn'?t|could not|unable to|went wrong|is missing|too (short|long))\b/i;
  var ERROR_NODES = '[aria-invalid="true"], [role="alert"], .error, .errors, .invalid, .is-invalid, .has-error, .field-error, .form-error, .wpcf7-not-valid-tip, .elementor-message-danger, .wpforms-error, .gfield_validation_message, .frm_error, .ff-el-is-error, .nf-error-msg';
  var EXCLUDED_FORM = /(^|[^a-z])(search|searchform|login|loginform|log|signin|cart|filter|filters|ordering|orderby|sort|comment|comments|commentform|lang|language|currency|password|coupon)([^a-z]|$)/i;

  var pending = null;

  function visible(el) {
    return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  }

  function trackableForm(form) {
    if (!form || form.tagName !== "FORM" || ignored(form)) return false;
    if ((attr(form, "method") || "").toLowerCase() === "dialog") return false;
    if (attr(form, "role") === "search" || form.closest('[role="search"]')) return false;
    if (EXCLUDED_FORM.test(attr(form, "id") + " " + attr(form, "class") + " " + attr(form, "name") + " " + attr(form, "action"))) return false;
    // Sign-in and account forms aren't conversions, and search boxes aren't.
    if (form.querySelector('input[type="password"], input[type="search"]')) return false;
    var fields = form.querySelectorAll('textarea, select, input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="image"]):not([type="reset"])');
    if (!fields.length) return false;
    if (fields.length === 1 && /^(s|q|query|search|keyword|keywords)$/i.test(fields[0].name || "")) return false;
    return true;
  }

  function humanize(name) {
    // Generated ids (wpforms-form-123, gform_1, wpcf7-f45-p2-o1) say nothing.
    if (!/^[a-z][a-z_ -]{2,40}$/i.test(name)) return "";
    name = name.replace(/[-_]+/g, " ").replace(/\s+/g, " ");
    // Builders' defaults ("New Form", "form") say nothing either.
    if (/^(new )?form$/i.test(name)) return "";
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  var GENERIC_SUBMIT = /^(submit|send|go|ok|save|continue|next|done|apply|enter)$/i;

  // The closest heading above the form, looking a few levels up (form
  // plugins wrap forms in their own containers).
  function headingBefore(form) {
    var node = form.parentElement;
    for (var depth = 0; node && node !== document.body && depth < 4; depth++, node = node.parentElement) {
      var headings = node.querySelectorAll("h1, h2, h3, h4, h5, h6");
      for (var i = headings.length - 1; i >= 0; i--) {
        // DOCUMENT_POSITION_FOLLOWING: the form comes after the heading.
        if (!form.contains(headings[i]) && headings[i].compareDocumentPosition(form) & 4) {
          return headings[i].textContent;
        }
      }
    }
    return "";
  }

  // What the site owner would call the form: its explicit or accessible
  // name, then the visible headings, then the submit button, then its HTML
  // name or id.
  function formLabel(form, submitter) {
    var named = attr(form, "data-tz-form") || attr(form, "data-tz-cta");
    if (named && !/^(true|1)$/i.test(named)) return clean(named, 100);
    var labelledBy = attr(form, "aria-labelledby");
    var labelEl = labelledBy && document.getElementById(labelledBy.split(" ")[0]);
    var heading = form.querySelector("legend, h1, h2, h3, h4");
    var submitText = submitter ? labelOf(submitter) : "";
    return clean(
      attr(form, "aria-label") ||
        (labelEl && labelEl.textContent) ||
        (heading && heading.textContent) ||
        headingBefore(form) ||
        (submitText && !GENERIC_SUBMIT.test(submitText) ? submitText : "") ||
        humanize(attr(form, "name")) ||
        humanize(attr(form, "id")) ||
        "Untitled form",
      100,
    );
  }

  // For forms, single words are a reliable sign of purpose ("Contact",
  // "Appointment"), unlike for links, where they're usually menu items.
  var FORM_KINDS = [
    ["callback", /call ?back/],
    ["consultation", /consult|demo/],
    ["quote", /quote|estimate|quotation/],
    ["booking", /book|appointment|reserv|schedul/],
    ["hire", /hire|project|work with/],
    ["contact", /contact|enquir|inquir|message|get in touch/],
  ];

  function formKind(form, label, submitter) {
    var kind = kindOfText(label) || (submitter && kindOfText(labelOf(submitter)));
    if (kind) return kind;
    var text = (label + " " + (submitter ? labelOf(submitter) : "") + " " + attr(form, "id") + " " + attr(form, "name") + " " + attr(form, "class")).toLowerCase();
    for (var i = 0; i < FORM_KINDS.length; i++) {
      if (FORM_KINDS[i][1].test(text)) return FORM_KINDS[i][0];
    }
    // Unclassified forms (a newsletter, an application) are still reported.
    return null;
  }

  function describeForm(form, submitter) {
    var label = formLabel(form, submitter);
    var kind = formKind(form, label, submitter);
    var action = attr(form, "action");
    var target = "";
    try {
      target = action ? new URL(action, location.href).href : "";
    } catch (e) {}
    return describe("f", kind, label, form, target);
  }

  function hasErrors(form) {
    var nodes = form.querySelectorAll(ERROR_NODES);
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!visible(node)) continue;
      if (node.getAttribute("aria-invalid") === "true") return true;
      var text = clean(node.textContent, 300);
      if (text && (node.getAttribute("role") !== "alert" || ERROR_TEXT.test(text) || !SUCCESS_TEXT.test(text))) return true;
    }
    return false;
  }

  function stopWatching() {
    if (!pending) return;
    pending.observer.disconnect();
    clearTimeout(pending.timeout);
    clearInterval(pending.interval);
    clearTimeout(pending.settle);
    pending = null;
  }

  function settled(state) {
    if (pending === state) stopWatching();
  }

  // Decide once the page has settled after a signal, so error messages
  // rendered next to a cleared form are seen first.
  function check(delay) {
    var state = pending;
    if (!state || state.settle) return;
    state.settle = setTimeout(function () {
      state.settle = null;
      if (pending !== state) return;
      var form = state.form;
      if (state.failed) return settled(state);
      // A re-rendered form (React, Vue) replaces the element; follow it.
      if (!form.isConnected && state.id) {
        var again = document.getElementById(state.id);
        if (again && again.tagName === "FORM") form = state.form = again;
      }
      var gone = !form.isConnected || !visible(form);
      if (form.isConnected && hasErrors(form)) {
        // Invalid fields after the form was cleared or reported done: failed.
        if (state.reset || state.success) return settled(state);
        return;
      }
      if (state.success || state.reset || gone || state.navigated) {
        emit(state.info);
        settled(state);
      }
    }, delay);
  }

  function nearForm(node, state) {
    return state.scope && state.scope.contains(node);
  }

  function liveRegion(node) {
    return !!node.closest('[role="status"], [role="alert"], [aria-live], [data-sonner-toast], .toast, .notification, .snackbar, .alert');
  }

  function onMutations(records) {
    var state = pending;
    if (!state) return;
    var relevant = false;
    for (var i = 0; i < records.length; i++) {
      var record = records[i];
      var nodes = record.type === "childList" ? record.addedNodes : [record.target];
      for (var j = 0; j < nodes.length; j++) {
        var node = nodes[j];
        var el = node.nodeType === 1 ? node : node.parentElement;
        if (!el || !el.isConnected) continue;
        if (!nearForm(el, state) && !liveRegion(el)) continue;
        relevant = true;
        if (record.type === "attributes") {
          if (record.attributeName === "aria-invalid" && attr(el, "aria-invalid") === "true") state.failed = true;
          continue;
        }
        var text = clean(node.textContent, 300);
        if (!text) continue;
        if (ERROR_TEXT.test(text) && !SUCCESS_TEXT.test(text)) state.failed = true;
        else if (SUCCESS_TEXT.test(text)) state.success = true;
      }
    }
    if (relevant) check(300);
  }

  function watch(form, info) {
    stopWatching();
    var scope = form.parentElement;
    if (scope && scope.parentElement && scope.parentElement !== document.body) scope = scope.parentElement;
    var state = (pending = {
      form: form,
      info: info,
      id: attr(form, "id"),
      scope: scope,
      observer: new MutationObserver(onMutations),
    });
    state.observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["aria-invalid", "class", "style", "hidden"],
    });
    // Forms hidden by a class or style change, without a DOM mutation nearby.
    state.interval = setInterval(function () {
      if (!state.form.isConnected || !visible(state.form)) check(1000);
    }, 500);
    state.timeout = setTimeout(function () {
      settled(state);
    }, 20000);
  }

  function resolveForm(node) {
    if (!node) return null;
    if (node.tagName === "FORM") return node;
    return (node.closest && node.closest("form")) || (node.querySelector && node.querySelector("form")) || null;
  }

  // A plugin's own success event: count it right away.
  function pluginSuccess(node) {
    var form = resolveForm(node) || (pending && pending.form);
    if (!form || ignored(form)) return;
    var info = pending && pending.form === form ? pending.info : describeForm(form, null);
    if (pending && pending.form === form) stopWatching();
    emit(info);
  }

  function pluginFailure() {
    if (pending) {
      pending.failed = true;
      check(0);
    }
  }

  function onSubmit(event) {
    var form = event.composedPath ? event.composedPath()[0] : event.target;
    if (!trackableForm(form)) return;
    var info = describeForm(form, event.submitter || null);
    // Runs after every other submit handler, whatever the order they were
    // added in: only then is it known whether the page handles the form.
    setTimeout(function () {
      if (!event.defaultPrevented) {
        // The browser submits the form itself: validation has passed.
        if (pending && pending.form === form) stopWatching();
        emit(info);
      } else {
        watch(form, info);
      }
    }, 0);
  }

  function onReset(event) {
    if (pending && event.target === pending.form) {
      pending.reset = true;
      check(400);
    }
  }

  // The page moved on to another path while a form was pending: a thank-you
  // page.
  function formNavigated() {
    if (pending) {
      pending.navigated = true;
      check(0);
    }
  }

  // Scripts that validate a form and then call form.submit() (no submit event).
  var nativeSubmit = HTMLFormElement.prototype.submit;
  HTMLFormElement.prototype.submit = function () {
    if (trackableForm(this)) {
      var info = pending && pending.form === this ? pending.info : describeForm(this, null);
      if (pending && pending.form === this) stopWatching();
      emit(info);
    }
    return nativeSubmit.apply(this, arguments);
  };

  function hookJQuery() {
    var $ = window.jQuery;
    if (!$ || !$.fn || !$.fn.on || hookJQuery.done) return;
    hookJQuery.done = true;
    // Elementor Pro, WPForms, Fluent Forms, Formidable and Gravity Forms
    // announce the outcome as jQuery events, which don't reach native
    // listeners.
    $(document).on("submit_success wpformsAjaxSubmitSuccess fluentform_submission_success frmFormComplete gform_confirmation_loaded", function (e) {
      pluginSuccess(e.target === document ? null : e.target);
    });
    $(document).on("wpformsAjaxSubmitFailed fluentform_submission_failed", pluginFailure);
  }

  // Embedded third-party forms and schedulers run in iframes; they report
  // completion with postMessage.
  function frameOf(source) {
    var frames = document.getElementsByTagName("iframe");
    for (var i = 0; i < frames.length; i++) {
      if (frames[i].contentWindow === source) return frames[i];
    }
    return document.body;
  }

  function onMessage(event) {
    var data = event.data;
    if (!data || typeof data !== "object") return;
    if (/^https:\/\/([a-z0-9-]+\.)*calendly\.com$/.test(event.origin) && data.event === "calendly.event_scheduled") {
      emit(describe("f", "booking", "Calendly booking", frameOf(event.source)));
    } else if (data.type === "hsFormCallback" && data.eventName === "onFormSubmitted") {
      var form = document.querySelector('[data-form-id="' + String(data.id).replace(/[^\w-]/g, "") + '"]') || frameOf(event.source);
      emit(describe("f", "contact", "HubSpot form", form));
    }
  }

  // ---------------------------------------------------------------------------
  // Wiring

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
    stopWatching();
    lastPath = null;
    track();
  });

  // Engagement. A hidden page may never be shown again (mobile browsers
  // discard background tabs without further events), so it reports at once.
  document.addEventListener("visibilitychange", function () {
    if (shown()) {
      resume();
    } else {
      pause();
      report(true);
    }
  });
  window.addEventListener("pagehide", function () {
    // The page view ends; if the page comes back from the Back/Forward
    // cache, that's a new page view.
    leave(true);
  });
  // Capture phase: scrolling inside elements doesn't bubble.
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"].forEach(function (name) {
    window.addEventListener(name, onInput, { capture: true, passive: true });
  });
  window.addEventListener("resize", function () {
    measure();
  });
  window.addEventListener("load", function () {
    measure();
  });

  // Delegated on window, in the capture phase: elements rendered later
  // (client-side apps, popups, lazy sections) are covered, and handlers that
  // stop propagation can't hide a click or a submit.
  window.addEventListener("click", onClick, true);
  window.addEventListener("auxclick", onClick, true);
  window.addEventListener("submit", onSubmit, true);
  window.addEventListener("reset", onReset, true);
  window.addEventListener("message", onMessage);
  // Contact Form 7 dispatches DOM events on the form.
  document.addEventListener("wpcf7mailsent", function (e) {
    pluginSuccess(e.target);
  });
  ["wpcf7invalid", "wpcf7spam", "wpcf7mailfailed"].forEach(function (name) {
    document.addEventListener(name, pluginFailure);
  });
  // HubSpot's embedded (non-iframe) forms.
  window.addEventListener("hs-form-event:on-submission:success", function (e) {
    pluginSuccess(e.target === window ? null : e.target);
  });
  hookJQuery();
  window.addEventListener("load", hookJQuery);

  function configure(data) {
    if (config) return;
    // Without an answer, assume page views only; the server still enforces
    // the real settings.
    config = data && typeof data === "object" ? { p: !!data.p, c: !!data.c } : { p: true, c: false };
    var waiting = queue;
    queue = [];
    if (config.c) {
      for (var i = 0; i < waiting.length; i++) post(waiting[i]);
    }
    track();
  }

  function start() {
    if (!window.fetch) return configure(null);
    // Cached by the browser for a few minutes, so multi-page sites ask once.
    fetch(endpoint + "?id=" + encodeURIComponent(site), { credentials: "omit" })
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(configure, function () {
        configure(null);
      });
  }

  if (document.prerendering) {
    document.addEventListener("prerenderingchange", start, { once: true });
  } else {
    start();
  }
})();
