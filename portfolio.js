(() => {
  "use strict";

  const root = document.documentElement;
  const one = (query, context = document) => context.querySelector(query);
  const all = (query, context = document) => Array.from(context.querySelectorAll(query));
  const mast = one(".masthead");
  const menu = one("#menu");
  const trigger = one(".menu-trigger");
  const menuLinks = all("nav a", menu);
  const sections = menuLinks.map(link => one(link.hash));
  const page = all("main, footer, .skip");
  const darkPanels = all("main .on-dark, footer");
  const motionSwitch = one(".motion-switch");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const desktop = matchMedia("(min-width: 861px) and (min-height: 550px)");
  const signal = one(".signal");
  const strip = one(".filmstrip");
  const reel = one(".reel");
  const stage = one(".reel-stage");
  const entries = all(".project", reel);
  const clamp = n => Math.max(0, Math.min(1, n));
  const ease = t => t * t * (3 - 2 * t);
  let motion = !reduced.matches;
  let pending = 0;
  let closing;

  // Pause the light field when it is covered or out of view. Keep the phase on resume.
  const canvas = one(".signal canvas");
  const draw = typeof createSignal === "function" && createSignal(canvas);
  const period = 15000;
  const hero = one("#top");
  const mark = one(".hero-mark");
  const bevel = one(".bevel", mark);
  const glint = one("#glint");
  const field = {x: .5, y: .5, orbitX: .5, orbitY: .5, strength: 0};
  let pointer = null;

  // Keep only the latest coordinates. The frame loop handles interpolation.
  function follow(event) {
    if (!motion || !event.isPrimary) return;
    pointer = {x: event.clientX, y: event.clientY};
  }
  function release() {
    pointer = null;
  }
  hero.addEventListener("pointermove", follow, {passive: true});
  hero.addEventListener("pointerdown", follow, {passive: true});
  hero.addEventListener("pointerup", event => {
    if (event.pointerType !== "mouse") release();
  });
  hero.addEventListener("pointerleave", release);
  hero.addEventListener("pointercancel", release);
  window.addEventListener("blur", release);

  let lastReflection = "";
  function steer(dt) {
    if (!pointer && field.strength === 0) return;
    if (pointer) {
      const box = canvas.getBoundingClientRect();
      const easeIn = field.strength < .01 ? 1 : 1 - Math.exp(-dt / 50);
      field.x += (clamp((pointer.x - box.left) / box.width) - field.x) * easeIn;
      field.y += (clamp((pointer.y - box.top) / box.height) - field.y) * easeIn;
    }
    // Light follows the pointer directly. The camera and metal reflections catch up later.
    const settle = field.strength < .01 ? 1 : 1 - Math.exp(-dt / 165);
    field.orbitX += (field.x - field.orbitX) * settle;
    field.orbitY += (field.y - field.orbitY) * settle;
    const target = pointer ? 1 : 0;
    field.strength += (target - field.strength) * (1 - Math.exp(-dt / (pointer ? 115 : 310)));
    if (!pointer && field.strength < .002) field.strength = 0;
    const x = (field.orbitX - .5) * 2 * field.strength;
    const y = (field.orbitY - .5) * 2 * field.strength;
    const reflection = x.toFixed(3) + "," + y.toFixed(3);
    if (reflection === lastReflection && field.strength > 0) return;
    lastReflection = reflection;
    mark.style.transform = "perspective(420px) rotateX(" + (-16*y).toFixed(2) +
      "deg) rotateY(" + (21*x).toFixed(2) + "deg)";
    bevel.setAttribute("x", (-2.5*x).toFixed(2));
    bevel.setAttribute("y", (3.3 - 1.9*y).toFixed(2));
    glint.setAttribute("gradientTransform", "translate(" + (112*x - 32*y).toFixed(1) + " 0)");
  }


  let elapsed = 0;
  let previous = null;
  let animationFrame = 0;
  let inView = true;
  let resizePending = true;
  function renderSignal(now) {
    animationFrame = requestAnimationFrame(renderSignal);
    if (previous !== null && now - previous < 32 && !resizePending) return;
    if (resizePending) {
      const {clientWidth: w, clientHeight: h} = canvas;
      const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1280000 / (w * h)));
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      resizePending = false;
    }
    const dt = previous === null ? 0 : Math.min(now - previous, 90);
    elapsed = (elapsed + dt) % period;
    steer(dt);
    previous = now;
    draw(elapsed / period, field);
    canvas.classList.add("drawn");
  }
  function syncSignal() {
    const run = motion && inView && !document.hidden && !root.classList.contains("menu-open");
    if (draw && run && !animationFrame) {
      animationFrame = requestAnimationFrame(renderSignal);
    } else if (!run && animationFrame) {
      release();
      field.strength = 0;
      lastReflection = "";
      mark.style.removeProperty("transform");
      bevel.setAttribute("x", "0");
      bevel.setAttribute("y", "3.3");
      glint.removeAttribute("gradientTransform");
      cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      previous = null;
    }
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncSignal();
    }).observe(hero);
  }
  window.addEventListener("resize", () => {
    resizePending = true;
    if (!motion) canvas.classList.remove("drawn");
  });
  document.addEventListener("visibilitychange", syncSignal);


  one("#year").textContent = new Date().getFullYear();
  menuLinks.forEach((link, i) => {
    link.style.setProperty("--i", i);
    link.setAttribute("aria-label", link.textContent);
  });

  // The page keeps its own scroll position behind the menu.
  function setMenu(open) {
    clearTimeout(closing);
    if (open) {
      const current = sections.filter(el => el.getBoundingClientRect().top <= innerHeight / 2).pop();
      menuLinks.forEach(link => {
        if (current && link.hash === "#" + current.id) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
      menu.hidden = false;
      menu.scrollTop = 0;
      menu.getBoundingClientRect();
    }
    menu.inert = !open;
    root.classList.toggle("menu-open", open);
    page.forEach(el => { el.inert = open; });
    syncSignal();
    trigger.setAttribute("aria-expanded", String(open));
    trigger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (open) trigger.focus({preventScroll: true});
    else closing = setTimeout(() => { menu.hidden = true; }, motion ? 660 : 0);
    requestPaint();
  }
  trigger.addEventListener("click", () => setMenu(!root.classList.contains("menu-open")));
  document.addEventListener("keydown", e => {
    if (!root.classList.contains("menu-open")) return;
    if (e.key === "Escape") {
      setMenu(false);
      trigger.focus({preventScroll: true});
    }
    if (e.key !== "Tab") return;
    const first = one(".brand");
    const last = one(".menu-base a:last-child");
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  document.addEventListener("click", e => {
    const link = e.target.closest("a");
    if (!link || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (root.classList.contains("menu-open")) setMenu(false);
    if (!link.getAttribute("href").startsWith("#")) return;
    const destination = document.getElementById(link.hash.slice(1));
    if (destination) {
      destination.tabIndex = -1;
      destination.focus({preventScroll: true});
    }
  });

  // Decorative duplicates let the current picture grow while the other entries
  // stay in document order for keyboard navigation and smaller screens.
  const previews = entries.map(entry => {
    const link = document.createElement("a");
    link.className = "arch";
    link.href = "#" + entry.id;
    link.tabIndex = -1;
    link.append(one(".print", entry).cloneNode());
    stage.append(link);
    return link;
  });
  function updateReel() {
    const bounds = reel.getBoundingClientRect();
    if (bounds.top > innerHeight || bounds.bottom < 0) return;
    const height = stage.offsetHeight;
    const center = stage.getBoundingClientRect().top + height / 2;
    const offsets = entries.map(el => {
      const rect = el.getBoundingClientRect();
      return (rect.top + rect.height / 2 - center) / height;
    });
    const nearest = offsets.map(Math.abs);
    const selected = nearest.indexOf(Math.min(...nearest));
    offsets.forEach((offset, i) => {
      entries[i].classList.toggle("focused", selected === i);
      const distance = Math.abs(offset);
      const direction = Math.sign(offset);
      const item = previews[i];
      if (distance >= 1.7) {
        item.hidden = true;
        item.style.visibility = "hidden";
        return;
      }
      item.hidden = false;
      item.style.visibility = "visible";
      const shrink = ease(clamp((distance - .15) / .7));
      const size = 1 - .80 * shrink;
      const shift = distance <= 1
        ? .41 * (.64 * shrink + .36 * distance)
        : .41 + (distance - 1) * .3;
      const y = direction * shift * height;
      item.style.transform = "translateY(calc(-50% + " + y.toFixed(2) + "px)) scale(" + size.toFixed(4) + ")";
      item.style.filter = "grayscale(" + shrink.toFixed(3) + ")";
      item.style.pointerEvents = distance > .58 ? "auto" : "none";
      entries[i].style.setProperty("--offset", (-offset * height * .91).toFixed(2) + "px");

    });
  }

  reel.addEventListener("focusin", event => {
    const entry = event.target.closest(".project");
    if (desktop.matches && motion && entry && event.target.matches("a:focus-visible") && !entry.classList.contains("focused")) {
      entry.scrollIntoView({block: "center", behavior: "instant"});
    }
  });

  function updateStack() {
    // Keep each cover at full size while visitors read the text underneath it.
    const positions = entries.map(item => item.getBoundingClientRect().top);
    positions.forEach((top, i) => {
      const edge = ease(clamp((top / innerHeight - .45) / .5));
      entries[i].style.setProperty("--cover-scale", String(1 - edge * .19));
      entries[i].style.setProperty("--cover-gray", String(edge));
    });
  }
  function paint() {
    pending = 0;
    const boundary = mast.getBoundingClientRect().bottom * .62;
    const onDark = darkPanels.some(element => {
      const box = element.getBoundingClientRect();
      return box.top <= boundary && box.bottom > boundary;
    });
    mast.classList.toggle("on-dark", onDark || root.classList.contains("menu-open"));
    if (!motion) return;
    if (scrollY < innerHeight * 1.25) {
      signal.style.setProperty("--drift", (Math.max(0, scrollY) * .34).toFixed(1) + "px");
    }
    const gallery = strip.parentElement.getBoundingClientRect();
    if (gallery.top <= innerHeight && gallery.bottom >= 0) {
      const progress = clamp((innerHeight - gallery.top) / (innerHeight + gallery.height));
      const travel = Math.max(0, strip.offsetWidth - innerWidth);
      strip.style.setProperty("--slide", ((.5 - progress) * travel).toFixed(1) + "px");
    }
    if (desktop.matches) updateReel();
    else if (innerWidth <= 860) updateStack();
  }
  function requestPaint() {
    if (!pending) pending = requestAnimationFrame(paint);
  }
  window.addEventListener("scroll", requestPaint, {passive: true});
  window.addEventListener("resize", requestPaint);
  window.addEventListener("pageshow", requestPaint);
  document.fonts.ready.then(requestPaint);

  // Reveal actual content only when it enters view. No scripting is needed to read the page.
  const observer = "IntersectionObserver" in window ? new IntersectionObserver(changes => {
    changes.forEach(change => {
      if (!change.isIntersecting) return;
      change.target.classList.remove("waiting");
      observer.unobserve(change.target);
    });
  }, {rootMargin: "0px 0px -4% 0px"}) : null;
  function setMotion(enabled) {
    motion = enabled;
    syncSignal();
    root.classList.toggle("still-mode", !motion);
    root.classList.toggle("motion-enabled", motion);
    root.classList.toggle("animated", motion);
    motionSwitch.textContent = motion ? "Pause motion" : "Enable motion";
    if (!motion) {
      signal.style.removeProperty("--drift");
      strip.style.removeProperty("--slide");
      observer?.disconnect();
      all(".waiting").forEach(el => el.classList.remove("waiting"));
    }
    requestPaint();
  }
  try {
    const saved = localStorage.getItem("portfolio-motion");
    if (saved === "off" || saved === "on") motion = saved === "on";
  } catch {}
  setMotion(motion);
  if (motion && observer) {
    all(".reveal").forEach(el => {
      if (el.getBoundingClientRect().top < innerHeight) return;
      el.classList.add("waiting");
      observer.observe(el);
    });
  }
  motionSwitch.addEventListener("click", () => {
    setMotion(!motion);
    try { localStorage.setItem("portfolio-motion", motion ? "on" : "off"); } catch {}
  });
  reduced.addEventListener("change", () => setMotion(!reduced.matches));

  let copyTimer;
  one("#copy-email").addEventListener("click", async () => {
    const address = one(".email a").href.slice("mailto:".length);
    const status = one("#copy-status");
    try {
      await navigator.clipboard.writeText(address);
      status.textContent = "Email copied";
    } catch {
      const field = document.createElement("input");
      field.readOnly = true;
      field.value = address;
      field.style.cssText = "position:fixed;top:0;left:-9999px";
      document.body.append(field);
      field.select();
      let copied = false;
      try { copied = document.execCommand("copy"); } catch {}
      field.remove();
      one("#copy-email").focus({preventScroll: true});
      status.textContent = copied ? "Email copied" : "Select the address above to copy it.";
    }
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { status.textContent = ""; }, 3500);
  });
})();
