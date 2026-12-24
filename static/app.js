(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // 字母图标配色
  $$(".icon.letter").forEach(el => el.style.setProperty("--h", el.dataset.hue));

  // 回到顶部
  const top = $("#toTop");
  if (top) {
    const f = () => { top.hidden = scrollY < 900; };
    addEventListener("scroll", f, { passive: true }); f();
    top.addEventListener("click", () => scrollTo({ top: 0, behavior: "smooth" }));
  }

  // 分类横条：当前分类滚到可见
  const onNav = $(".nav a.on");
  if (onNav && matchMedia("(max-width: 960px)").matches) onNav.parentNode.scrollLeft = onNav.offsetLeft - 20;

  // 深色模式
  $("#theme")?.addEventListener("click", () => {
    const root = document.documentElement;
    const dark = root.dataset.theme === "dark" ||
      (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
    root.dataset.theme = dark ? "light" : "dark";
    localStorage.theme = root.dataset.theme;
  });

  // 搜索 + 平台筛选
  const list = $("#list");
  if (list) {
    const q = $("#q"), empty = $("#empty");
    let plat = "";
    const more = $("#more"), PAGE = 12;
    let limit = PAGE;
    const apply = () => {
      const kw = (q.value || "").trim().toLowerCase();
      let matched = 0;
      $$(".soft-card", list).forEach(c => {
        const ok = (!kw || c.dataset.name.includes(kw)) && (!plat || c.dataset.platforms.split(" ").includes(plat));
        if (ok) matched++;
        c.hidden = !ok || matched > limit;
      });
      $$('.ad-slot[data-ad="feed"]', list).forEach(a => {
        const prev = a.previousElementSibling;
        a.hidden = !!(kw || plat) || !prev || prev.hidden;
      });
      empty.hidden = matched > 0;
      more.hidden = matched <= limit;
      more.textContent = `加载更多（还有 ${Math.max(matched - limit, 0)} 款）`;
    };
    more.addEventListener("click", () => { limit += PAGE; apply(); });
    const reset = () => { limit = PAGE; apply(); };
    q.addEventListener("input", reset);
    $$(".chip").forEach(ch => ch.addEventListener("click", () => {
      $$(".chip").forEach(x => x.classList.remove("on"));
      ch.classList.add("on");
      plat = ch.dataset.plat;
      reset();
    }));
    $$(".hot").forEach(h => h.addEventListener("click", () => { q.value = h.dataset.q; reset(); q.focus(); }));
    apply();
    if (location.hash === "#search") q.focus();
  }

  // 复制 SHA-256
  $$(".sha").forEach(b => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.sha); } catch { return; }
    b.classList.add("copied");
    setTimeout(() => b.classList.remove("copied"), 1200);
  }));

  // 广告位：读取 ads.json，进入视口再加载；?ads=debug 显示所有占位
  const slots = $$(".ad-slot");
  if (!slots.length) return;
  const debug = new URLSearchParams(location.search).get("ads") === "debug";
  fetch((window.BASE || "") + "/ads.json").then(r => r.json()).catch(() => ({})).then(conf => {
    let adsense = false;
    const render = el => {
      const id = el.dataset.ad, c = conf[id];
      if (!c) {
        if (debug) { el.classList.add("debug"); el.textContent = "广告位：" + id; }
        return;
      }
      el.classList.add("on");
      if (c.type === "image") {
        const a = document.createElement("a");
        a.href = c.href; a.target = "_blank"; a.rel = "sponsored noopener";
        const img = new Image(); img.src = c.img; img.alt = c.alt || ""; img.loading = "lazy";
        a.appendChild(img); el.appendChild(a);
      } else if (c.type === "html") {
        el.innerHTML = c.html;
        el.querySelectorAll("script").forEach(o => { const s = document.createElement("script"); if (o.src) s.src = o.src; else s.textContent = o.textContent; o.replaceWith(s); });
      } else if (c.type === "native") {
        el.classList.remove("on"); el.classList.add("native");
        if (c.stack) {
          // 侧栏：上下并列多张不同的推广卡
          el.innerHTML = c.stack.map(() => '<div class="side-ad-wrap"></div>').join("");
          const kids = [...el.children];
          c.stack.reduce((p, sc, k) => p.then(() => nativeFill(kids[k], Object.assign({ layout: "side" }, sc))), Promise.resolve());
        } else nativeFill(el, c);
      } else if (c.type === "adsense") {
        if (!adsense) {
          const s = document.createElement("script");
          s.async = true; s.crossOrigin = "anonymous";
          s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + c.client;
          document.head.appendChild(s); adsense = true;
        }
        el.innerHTML = `<ins class="adsbygoogle" style="display:block;width:100%" data-ad-client="${c.client}" data-ad-slot="${c.slot}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      }
    };
    // 原生信息流广告：样式同软件卡片，按权重随机、同页不重复
    let l4p, used = new Set(), lastBrand = "";
    const loadL4 = () => l4p || (l4p = window.L4_ADS ? Promise.resolve() : new Promise(r => {
      const s = document.createElement("script"); s.src = (window.BASE || "") + "/static/l4ad.js"; s.onload = r; s.onerror = r; document.head.appendChild(s);
    }));
    const esc = t => String(t || "").replace(/[&<>"]/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
    const ICONS = { RackNerd: "racknerd", Vultr: "vultr" };
    const nativeFill = (el, c) => loadL4().then(() => {
      let all = ((window.L4_ADS || {}).ads || []).filter(x => x.url && (!c.groups || c.groups.includes(x.group)));
      if (c.brands) {
        // 按品牌固定比例（如 Saily:RackNerd = 1:1），品牌内再按权重
        const bs = Object.keys(c.brands).filter(b => all.some(x => x.brand === b));
        let r0 = Math.random() * bs.reduce((t, b) => t + c.brands[b], 0), pick = bs[0];
        for (const b of bs) { r0 -= c.brands[b]; if (r0 <= 0) { pick = b; break; } }
        all = all.filter(x => x.brand === pick);
        used.clear(); lastBrand = "";
      }
      let pool = all.filter(x => !used.has(x.id) && x.brand !== lastBrand);
      if (!pool.length) pool = all.filter(x => !used.has(x.id));
      if (!pool.length) { used = new Set(); pool = all; }
      if (!pool.length) { el.hidden = true; return; }
      let r = Math.random() * pool.reduce((t, x) => t + (x.weight || 1), 0), ad = pool[0];
      for (const x of pool) { r -= x.weight || 1; if (r <= 0) { ad = x; break; } }
      used.add(ad.id); lastBrand = ad.brand;
      const ic = ICONS[ad.brand]
        ? `<img class="icon md" src="${(window.BASE || "")}/static/icons/${ICONS[ad.brand]}.png" alt="${esc(ad.brand)}" loading="lazy">`
        : `<span class="icon md letter" style="background:${esc(ad.color || "#2563eb")}">${esc(ad.brand.slice(0, 2))}</span>`;
      if (c.layout === "side") {
        el.innerHTML = `<a class="side-ad" href="${esc(ad.url)}" target="_blank" rel="sponsored nofollow noopener">
          <div class="sa-hd">${ic}<div class="sa-bd"><b>${esc(ad.brand)}</b><span class="plat ad-tag">推广</span></div></div>
          <div class="sa-tt">${esc(ad.title)}</div><div class="sa-sb">${esc(ad.sub)}</div>
          <div class="sa-ft"><span class="sa-pr">${esc(ad.price)}</span><span class="ad-cta">${esc(ad.cta || "查看")}</span></div>
          ${ad.code ? `<div class="sa-cd">优惠码 ${esc(ad.code)}</div>` : ""}</a>`;
        return;
      }
      el.innerHTML = `<a class="soft-card ad-card" href="${esc(ad.url)}" target="_blank" rel="sponsored nofollow noopener">${ic}
        <div class="soft-main"><h3>${esc(ad.brand)} <span class="ver">${esc(ad.title)}</span></h3>
        <p>${esc(ad.sub)}</p><div class="plats"><span class="plat ad-tag">推广</span><span class="plat price">${esc(ad.price)}</span>${ad.code ? `<span class="plat">码 ${esc(ad.code)}</span>` : ""}</div></div>
        <span class="ad-cta">${esc(ad.cta || "查看")}</span></a>`;
    });

    const io = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { render(en.target); io.unobserve(en.target); }
    }), { rootMargin: "200px" });
    slots.forEach(s => io.observe(s));
  });
})();

(() => {
  const box = document.getElementById("featured");
  if (!box) return;
  const slides = [...box.querySelectorAll(".slide")], dots = [...box.querySelectorAll(".dot")];
  if (slides.length < 2) return;
  let i = 0, timer;
  const go = n => {
    slides[i].classList.remove("on"); dots[i] && dots[i].classList.remove("on");
    i = (n + slides.length) % slides.length;
    slides[i].classList.add("on"); dots[i] && dots[i].classList.add("on");
  };
  const start = () => { stop(); timer = setInterval(() => go(i + 1), 5000); };
  const stop = () => clearInterval(timer);
  dots.forEach((d, n) => d.addEventListener("click", () => { go(n); start(); }));
  box.addEventListener("mouseenter", stop);
  box.addEventListener("mouseleave", start);
  let x0 = null;
  box.addEventListener("touchstart", ev => { x0 = ev.touches[0].clientX; stop(); }, { passive: true });
  box.addEventListener("touchend", ev => {
    if (x0 !== null) { const dx = ev.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1)); }
    x0 = null; start();
  });
  document.addEventListener("visibilitychange", () => document.hidden ? stop() : start());
  start();
})();
