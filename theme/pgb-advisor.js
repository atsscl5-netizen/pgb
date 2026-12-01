/* PGB Beauty Advisor - chat panel. Loaded only after the shopper taps the launcher. */
(function () {
  if (window.PGBAdvisor) return;

  var API = "", NAME = "Pari", launcher = null, panel, backdrop, list, form, input, sendBtn;
  var history = []; // [{role, content}] sent to the backend
  var busy = false;
  var STORE_KEY = "pgbAdvisorChat";
  var STARTERS = ["Shaadi packs up to ₹999", "Bridal / wedding look"];
  // Shortcut buttons under the header. Edited in the theme editor (PGB Beauty Advisor > Shortcut buttons).
  // "deals:60" = in-stock products 60%+ off; "deals:50-59" = 50–59% off (picked live from prices by the backend).
  var DEFAULT_LINKS = "60% OFF | deals:60\n50% OFF | deals:50-59\nBuy 3 @ ₹999 | /collections/sale\nOffers & coupons | ask\nBestsellers | /collections/bestsellers";
  var PROMO_TEXT = "", PROMO_URL = "", LINKS = DEFAULT_LINKS;
  var mobile = window.matchMedia("(max-width: 749px)");
  var SID = "", CART = "";
  // Customer team on WhatsApp (same number as the footer / FAQ "Still have questions?"). Shown when Pari can't help.
  var WA_NUMBER = "919599001222";
  var HUMAN_Q = /\b(order|orders|track|tracking|deliver|delivery|shipping|ship|shipped|courier|refund|return|replace|replacement|exchange|damag|broken|leak|wrong item|missing|cancel|payment|paid|cod|cash on delivery|invoice|policy|policies|complain|complaint|coupon|discount code|bulk|wholesale|franchise|contact|customer care|support)/i;
  var HUMAN_A = /(can'?t|cannot|unable to|not able to|don'?t have|do not have|not sure|no information|customer (support|care|team)|contact page|reach out|get in touch|our team|whatsapp)/i;
  // Questions Pari now answers herself (offers, coupons, shipping, policies) — no WhatsApp button for these
  // unless her reply says she can't help.
  var SELF_Q = /\b(coupon|discount code|offer|shipping|cod|cash on delivery|policy|policies|return|exchange|cancel)/i;

  // ---- Tracking (anonymous): a random chat ID per browser session, sent with each message/event ----
  function sessionId() {
    try {
      var s = sessionStorage.getItem("pgbAdvisorSid");
      if (!s) {
        s = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        sessionStorage.setItem("pgbAdvisorSid", s);
      }
      return s;
    } catch (e) { return Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  }
  function cartToken() {
    var root = (window.Shopify && Shopify.routes && Shopify.routes.root) || "/";
    return fetch(root + "cart.js", { headers: { Accept: "application/json" } })
      .then(function (r) { return r.json(); })
      .then(function (c) { CART = (c && c.token) || ""; return CART; })
      .catch(function () { return ""; });
  }
  function track(type, data) {
    try {
      var body = JSON.stringify({ sid: SID, type: type, data: data || null, page: location.pathname, cart: CART });
      var url = API.replace(/\/$/, "") + "/event";
      // text/plain keeps it a "simple" request: no extra preflight, and it survives page changes.
      if (navigator.sendBeacon) navigator.sendBeacon(url, new Blob([body], { type: "text/plain" }));
      else fetch(url, { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "text/plain" } });
    } catch (e) {}
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function rupees(n) {
    var v = Number(n);
    return "₹ " + v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  }
  function save() {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(history.slice(-20))); } catch (e) {}
  }
  function restore() {
    try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || "[]") || []; } catch (e) { return []; }
  }
  // Only same-store links: "/collections/x" or a full parulgargbeauty.com URL.
  function safeHref(u) {
    u = String(u || "").trim();
    if (/^\/(?!\/)/.test(u)) return u;
    if (/^https:\/\/parulgargbeauty\.clickpost\.ai(\/|$)/i.test(u)) return u; // official order-tracking site
    try { var a = new URL(u); if (a.hostname === location.hostname || /(^|\.)parulgargbeauty\.com$/.test(a.hostname)) return a.pathname + a.search; } catch (e) {}
    return "";
  }
  // Tapping a link opens the page; the chat stays saved and reopens from the bubble.
  function linkPill(label, href, where, cls) {
    var a = el("a", cls || "pgba-link", label);
    a.href = href;
    if (/^https?:/i.test(href)) { a.target = "_blank"; a.rel = "noopener"; } // outside site (order tracking): new tab
    a.addEventListener("click", function () { track("link_click", { label: label, url: href, where: where }); });
    return a;
  }

  function build() {
    backdrop = el("div", "pgba-backdrop");
    backdrop.addEventListener("click", hide);

    panel = el("div", "pgba");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-label", NAME + ", PARIÉ beauty guide");

    var grab = el("button", "pgba-grab");
    grab.type = "button";
    grab.setAttribute("aria-label", "Close chat");
    grab.addEventListener("click", hide);

    var head = el("div", "pgba-head");
    var avatar = el("div", "pgba-avatar", NAME.charAt(0).toUpperCase());
    var title = el("div", "pgba-title");
    title.appendChild(el("strong", null, NAME));
    var sub = el("span", null, "PARIÉ beauty guide");
    sub.insertBefore(el("i", "pgba-dot"), sub.firstChild);
    title.appendChild(sub);
    var close = el("button", "pgba-x", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close chat");
    close.addEventListener("click", hide);
    head.appendChild(avatar);
    head.appendChild(title);
    head.appendChild(close);

    // ---- Promo bar (e.g. Shaadi Packs) + shortcut buttons, always visible under the header ----
    var promo = null, promoHref = safeHref(PROMO_URL);
    if (PROMO_TEXT && promoHref) {
      promo = linkPill(PROMO_TEXT, promoHref, "promo_bar", "pgba-promo");
      promo.appendChild(el("span", "pgba-promo-go", "→"));
    }
    var quick = el("div", "pgba-quick");
    String(LINKS || DEFAULT_LINKS).split(/\r?\n/).forEach(function (line) {
      var parts = line.split("|"), label = (parts[0] || "").trim(), target = (parts[1] || "").trim();
      if (!label) return;
      var deal = target.match(/^deals:(\d{1,2})(?:-(\d{1,2}))?$/i);
      if (deal) {
        var d = el("button", "pgba-qbtn pgba-deal", label);
        d.type = "button";
        d.addEventListener("click", function () { track("link_click", { label: label, where: "deal_tab" }); showDeals(label, deal[1], deal[2]); });
        quick.appendChild(d);
      } else if (/^ask$/i.test(target) || !target) {
        var q = el("button", "pgba-qbtn", label);
        q.type = "button";
        q.addEventListener("click", function () { track("link_click", { label: label, where: "shortcut" }); ask(label); });
        quick.appendChild(q);
      } else {
        var href = safeHref(target);
        if (href) quick.appendChild(linkPill(label, href, "shortcut", "pgba-qbtn"));
      }
    });

    list = el("div", "pgba-list");
    list.setAttribute("aria-live", "polite");

    form = el("form", "pgba-form");
    input = el("input");
    input.type = "text";
    input.maxLength = 500;
    input.placeholder = "Ask " + NAME + " about shades, offers, gifts...";
    input.setAttribute("aria-label", "Your message");
    input.setAttribute("enterkeyhint", "send");
    sendBtn = el("button", null);
    sendBtn.type = "submit";
    sendBtn.setAttribute("aria-label", "Send");
    sendBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg>';
    form.appendChild(input);
    form.appendChild(sendBtn);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      ask(input.value);
    });

    var foot = el("div", "pgba-foot", "AI suggestions · please check product details before buying");

    panel.appendChild(grab);
    panel.appendChild(head);
    if (promo) panel.appendChild(promo);
    if (quick.children.length) panel.appendChild(quick);
    panel.appendChild(list);
    panel.appendChild(form);
    panel.appendChild(foot);
    document.body.appendChild(backdrop);
    document.body.appendChild(panel);

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && panel.classList.contains("is-open")) hide();
    });

    var old = restore();
    if (old.length) {
      history = old;
      old.forEach(function (m) { bubble(m.role === "user" ? "me" : "bot", m.content.replace(/\s*\[(Showed|Links): [^\]]*\]/g, "")); });
    } else {
      welcome();
    }
  }

  function welcome() {
    var w = el("div", "pgba-welcome");
    w.appendChild(el("span", "pgba-wtag", "AI beauty guide"));
    w.appendChild(el("div", "pgba-wbig", "Hi, I'm " + NAME + " ✨"));
    w.appendChild(el("p", null, "Your PARIÉ beauty guide. Ask me about shades, gifts, offers & coupons, or any product question — I'll pick from our range for you."));
    list.appendChild(w);
    chips(STARTERS);
  }

  function bubble(who, text) {
    var b = el("div", "pgba-msg pgba-" + who, text);
    list.appendChild(b);
    list.scrollTop = list.scrollHeight;
    return b;
  }

  function waLink(q) {
    var msg = "Hi PARIÉ team, I need help" + (q ? ": " + String(q).slice(0, 300) : ".");
    return "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg);
  }
  function waButton(q) {
    var a = el("a", "pgba-wa", "Chat with our team on WhatsApp");
    a.href = waLink(q);
    a.target = "_blank";
    a.rel = "noopener";
    a.addEventListener("click", function () { track("whatsapp", { q: String(q || "").slice(0, 200) }); });
    list.appendChild(a);
    list.scrollTop = list.scrollHeight;
    return a;
  }

  function chips(items) {
    if (!items || !items.length) return;
    var row = el("div", "pgba-chips");
    items.forEach(function (t) {
      var c = el("button", "pgba-chip", t);
      c.type = "button";
      c.addEventListener("click", function () { row.remove(); ask(t); });
      row.appendChild(c);
    });
    list.appendChild(row);
    list.scrollTop = list.scrollHeight;
  }

  // Store links Pari shares in a reply (collections, policies), shown as tappable pills.
  // Deal tab tapped: show in-stock products in that discount range straight in the chat.
  function showDeals(label, min, max) {
    if (busy) return;
    busy = true;
    bubble("me", label);
    var typing = typingDots();
    fetch(API.replace(/\/$/, "") + "/deals?min=" + encodeURIComponent(min) + (max ? "&max=" + encodeURIComponent(max) : ""))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        typing.remove();
        var items = (d && d.products) || [];
        var text = items.length
          ? label + " right now — " + items.length + " pick" + (items.length > 1 ? "s" : "") + ", lowest price already applied:"
          : "Nothing in " + label + " right now. Have a look at our Buy 3 @ ₹999 store instead!";
        bubble("bot", text);
        if (items.length) cards(items); else links([{ title: "Buy 3 @ ₹999", url: "/collections/sale" }]);
        history.push({ role: "user", content: label });
        history.push({ role: "assistant", content: text + (items.length ? " [Showed: " + items.map(function (p) { return p.title; }).join("; ") + "]" : "") });
        save();
      })
      .catch(function () { typing.remove(); bubble("bot", "Sorry, I couldn't load the deals. Please try again."); })
      .then(function () { busy = false; });
  }

  function links(items) {
    if (!items || !items.length) return;
    var row = el("div", "pgba-links");
    items.forEach(function (l) {
      var href = safeHref(l.url);
      if (href) row.appendChild(linkPill((l.title || "Shop now") + " →", href, "reply"));
    });
    if (row.children.length) { list.appendChild(row); list.scrollTop = list.scrollHeight; }
  }

  function cards(products) {
    if (!products || !products.length) return;
    var wrap = el("div", "pgba-cards");
    products.forEach(function (p) {
      var card = el("div", "pgba-card");
      var a = el("a", "pgba-img");
      a.href = p.url;
      if (p.image) {
        var img = el("img");
        img.src = p.image; img.alt = p.title; img.loading = "lazy"; img.width = 120; img.height = 120;
        a.appendChild(img);
      }
      card.appendChild(a);
      var body = el("div", "pgba-body");
      var t = el("a", "pgba-name", p.title);
      t.href = p.url;
      body.appendChild(t);
      if (p.shade) body.appendChild(el("div", "pgba-shade", p.shade));
      // Price row like the store's own cards: "↓13%  ₹ 1,490  ₹ 1,290"
      var price = el("div", "pgba-price");
      var now = Number(p.price), was = Number(p.compare_at);
      if (was && was > now) {
        price.appendChild(el("span", "pgba-off", "↓" + Math.round((1 - now / was) * 100) + "%"));
        price.appendChild(el("s", null, rupees(was)));
      }
      price.appendChild(el("span", "pgba-now", rupees(now)));
      body.appendChild(price);
      var add = el("button", "pgba-add", "Add to cart");
      add.type = "button";
      add.addEventListener("click", function () { addToCart(p, add); });
      body.appendChild(add);
      card.appendChild(body);
      wrap.appendChild(card);
    });
    list.appendChild(wrap);
    list.scrollTop = list.scrollHeight;
  }

  function addToCart(p, btn) {
    if (!p.variant_id) { window.location.href = p.url; return; }
    btn.disabled = true;
    btn.textContent = "Adding...";
    var root = (window.Shopify && Shopify.routes && Shopify.routes.root) || "/";
    fetch(root + "cart/add.js", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      // "_pari" is a hidden item note (underscore = not shown to shoppers). It travels into the order, so the
      // dashboard can count purchases that came from a Pari card.
      body: JSON.stringify({ items: [{ id: p.variant_id, quantity: 1, properties: { _pari: SID } }] })
    })
      .then(function (r) {
        if (!r.ok) { var e = new Error("add failed"); e.soldOut = r.status === 422; throw e; }
        return r.json();
      })
      .then(function () {
        btn.textContent = "Added ✓";
        track("add_to_cart", { variant_id: p.variant_id, handle: p.handle, title: p.title, price: p.price });
        // Shiprocket (Fastrr) smart cart: open its side cart, which re-reads the cart and shows the new item.
        // The chat closes first so it doesn't cover the cart; the bubble reopens it with the conversation kept.
        if (typeof window.slideShiprocketSmartCartInFrame === "function") {
          hide();
          try { window.slideShiprocketSmartCartInFrame(); return; } catch (e) {}
        }
        // Any other cart: ask it to refresh (harmless if nothing listens) and offer a link.
        try { document.documentElement.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true })); } catch (e) {}
        var link = el("a", "pgba-cartlink", "View cart →");
        link.href = root + "cart";
        btn.insertAdjacentElement("afterend", link);
      })
      .catch(function (err) {
        if (err && err.soldOut) { btn.textContent = "Sold out"; return; } // Shopify returns 422 when stock runs out
        btn.disabled = false;
        btn.textContent = "Add to cart";
        window.location.href = p.url; // fall back to the product page
      });
  }

  // "Notify me when it's back": shown when Pari says a product is sold out. Step 1 is a card with a
  // "Give your details" button; tapping it asks for mobile number and email. Saved for the team's dashboard.
  var notifyCss = false;
  function notifyStyles() {
    if (notifyCss) return;
    notifyCss = true;
    var st = document.createElement("style");
    st.textContent =
      ".pgba-nt{margin:6px 0 12px;border:1px solid #e3ebe9;border-radius:16px;background:#fff;box-shadow:0 4px 14px rgba(12,84,78,.08);overflow:hidden}" +
      ".pgba-nt-top{display:flex;gap:12px;padding:12px;align-items:center}" +
      ".pgba-nt-img{width:62px;height:62px;border-radius:12px;object-fit:cover;background:#f3f4f2;flex:none}" +
      ".pgba-nt-pill{display:inline-block;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#b23a5b;background:#fbe9ef;border-radius:999px;padding:3px 8px;margin-bottom:4px}" +
      ".pgba-nt-t{font-size:13.5px;font-weight:600;line-height:1.3;color:#1a1a1a;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}" +
      ".pgba-nt-sub{font-size:12px;color:#6b7472;margin-top:3px}" +
      ".pgba-nt-cta{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;border:0;border-top:1px solid #e3ebe9;background:#0c544e;color:#fff;font-weight:600;font-size:14px;padding:12px;cursor:pointer;font-family:inherit}" +
      ".pgba-nt-cta:hover{background:#0a4741}" +
      ".pgba-nt-form{padding:4px 12px 12px;border-top:1px solid #e3ebe9;background:#f7faf9}" +
      ".pgba-nt-form label{display:block;font-size:12px;font-weight:600;color:#3d4644;margin:10px 0 4px}" +
      ".pgba-nt-ph{display:flex;align-items:center;border:1px solid #cfdcd9;border-radius:10px;background:#fff;overflow:hidden}" +
      ".pgba-nt-ph span{padding:0 4px 0 10px;font-size:14px;color:#6b7472}" +
      ".pgba-nt-form input{width:100%;box-sizing:border-box;border:1px solid #cfdcd9;border-radius:10px;padding:10px;font-size:15px;background:#fff;font-family:inherit;outline:none}" +
      ".pgba-nt-ph input{border:0;border-radius:0;padding-left:4px}" +
      ".pgba-nt-form input:focus,.pgba-nt-ph:focus-within{border-color:#0c544e;box-shadow:0 0 0 2px rgba(12,84,78,.12)}" +
      ".pgba-nt-ph input:focus{box-shadow:none}" +
      ".pgba-nt-go{width:100%;margin-top:12px;border:0;border-radius:10px;background:#0c544e;color:#fff;font-weight:600;font-size:14px;padding:11px;cursor:pointer;font-family:inherit}" +
      ".pgba-nt-go:disabled{opacity:.6}" +
      ".pgba-nt-e{font-size:12px;color:#b23a3a;margin-top:8px}" +
      ".pgba-nt-s{font-size:11px;color:#7a8381;margin-top:8px;line-height:1.4}" +
      ".pgba-nt-ok{display:flex;gap:10px;align-items:flex-start;padding:12px;border-top:1px solid #e3ebe9;background:#eef7f4;color:#0c544e;font-size:13px;line-height:1.4}" +
      ".pgba-nt-ok b{display:block;font-size:14px;margin-bottom:2px}" +
      ".pgba-nt-tick{flex:none;width:24px;height:24px;border-radius:50%;background:#0c544e;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700}";
    document.head.appendChild(st);
  }
  function notifyBox(n) {
    notifyStyles();
    var box = el("div", "pgba-nt");
    var top = el("div", "pgba-nt-top");
    if (n.image) {
      var img = el("img", "pgba-nt-img");
      img.src = n.image; img.alt = n.title; img.loading = "lazy"; img.width = 62; img.height = 62;
      top.appendChild(img);
    }
    var info = el("div");
    info.appendChild(el("span", "pgba-nt-pill", "Out of stock"));
    info.appendChild(el("div", "pgba-nt-t", n.title));
    info.appendChild(el("div", "pgba-nt-sub", "Get a message as soon as it's back."));
    top.appendChild(info);
    box.appendChild(top);

    var cta = el("button", "pgba-nt-cta", "🔔 Give your details");
    cta.type = "button";
    box.appendChild(cta);

    cta.addEventListener("click", function () {
      track("link_click", { label: "Notify me: give details", where: "notify", handle: n.handle });
      cta.remove();
      var f = el("form", "pgba-nt-form");
      f.noValidate = true;
      f.appendChild(el("label", null, "Mobile number (WhatsApp)"));
      var phWrap = el("div", "pgba-nt-ph");
      phWrap.appendChild(el("span", null, "+91"));
      var ph = el("input");
      ph.type = "tel"; ph.inputMode = "numeric"; ph.autocomplete = "tel-national"; ph.maxLength = 14;
      ph.placeholder = "10-digit mobile number";
      ph.setAttribute("aria-label", "Mobile number");
      phWrap.appendChild(ph);
      f.appendChild(phWrap);
      f.appendChild(el("label", null, "Email"));
      var em = el("input");
      em.type = "email"; em.inputMode = "email"; em.autocomplete = "email"; em.maxLength = 80;
      em.placeholder = "you@example.com";
      em.setAttribute("aria-label", "Email");
      f.appendChild(em);
      var err = el("div", "pgba-nt-e");
      f.appendChild(err);
      var go = el("button", "pgba-nt-go", "Notify me");
      go.type = "submit";
      f.appendChild(go);
      f.appendChild(el("div", "pgba-nt-s", "We'll only use your details to tell you when this product is back in stock."));
      box.appendChild(f);
      list.scrollTop = list.scrollHeight;
      setTimeout(function () { try { ph.focus(); } catch (e) {} }, 50);

      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var p = ph.value.replace(/[\s-]/g, "").replace(/^(\+?91|0)(?=\d{10}$)/, "");
        var m = em.value.trim();
        if (!p && !m) { err.textContent = "Please add your mobile number or email."; return; }
        if (p && !/^[6-9]\d{9}$/.test(p)) { err.textContent = "Please enter a valid 10-digit mobile number."; return; }
        if (m && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(m)) { err.textContent = "Please enter a valid email address."; return; }
        err.textContent = "";
        go.disabled = true;
        go.textContent = "Saving...";
        fetch(API.replace(/\/$/, "") + "/notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sid: SID, handle: n.handle, phone: p, email: m, page: location.pathname })
        })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
          .then(function (res) {
            if (!res.ok) throw new Error((res.d && res.d.error) || "");
            f.remove();
            var ok = el("div", "pgba-nt-ok");
            ok.appendChild(el("div", "pgba-nt-tick", "✓"));
            var t = el("div");
            t.appendChild(el("b", null, "You're on the list!"));
            t.appendChild(document.createTextNode("We'll let you know" + (p ? " on +91 " + p : "") + (p && m ? " and" : "") + (m ? " at " + m : "") + " when it's back."));
            ok.appendChild(t);
            box.appendChild(ok);
            // Keep the shopper going: options to tap next.
            chips(["Show similar options", "Offers & coupons", "Shaadi packs up to ₹999"]);
            list.scrollTop = list.scrollHeight;
          })
          .catch(function (e2) {
            go.disabled = false;
            go.textContent = "Notify me";
            err.textContent = (e2 && e2.message) || "Couldn't save that. Please try again.";
          });
      });
    });
    list.appendChild(box);
    list.scrollTop = list.scrollHeight;
  }

  function typingDots() {
    var t = el("div", "pgba-msg pgba-bot pgba-typing");
    t.setAttribute("aria-label", NAME + " is typing");
    t.innerHTML = "<i></i><i></i><i></i>";
    list.appendChild(t);
    list.scrollTop = list.scrollHeight;
    return t;
  }

  function ask(text) {
    text = String(text || "").trim();
    if (!text || busy) return;
    busy = true;
    sendBtn.disabled = true;
    input.value = "";
    bubble("me", text);
    history.push({ role: "user", content: text });
    var typing = typingDots();

    fetch(API.replace(/\/$/, "") + "/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history.slice(-12), sid: SID, page: location.pathname, cart: CART })
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        typing.remove();
        if (!res.ok) { var se = new Error(res.d && res.d.error); se.fromServer = true; throw se; }
        var d = res.d;
        bubble("bot", d.reply || "Here's what I found:");
        links(d.links);
        var noProducts = !(d.products && d.products.length);
        var answered = SELF_Q.test(text) && d.links && d.links.length && !HUMAN_A.test(d.reply || "");
        if (!d.notify && noProducts && !answered && (HUMAN_Q.test(text) || HUMAN_A.test(d.reply || ""))) waButton(text);
        if (d.notify) notifyBox(d.notify);
        cards(d.products);
        chips(d.suggestions);
        var memo = d.reply || "";
        if (d.products && d.products.length) {
          memo += " [Showed: " + d.products.map(function (p) { return p.title; }).join("; ") + "]";
        }
        history.push({ role: "assistant", content: memo });
        save();
      })
      .catch(function (err) {
        typing.remove();
        history.pop(); // drop the unanswered question so the next try starts clean
        var friendly = err && err.fromServer && err.message ? err.message : "Sorry, I couldn't connect. Please try again.";
        bubble("bot", friendly);
        waButton(text);
      })
      .then(function () {
        busy = false;
        sendBtn.disabled = false;
        if (!mobile.matches) input.focus();
      });
  }

  function show() {
    window.PGBAdvisorOpen = true;
    panel.classList.add("is-open");
    backdrop.classList.add("is-open");
    if (mobile.matches) document.documentElement.classList.add("pgba-lock");
    if (launcher) launcher.style.display = "none";
    // On phones, don't pop the keyboard up straight away - let the shopper read and tap a chip first.
    if (!mobile.matches) setTimeout(function () { input.focus(); }, 50);
  }
  function hide() {
    window.PGBAdvisorOpen = false;
    panel.classList.remove("is-open");
    backdrop.classList.remove("is-open");
    document.documentElement.classList.remove("pgba-lock");
    if (launcher) { launcher.style.display = ""; launcher.focus(); }
  }

  window.PGBAdvisor = {
    init: function (opts) {
      API = opts.api;
      SID = sessionId();
      NAME = opts.name || NAME;
      launcher = opts.launcher;
      // Promo bar: shown only when the theme passes text (an empty value = turned off in the theme editor).
      // Older snippet without the setting → Shaadi default.
      if (opts.promoText === undefined) { PROMO_TEXT = "💍 Shaadi Packs — Up to 50% OFF"; PROMO_URL = "/collections/gift-packs"; }
      else { PROMO_TEXT = opts.promoText || ""; PROMO_URL = opts.promoUrl || ""; }
      LINKS = opts.links && opts.links.trim() ? opts.links : DEFAULT_LINKS;
      build();
      show();
      cartToken().then(function () { track("open"); });
    },
    open: function () { show(); track("open"); }
  };
})();
