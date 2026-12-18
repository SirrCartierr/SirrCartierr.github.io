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
  var canvasRenderer;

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
    if (canvasRenderer) canvasRenderer.setScroll();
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

  function createGlassObject() {
    var canvas = document.getElementById("glass-object");
    var stage = canvas && canvas.closest(".hero-stage");
    if (!canvas || !stage) return null;
    var gl;
    try {
      gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: false });
    } catch (error) { return null; }
    if (!gl) return null;

    var vertexSource = [
      "attribute vec3 aPosition;",
      "attribute vec3 aNormal;",
      "uniform vec3 uAngle;",
      "uniform float uAspect;",
      "varying vec3 vNormal;",
      "varying vec3 vPosition;",
      "void main() {",
      " float cx=cos(uAngle.x), sx=sin(uAngle.x);",
      " float cy=cos(uAngle.y), sy=sin(uAngle.y);",
      " float cz=cos(uAngle.z), sz=sin(uAngle.z);",
      " mat3 rx=mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx);",
      " mat3 ry=mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy);",
      " mat3 rz=mat3(cz,sz,0., -sz,cz,0., 0.,0.,1.);",
      " mat3 rotation=rz*ry*rx;",
      " vec3 p=rotation*aPosition;",
      " vNormal=normalize(rotation*aNormal);",
      " vPosition=p+vec3(0.,0.,-4.7);",
      " float z=vPosition.z;",
      " gl_Position=vec4(p.x*2.55/uAspect,p.y*2.55,-1.0202*z-.20202,-z);",
      "}"
    ].join("\n");
    var fragmentSource = [
      "precision highp float;",
      "varying vec3 vNormal;",
      "varying vec3 vPosition;",
      "void main() {",
      " vec3 n=normalize(vNormal);",
      " vec3 v=normalize(-vPosition);",
      " vec3 r=reflect(-v,n);",
      " float facing=max(dot(n,v),0.);",
      " float fres=pow(1.-facing,2.7);",
      " float d=(r.y+.32*r.x-.19)*7.5;",
      " float d2=(r.x-.68)*13.;",
      " float band=exp(-d*d);",
      " float band2=exp(-d2*d2)*smoothstep(-.8,.5,r.y);",
      " float spec=pow(max(dot(n,normalize(vec3(-.47,.72,1.))),0.),75.);",
      " float soft=pow(max(dot(n,normalize(vec3(.6,-.4,1.))),0.),12.);",
      " float wash=smoothstep(-.8,.8,r.y);",
      " vec3 col=mix(vec3(.16,.022,.065),vec3(.58,.16,.29),wash);",
      " col+=vec3(.90,.65,.76)*band*.88;",
      " col+=vec3(.84,.49,.65)*band2*.55;",
      " col+=vec3(1.,.88,.93)*spec*1.25;",
      " col+=vec3(.20,.055,.12)*soft;",
      " col=mix(col,vec3(.98,.67,.80),fres*.42);",
      " float alpha=clamp(.68+fres*.25+band*.15+spec*.22,.62,.99);",
      " gl_FragColor=vec4(min(col,vec3(1.)),alpha);",
      "}"
    ].join("\n");
    function shader(type, source) {
      var s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        gl.deleteShader(s);
        throw new Error("Shader unavailable");
      }
      return s;
    }
    var program;
    try {
      program = gl.createProgram();
      gl.attachShader(program, shader(gl.VERTEX_SHADER, vertexSource));
      gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragmentSource));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    } catch (error) { return null; }

    function cross(a, b) {
      return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    }
    function unit(a) {
      var length = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0]/length, a[1]/length, a[2]/length];
    }
    function centre(t) {
      var r = .79 + .29 * Math.cos(3*t);
      return [r*Math.cos(2*t), r*Math.sin(2*t), .31*Math.sin(3*t)];
    }
    var positions = [], normals = [], indices = [];
    var rings = 280, sides = 40, tau = Math.PI * 2;
    for (var i=0; i<rings; i++) {
      var t = tau*i/rings;
      var c = centre(t), before = centre(t-.0001), after = centre(t+.0001);
      var tangent = unit([after[0]-before[0],after[1]-before[1],after[2]-before[2]]);
      var b = unit(cross(tangent,[0,0,1]));
      var n = unit(cross(tangent,b));
      var radius = .185 + .025 * Math.cos(3*t);
      for (var j=0; j<sides; j++) {
        var a = tau*j/sides, ca = Math.cos(a), sa = Math.sin(a);
        var normal = [ca*b[0]+sa*n[0],ca*b[1]+sa*n[1],ca*b[2]+sa*n[2]];
        positions.push(c[0]+radius*normal[0],c[1]+radius*normal[1],c[2]+radius*normal[2]);
        normals.push(normal[0],normal[1],normal[2]);
        var here = i*sides+j, nextSide = i*sides+(j+1)%sides;
        var nextRing = ((i+1)%rings)*sides+j, diagonal = ((i+1)%rings)*sides+(j+1)%sides;
        indices.push(here,nextSide,nextRing,nextSide,diagonal,nextRing);
      }
    }
    gl.useProgram(program);
    function attribute(name, data) {
      var buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
      var location = gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,3,gl.FLOAT,false,0,0);
    }
    attribute("aPosition",positions);
    attribute("aNormal",normals);
    var indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    var angleLocation = gl.getUniformLocation(program,"uAngle");
    var aspectLocation = gl.getUniformLocation(program,"uAspect");
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0,0,0,0);

    var frame = 0, visible = true, scroll = 0, pointerX = 0, pointerY = 0, tiltX = 0, tiltY = 0;
    var lastDraw = 0, aspect = 1;
    function draw(time) {
      frame = 0;
      var reduced = motion.matches;
      tiltX += (pointerX-tiltX)*.08;
      tiltY += (pointerY-tiltY)*.08;
      if (time-lastDraw >= 25 || reduced) {
        var drift = reduced ? 0 : Math.sin(time*.00035)*.065;
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform3f(angleLocation,.36+scroll*.82+tiltY*.13,-.48+scroll*1.45+tiltX*.16,-.26+scroll*.65+drift);
        gl.uniform1f(aspectLocation,aspect);
        gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
        lastDraw = time;
        stage.classList.add("has-webgl");
      }
      if (visible && !document.hidden && !reduced) request();
    }
    function request() {
      if (!frame) frame = window.requestAnimationFrame(draw);
    }
    function resize() {
      var width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return;
      var ratio = Math.min(window.devicePixelRatio || 1,1.6);
      canvas.width = Math.round(width*ratio);
      canvas.height = Math.round(height*ratio);
      aspect = width/height;
      gl.viewport(0,0,canvas.width,canvas.height);
      request();
    }
    function setScroll() {
      var rect = stage.getBoundingClientRect();
      scroll = motion.matches ? 0 : Math.max(0,Math.min(1,-rect.top/Math.max(1,rect.height)));
      stage.style.setProperty("--fallback-turn", (scroll*38) + "deg");
      request();
    }
    stage.addEventListener("pointermove",function (event) {
      if (motion.matches) return;
      var rect = stage.getBoundingClientRect();
      pointerX = (event.clientX-rect.left)/rect.width*2-1;
      pointerY = (event.clientY-rect.top)/rect.height*2-1;
      request();
    },{passive:true});
    stage.addEventListener("pointerleave",function () { pointerX=0; pointerY=0; request(); });
    if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener("resize",resize,{passive:true});
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (items) {
        visible = items[0].isIntersecting;
        if (visible) request();
      }).observe(stage);
    }
    document.addEventListener("visibilitychange",function () { if (!document.hidden) request(); });
    if (motion.addEventListener) motion.addEventListener("change",request);
    canvas.addEventListener("webglcontextlost",function (event) {
      event.preventDefault();
      stage.classList.remove("has-webgl");
      visible = false;
    });
    resize();
    setScroll();
    return { setScroll: setScroll };
  }

  try { canvasRenderer = createGlassObject(); } catch (error) { canvasRenderer = null; }
  if (!canvasRenderer) {
    var fallbackStage = document.querySelector(".hero-stage");
    if (fallbackStage && !motion.matches) {
      canvasRenderer = {
        setScroll: function () {
          var rect = fallbackStage.getBoundingClientRect();
          var amount = Math.max(0,Math.min(1,-rect.top/Math.max(1,rect.height)));
          fallbackStage.style.setProperty("--fallback-turn",(amount*38)+"deg");
        }
      };
    }
  }
  document.getElementById("year").textContent = new Date().getFullYear();
  updateScroll();
})();

