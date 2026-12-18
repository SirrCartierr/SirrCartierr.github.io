(function () {
  "use strict";

  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var root = document.documentElement;
  root.classList.add("js-ready");
  var menu = document.querySelector(".menu-toggle");
  var nav = document.getElementById("main-nav");
  var progress = document.querySelector(".reading-progress");
  var entries = Array.from(document.querySelectorAll("[data-project]"));
  var scenes = Array.from(document.querySelectorAll("[data-scene]"));
  var bars = Array.from(document.querySelectorAll(".scene-progress i"));
  var showcase = document.querySelector(".showcase-stage");
  var sceneName = document.getElementById("scene-name");
  var sceneCount = document.getElementById("scene-count");
  var activeScene = 0;
  var scrollPending = false;

  if (menu && nav) {
    menu.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      menu.setAttribute("aria-expanded", String(open));
    });
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) {
        nav.classList.remove("is-open");
        menu.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        menu.setAttribute("aria-expanded", "false");
        menu.focus();
      }
    });
  }

  var copyButton = document.getElementById("copy-email");
  var copyStatus = document.getElementById("copy-status");
  var email = "ammarazali26@gmail.com";
  function copyFallback() {
    var field = document.createElement("textarea");
    var previous = document.activeElement;
    field.value = email;
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.appendChild(field);
    field.focus();
    field.select();
    field.setSelectionRange(0, field.value.length);
    var copied = false;
    try { copied = document.execCommand("copy"); } catch (error) { copied = false; }
    field.remove();
    if (previous && previous.focus) previous.focus();
    return copied;
  }
  if (copyButton) {
    copyButton.addEventListener("click", function () {
      if (copyFallback()) {
        copyStatus.textContent = "Email copied.";
        return;
      }
      copyStatus.textContent = "Copying email…";
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(email).then(function () {
          copyStatus.textContent = "Email copied.";
        }).catch(function () {
          copyStatus.textContent = "Please select the email address to copy it.";
        });
      } else {
        copyStatus.textContent = "Please select the email address to copy it.";
      }
    });
  }

  function setScene(index) {
    if (index === activeScene) return;
    activeScene = index;
    scenes.forEach(function (scene, i) { scene.classList.toggle("is-active", i === index); });
    bars.forEach(function (bar, i) { bar.classList.toggle("is-active", i <= index); });
    sceneName.textContent = entries[index].querySelector("h3").textContent;
    sceneCount.textContent = String(index + 1).padStart(2, "0") + " / " + String(entries.length).padStart(2, "0");
  }
  function updateScroll() {
    scrollPending = false;
    var total = document.documentElement.scrollHeight - window.innerHeight;
    var fraction = total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0;
    progress.style.transform = "scaleX(" + fraction + ")";
    if (entries.length && showcase && showcase.offsetWidth) {
      var target = window.innerHeight * .49;
      var closest = 0;
      var distance = Infinity;
      entries.forEach(function (entry, i) {
        var rect = entry.getBoundingClientRect();
        var current = Math.abs(rect.top + rect.height / 2 - target);
        if (current < distance) { distance = current; closest = i; }
      });
      setScene(closest);
      if (!motion.matches) {
        var stageRect = showcase.getBoundingClientRect();
        var tilt = Math.max(-1, Math.min(1, (target - (stageRect.top + stageRect.height / 2)) / window.innerHeight));
        showcase.style.setProperty("--scene-rx", (tilt * 7) + "deg");
        showcase.style.setProperty("--scene-ry", (tilt * -9) + "deg");
      }
    }
    if (!paused || !renderer) depth = Math.max(0,window.scrollY / Math.max(1,window.innerHeight));
  }
  function scheduleScroll() {
    if (!scrollPending) {
      scrollPending = true;
      window.requestAnimationFrame(updateScroll);
    }
  }
  window.addEventListener("scroll", scheduleScroll, { passive: true });
  window.addEventListener("resize", scheduleScroll, { passive: true });
  if (bars.length) bars[0].classList.add("is-active");

  if ("IntersectionObserver" in window && !motion.matches) {
    var observer = new IntersectionObserver(function (items) {
      items.forEach(function (item) {
        if (item.isIntersecting) {
          item.target.classList.add("is-visible");
          observer.unobserve(item.target);
        }
      });
    }, { threshold: .08, rootMargin: "0px 0px -3% 0px" });
    document.querySelectorAll(".reveal").forEach(function (element) { observer.observe(element); });
    root.classList.add("enhanced");
  }

  // Full-screen shader. Each fold has its own moving centre, width and rim light.
  // The scroll position changes the lighting without ever controlling scroll speed.
  var ambient = document.querySelector(".ambient");
  var toggle = document.querySelector(".motion-toggle");
  var canvas = document.getElementById("flow");
  var paused = motion.matches;
  var renderer;
  var frameId = 0;
  var elapsed = 0;
  var lastTime = 0;
  var depth = 0;
  var screenSize = window.matchMedia("(max-width: 700px)");

  function createFlow() {
    var gl = canvas.getContext("webgl", {
      alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power"
    });
    if (!gl) return null;
    var vertex = `
      attribute vec2 position;
      varying vec2 uv;
      void main(){
        uv = position * .5 + .5;
        gl_Position = vec4(position,0.,1.);
      }`;
    var fragment = `
      precision highp float;
      varying vec2 uv;
      uniform float clock;
      uniform float depth;
      uniform float compact;
      uniform float pixel;
      float bell(float a) { return exp(-a*a); }
      float fold(float d, float spread, float phase) {
        // Bright lip, a softly shaded interior and very fine low-contrast fibres.
        float z = d/spread;
        float shade = smoothstep(-.035,.035,z) * exp(-2.9*abs(z));
        float gleam = bell(d/(.0017+pixel))*.31 + bell(d/.009)*.19;
        float fibres = .91 + .05*sin(z*120.+phase) + .04*sin(z*216.-phase);
        return shade*fibres + gleam + .15*bell(z*.9);
      }
      void main(){
        float t = clock*.325;
        float x = uv.x;
        float y = 1.-uv.y;
        float intro = 1.-smoothstep(0.,.94, depth);
        float a = sin(t*.82);
        float b = cos(t*1.17);
        // Bias the light towards the portrait on both wide and narrow screens.
        float sx = mix(x, .48 + .53*x, compact);
        float sy = mix(y, 1.52*y+.035, compact);
        sy += .045 * sin(depth*1.18);
        float s = sx + .038*sin(4.*sy+t*.62) + .031*b;
        float bend = .96-.79*s + .14*sin(7.1*s+1.35+.58*a) + .05*sin(12.*s-t);
        float crest = 1.19-.97*s + .118*sin(6.9*s+1.55+.7*cos(t*.7)) + .08*b;
        float low = .955-.25*s + .148*sin(7.75*s+.76+.75*sin(t*1.23)) - .06*a;
        float back = .055+.43*s + .18*sin(6.3*s+2.3+t*.58);
        float light = .29*fold(back-sy,.26,t);
        light += .86*fold(sy-bend,.14+.15*(.5+.5*sin(8.*s+t)),t*2.);
        light += .52*fold(crest-sy,.145+.073*cos(9.*s+t*.62),-t);
        light += .34*fold(sy-low,.22+.1*sin(6.*s+t),t*.65);
        float wash = bell((sx-.76-.07*a)*4.05)*bell((sy-.46+.08*b)*2.5);
        float edge = smoothstep(.32,.79,sx);
        float dim = .09 + .76*edge + .31*(1.-smoothstep(.0,.22,x));
        float base = .25*wash+.035*edge;
        float v = (base + .51*light*dim) * (1.-.91*smoothstep(.72,1.02,sy));
        v *= mix(.48,1.,intro);
        // Keep the contrast of body copy steady while the folds pass behind it.
        // A soft highlight roll-off keeps even overlapping folds deep burgundy.
        float wine = .72*v / (1. + .72*v);
        vec3 rgb = vec3(.035,.027,.027) + vec3(wine, .045*wine, .10*wine);
        rgb += .012*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5);
        gl_FragColor = vec4(rgb,1.);
      }`;
    function compile(type, source) {
      var shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      return shader;
    }
    var program = gl.createProgram();
    gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));
    gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    var buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1, 3,-1, -1,3]),gl.STATIC_DRAW);
    var position = gl.getAttribLocation(program,"position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    var timeLoc = gl.getUniformLocation(program,"clock");
    var depthLoc = gl.getUniformLocation(program,"depth");
    var compactLoc = gl.getUniformLocation(program,"compact");
    var pixelLoc = gl.getUniformLocation(program,"pixel");
    function resize() {
      var w = Math.max(1,canvas.clientWidth), h = Math.max(1,canvas.clientHeight);
      // Bound the fragment workload on retina screens.
      var scale = Math.min(window.devicePixelRatio || 1,1.5,Math.sqrt(1320000/(w*h)));
      var width = Math.round(w*scale), height = Math.round(h*scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0,0,width,height);
      gl.uniform1f(compactLoc,screenSize.matches ? 1 : 0);
      gl.uniform1f(pixelLoc,1/height);
    }
    function draw() {
      gl.uniform1f(timeLoc,elapsed);
      gl.uniform1f(depthLoc,depth);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    resize();
    return { draw: draw, resize: resize };
  }
  function animate(time) {
    if (!renderer || paused || document.hidden) return;
    if (!lastTime || time-lastTime>=32) {
      if (lastTime) elapsed += Math.min(time-lastTime,90)*.001;
      renderer.draw();
      lastTime = time;
    }
    frameId = requestAnimationFrame(animate);
  }
  function syncMotion() {
    cancelAnimationFrame(frameId);
    lastTime = 0;
    ambient.classList.toggle("paused", paused);
    toggle.hidden = motion.matches;
    toggle.classList.toggle("paused",paused);
    var label = paused ? "Play background" : "Pause background";
    toggle.title = label;
    toggle.setAttribute("aria-label",label);
    if (renderer && !document.hidden) {
      renderer.draw();
      if (!paused) frameId = requestAnimationFrame(animate);
    }
  }
  function init() {
    try { renderer = createFlow(); } catch (e) { renderer = null; }
    ambient.classList.toggle("rendering",Boolean(renderer));
    syncMotion();
  }
  toggle.addEventListener("click", function () { paused = !paused; syncMotion(); });
  document.addEventListener("visibilitychange", syncMotion);
  window.addEventListener("resize",function () {
    if (renderer) { renderer.resize(); renderer.draw(); }
  },{passive:true});
  canvas.addEventListener("webglcontextlost",function (event) {
    event.preventDefault();
    renderer = null;
    ambient.classList.remove("rendering");
    syncMotion();
  });
  canvas.addEventListener("webglcontextrestored",init);
  if (motion.addEventListener) motion.addEventListener("change",function () {
    paused = motion.matches;
    syncMotion();
  });
  document.getElementById("year").textContent = new Date().getFullYear();
  updateScroll();
  init();
})();
