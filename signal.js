// A ring of filaments sampled in three dimensions. All waves share one period.
function createSignal(canvas) {
  const surface = canvas.getContext("2d", {alpha: false});
  if (!surface) return null;
  const buffer = canvas.ownerDocument.createElement("canvas");
  const glow = buffer.getContext("2d");
  const {sin, cos, PI, min, max} = Math;
  const tau = 2 * PI;
  let seed = 856231;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const dust = Array.from({length: 1250}, () => [random(), random(), random(), random()]);
  const strands = 185;
  const rows = Array.from({length: strands}, (_, i) => ({
    v: (i + random()) / strands,
    gain: random() ** 3,
    dot: random(),
    speed: 1 + Math.floor(3 * random())
  }));
  const count = 192;
  const angles = Array.from({length: count}, (_, j) => {
    const a = tau * j / count;
    return {a, sx: cos(a), sy: sin(a)};
  });
  const points = new Float32Array(count * 2);

  return function render(t, pointer) {
    const w = canvas.width, h = canvas.height;
    const portrait = w < h;
    const unit = min(w * (portrait ? .61 : .44), h * (portrait ? .45 : .82));
    const px = max(.78, min(w / 1150, h / 680));
    const k = tau * t;
    const force = pointer?.strength || 0;
    const mouseX = (pointer?.x ?? .5) * w;
    const mouseY = (pointer?.y ?? .5) * h;
    const orbitX = (pointer?.orbitX ?? .5) * w, orbitY = (pointer?.orbitY ?? .5) * h;
    const horizontal = sin(PI * (orbitX / w - .5)) * force;
    const vertical = sin(PI * (orbitY / h - .5)) * force;
    const vx = (mouseX - orbitX) * force, vy = (mouseY - orbitY) * force;
    const speed = min(1, Math.hypot(vx, vy) / (unit * .32));
    const reach = min(w, h) * (.42 + .1 * speed);
    const invReach = 1 / (reach * reach);
    const roll = (portrait ? -.94 : -.47) + .12 * sin(k) + .22 * horizontal;
    const tilt = .505 + .32 * vertical;
    const yaw = .49 * horizontal;
    const yawCos = cos(yaw), yawSin = sin(yaw);
    const tiltCos = cos(tilt), tiltSin = sin(tilt);
    const ca = cos(roll), sa = sin(roll);
    const cx = w * .5 + unit * horizontal * .142;
    const cy = h * (portrait ? .5 : .465) + unit * vertical * .118;
    const ctx = surface;
    ctx.globalCompositeOperation = "source-over";
    const haze = ctx.createRadialGradient(cx, cy, unit * .18, cx, cy, unit * 1.55);
    haze.addColorStop(0, "#030204");
    haze.addColorStop(.55, "#100104");
    haze.addColorStop(1, "#020103");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    if (force > 0) {
      const focus = ctx.createRadialGradient(mouseX, mouseY, 0, mouseX, mouseY, reach);
      focus.addColorStop(0, "#c41710");
      focus.addColorStop(.25, "#590406");
      focus.addColorStop(1, "rgba(40,0,2,0)");
      ctx.globalAlpha = (.56 + speed * .24) * force;
      ctx.fillStyle = focus;
      ctx.fillRect(mouseX - reach, mouseY - reach, 2 * reach, 2 * reach);
    }
    ctx.fillStyle = "#d21617";
    for (const [x, y, r, offset] of dust) {
      const s = (.5 + r * r * 1.8) * px;
      ctx.globalAlpha = (.25 + .22 * cos(k * 2 + offset * tau)) * r;
      const layer = (r * r - .3) * unit;
      ctx.fillRect(w * x + 14 * px * cos(k + offset * tau) + .26 * layer * horizontal,
        y * h + 11 * px * sin(k + offset * tau) + .22 * layer * vertical, s, s);
    }
    ctx.globalAlpha = 1;
    // Animate the spine and twist each cross section independently.
    for (const p of angles) {
      const u = p.a;
      const turn = 2 * u - k + .45 * sin(3 * u + k);
      p.radius = .91 + .074 * sin(3 * u - k) + .035 * cos(5 * u + k);
      p.height = .095 * sin(2 * u + k) + .063 * cos(3 * u - 2 * k);
      p.waist = .38 + .106 * cos(3 * u + k) + .05 * sin(5 * u - k);
      p.cr = p.waist * cos(turn);
      p.sr = p.waist * sin(turn);
      p.curve = .07 * sin(u * 4 + k * 2);
    }

    for (const row of rows) {
      const a = row.v * tau;
      const edge = cos(a + .43 * sin(2 * a + k));
      const depth = sin(a + .27 * cos(4 * a - k));
      const drift = .021 * sin(7 * a - 2 * k);
      const weight = .28 + .72 * (.5 + .5 * sin(3 * a + k)) ** 2;
      const hot = row.gain > .94;
      const strength = (.18 + .65 * row.gain) * weight;
      ctx.lineWidth = px * (hot ? 1.15 : .8);
      ctx.strokeStyle = hot ? "#ff241b" : "#e10306";
      ctx.globalAlpha = strength;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const p = angles[i];
        const radius = p.radius + p.cr * edge - p.sr * depth + drift;
        const elevation = p.height + (p.sr * edge + p.cr * depth) * .83 + p.curve * depth;
        // Orbit around the ring in 3D before the perspective divide.
        const horizontalPos = radius * p.sx;
        const forward = tiltCos * radius * p.sy + tiltSin * elevation;
        const z = yawCos * forward - yawSin * horizontalPos;
        const projection = unit / (1.13 - (.235 + .056 * force) * z);
        const x = (yawCos * horizontalPos + yawSin * forward) * projection;
        const y = (tiltSin * radius * p.sy - tiltCos * elevation) * projection;
        let X = cx + x * ca - y * sa;
        let Y = cy + x * sa + y * ca;
        // Bend the nearby strands and their travelling lights as a single surface.
        if (force > 0) {
          const dx = mouseX - X, dy = mouseY - Y;
          const influence = 1 - (dx * dx + dy * dy) * invReach;
          if (influence > 0) {
            // Twist the near side more than the far side. Fast sweeps draw out a wake.
            const pull = influence * influence * force * (.78 + .16 * z);
            const curl = .97 + .45 * speed;
            X += (dx - curl * dy + .23 * vx) * pull;
            Y += (dy + curl * dx + .23 * vy) * pull;
          }
        }
        points[i * 2] = X;
        points[i * 2 + 1] = Y;
        ctx.lineTo(X,Y);
      }
      ctx.closePath();
      ctx.stroke();
      // Travelling signal points follow the same projected paths as the strands.
      ctx.fillStyle = hot ? "#ff8470" : "#f62016";
      ctx.globalAlpha = hot ? 1 : .22 + row.gain * .54;
      const dots = 12;
      const start = count * ((row.dot + row.speed * t) % 1);
      const fract = start % 1;
      const size = px * (hot ? 2.3 : .8 + row.gain * 1.55);
      for (let j = 0; j < dots; j++) {
        const index = ((start | 0) + j * (count / dots)) % count;
        const next = (index + 1) % count;
        const x = points[2 * index] * (1 - fract) + points[2 * next] * fract;
        const y = points[2 * index + 1] * (1 - fract) + points[2 * next + 1] * fract;
        ctx.fillRect(x, y, size, size);
      }
    }
    // A small light buffer spreads the red highlights without a full-size blur.
    const bw = Math.ceil(w / 12), bh = Math.ceil(h / 12);
    if (buffer.width !== bw || buffer.height !== bh) {
      buffer.width = bw;
      buffer.height = bh;
    }
    glow.drawImage(canvas, 0, 0, bw, bh);
    ctx.globalAlpha = .62;
    ctx.drawImage(buffer, 0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  };
}
