/* 3D scenes for the portfolio, plain WebGL, no libraries.
   window.scene3d.terrain(canvas) and window.scene3d.cube(stage) return false / null
   when WebGL is missing, and index.html then falls back to its canvas and CSS versions. */
(() => {
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- shared helpers ----------
  const theme = {};
  function readTheme() {
    const st = getComputedStyle(root);
    for (const k of ['bg', 'accent', 'blue', 'green']) {
      const n = parseInt(st.getPropertyValue('--' + k).trim().slice(1), 16);
      theme[k] = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
    }
    theme.light = root.dataset.theme === 'light' ? 1 : 0;
  }
  readTheme();
  const onTheme = [];
  new MutationObserver(() => { readTheme(); onTheme.forEach((f) => f()); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  function context(cv) {
    const gl = cv.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return null;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return gl;
  }
  function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, 'precision mediump float;\n' + fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u, a: (n) => gl.getAttribLocation(p, n) };
  }
  function buffer(gl, data, target = gl.ARRAY_BUFFER) {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW);
    return b;
  }
  function attrib(gl, prog, name, buf, size) {
    const loc = prog.a(name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }

  // ---------- background: flight over a data landscape ----------
  function terrain(cv) {
    const gl = context(cv);
    if (!gl) return false;
    const small = innerWidth < 700;
    const COLS = small ? 56 : 112, ROWS = small ? 60 : 96, DEPTH = 30, DZ = DEPTH / ROWS;

    const LAND = `
      attribute vec2 a;
      uniform float t, fly, aspect, lift, boost;
      uniform vec2 look;
      uniform vec4 waves[3];
      varying float vH, vFog, vGlow;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        float x = a.x * 17., z = a.y * ${DEPTH.toFixed(1)} - mod(fly, ${DZ.toFixed(6)}) + .4;
        vec2 s = vec2(x, mod(z + fly, 512.));
        float ridge = 1. - abs(noise(s * .34) * 2. - 1.);
        float side = smoothstep(1.2, 9., abs(x + sin(s.y * .16) * 1.6));
        float h = (ridge * ridge * 2.7 + noise(s * .9) * .7) * side + sin(s.x * .9 + t * .8) * cos(s.y * .7 - t * .6) * .13;
        vGlow = 0.;
        for (int i = 0; i < 3; i++) {
          float d = distance(vec2(x, z), waves[i].xy), r = waves[i].z * 9.;
          float ring = exp(-pow((d - r) * 1.1, 2.)) * waves[i].w;
          h += ring * .75 * boost; vGlow += ring * boost;
        }
        float lane = hash(vec2(floor(a.x * 40.), 3.));
        float packet = fract(s.y * .035 + t * (.05 + lane * .09) + lane * 7.);
        vGlow += smoothstep(.93, 1., packet) * .9;
        vec3 p = vec3(x, h - 1.75 - lift, z);
        float cy = cos(look.x), sy = sin(look.x), cp = cos(look.y), sp = sin(look.y);
        p.xz = vec2(p.x * cy - p.z * sy, p.x * sy + p.z * cy);
        p.yz = vec2(p.y * cp + p.z * sp, -p.y * sp + p.z * cp);
        vH = clamp(h / 2.8, 0., 1.);
        vFog = smoothstep(${DEPTH.toFixed(1)}, 7., z) * smoothstep(.2, 2.2, z);
        gl_Position = vec4(p.x * 1.5 / max(aspect, .8), p.y * 1.5, (p.z - .8) * 1.02, p.z);
        gl_PointSize = clamp(9. / max(p.z, .5), 1.2, 4.);
      }`;
    const solid = program(gl, LAND, `
      uniform vec3 bg, blue; varying float vH, vFog, vGlow;
      void main() { gl_FragColor = vec4(mix(bg, blue, vH * .10 + vGlow * .03) * 1., 1.) * smoothstep(0., .25, vFog); }`);
    const wire = program(gl, LAND, `
      uniform vec3 blue, accent; uniform float power; varying float vH, vFog, vGlow;
      void main() {
        vec3 c = mix(blue, accent, clamp(vH * 1.15 + vGlow * .8, 0., 1.));
        float k = clamp((.16 + vH * .5 + vGlow * .7) * vFog * power, 0., 1.);
        gl_FragColor = vec4(c * k, k);
      }`);
    const sky = program(gl, `
      attribute vec2 a; varying vec2 v; void main() { v = a; gl_Position = vec4(a, 0., 1.); }`, `
      uniform vec3 blue, accent, green; uniform float t, aspect, horizon, light; varying vec2 v;
      void main() {
        vec2 p = vec2(v.x * aspect, v.y - horizon);
        float sun = exp(-dot(p * vec2(.55, 1.5), p * vec2(.55, 1.5)) * 2.2);
        float w = sin(p.x * 1.3 + t * .16) * .16 + sin(p.x * 2.9 - t * .11) * .07;
        float band = exp(-pow((p.y - .55 - w) * 3.4, 2.)) * (.55 + .45 * sin(p.x * 5. + t * .3 + sin(p.x * 2.)));
        vec3 c = accent * sun * .20 + mix(green, blue, .5 + .5 * sin(p.x + t * .1)) * band * .11;
        float k = (sun * .20 + band * .11) * mix(1., .55, light);
        gl_FragColor = vec4(c * mix(1., .55, light), k);
      }`);
    const stars = program(gl, `
      attribute vec3 a; uniform float t, aspect; uniform vec2 look; varying float k;
      void main() {
        vec2 p = vec2(mod(a.x + look.x * a.z * .6 + 1., 2.) - 1., a.y + look.y * a.z * .5);
        k = (.35 + .65 * pow(.5 + .5 * sin(t * (.6 + a.z) + a.x * 90.), 2.)) * a.z;
        gl_Position = vec4(p, 0., 1.); gl_PointSize = 1.2 + a.z * 2.2;
      }`, `
      uniform vec3 tint; varying float k;
      void main() { float d = smoothstep(.5, .05, length(gl_PointCoord - .5)); gl_FragColor = vec4(tint, 1.) * d * k * .7; }`);

    const verts = [], tris = [], lines = [];
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) verts.push(c / COLS * 2 - 1, r / ROWS);
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
      const i = r * (COLS + 1) + c;
      if (c < COLS) lines.push(i, i + 1);
      if (r < ROWS && c % 2 === 0) lines.push(i, i + COLS + 1);
      if (c < COLS && r < ROWS) tris.push(i, i + 1, i + COLS + 1, i + 1, i + COLS + 2, i + COLS + 1);
    }
    const starData = [];
    for (let i = 0; i < (small ? 90 : 220); i++) starData.push(Math.random() * 2 - 1, Math.random() * 1.2 - .2, .25 + Math.random() * .75);
    const grid = buffer(gl, new Float32Array(verts)), quad = buffer(gl, new Float32Array([-1, -1, 3, -1, -1, 3])), starBuf = buffer(gl, new Float32Array(starData));
    const triBuf = buffer(gl, new Uint16Array(tris), gl.ELEMENT_ARRAY_BUFFER), lineBuf = buffer(gl, new Uint16Array(lines), gl.ELEMENT_ARRAY_BUFFER);
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);

    let W = 1, H = 1, tx = 0, ty = 0, mx = 0, my = 0, fly = 0, speed = 0, lastY = scrollY, last = 0, next = 0;
    const waves = [0, 1, 2].map(() => ({ x: 0, z: -50, age: 9 }));
    const lookNow = () => [mx * .32, -.06 + my * .07];
    function size() {
      const d = Math.min(devicePixelRatio || 1, small ? 2 : 1.75);
      const w = cv.clientWidth || innerWidth, h = cv.clientHeight || innerHeight;
      if (w === W && h === H) return;              // phone address bar sliding away: nothing to redo
      W = w; H = h; cv.width = W * d; cv.height = H * d; gl.viewport(0, 0, cv.width, cv.height);
    }
    function draw(ms) {
      const dt = Math.min((ms - last) / 1000, .05), t = ms / 1000; last = ms;
      speed += (clamp((scrollY - lastY) * .16, -5, 9) - speed) * .07; lastY = scrollY;
      fly += (.75 + speed) * dt; if (fly < 0) fly += 512;
      mx += (tx - mx) * .04; my += (ty - my) * .04;
      waves.forEach((w) => { w.age += dt; });
      const look = lookNow(), aspect = W / H, lift = clamp(scrollY / 6000, 0, .5);
      gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(sky.p); attrib(gl, sky, 'a', quad, 2);
      gl.uniform3fv(sky.u.blue, theme.blue); gl.uniform3fv(sky.u.accent, theme.accent); gl.uniform3fv(sky.u.green, theme.green);
      gl.uniform1f(sky.u.t, t); gl.uniform1f(sky.u.aspect, aspect); gl.uniform1f(sky.u.light, theme.light);
      gl.uniform1f(sky.u.horizon, Math.tan(look[1]) * 1.5);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!theme.light) {
        gl.useProgram(stars.p); attrib(gl, stars, 'a', starBuf, 3);
        gl.uniform1f(stars.u.t, t); gl.uniform2fv(stars.u.look, look); gl.uniform3f(stars.u.tint, .85, .91, 1);
        gl.drawArrays(gl.POINTS, 0, starData.length / 3);
      }
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      const ws = new Float32Array(waves.flatMap((w) => [w.x, w.z, w.age, Math.max(0, 1 - w.age / 2.4)]));
      for (const [prog, idx, mode, n] of [[solid, triBuf, gl.TRIANGLES, tris.length], [wire, lineBuf, gl.LINES, lines.length]]) {
        gl.useProgram(prog.p); attrib(gl, prog, 'a', grid, 2);
        gl.uniform1f(prog.u.t, t); gl.uniform1f(prog.u.fly, fly); gl.uniform1f(prog.u.aspect, aspect); gl.uniform1f(prog.u.lift, lift); gl.uniform1f(prog.u.boost, small ? 1.7 : 1);
        gl.uniform2fv(prog.u.look, look); gl.uniform4fv(prog.u.waves, ws); gl.uniform3fv(prog.u.blue, theme.blue);
        if (prog === solid) gl.uniform3fv(prog.u.bg, theme.bg);
        else { gl.uniform3fv(prog.u.accent, theme.accent); gl.uniform1f(prog.u.power, theme.light ? .62 : .8); }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx); gl.drawElements(mode, n, gl.UNSIGNED_SHORT, 0);
      }
    }
    function shock(e) {      // cast the pointer onto the ground plane
      const [yaw, pitch] = lookNow();
      const vx = (e.clientX / W * 2 - 1) * Math.max(W / H, .8) / 1.5, vy = (1 - e.clientY / H * 2) / 1.5;
      const y = vy * Math.cos(pitch) - Math.sin(pitch), z = vy * Math.sin(pitch) + Math.cos(pitch);
      const k = y < -.12 ? 1.75 / -y : 13;
      Object.assign(waves[next++ % 3], { x: (vx * Math.cos(yaw) + z * Math.sin(yaw)) * k, z: (z * Math.cos(yaw) - vx * Math.sin(yaw)) * k, age: 0 });
    }
    size();
    addEventListener('resize', () => { size(); if (still) draw(4000); });
    if (still) { draw(4000); onTheme.push(() => draw(4000)); return true; }
    addEventListener('pointermove', (e) => { tx = e.clientX / W - .5; ty = e.clientY / H - .5; }, { passive: true });
    // on touch wait for the finger to lift, so a scroll (which cancels the pointer) makes no wave
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') shock(e); }, { passive: true });
    addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') shock(e); }, { passive: true });
    let alive = true;
    cv.addEventListener('webglcontextlost', () => { alive = false; });
    requestAnimationFrame(function loop(ms) { if (!alive) return; if (!document.hidden) draw(ms); requestAnimationFrame(loop); });
    return true;
  }

  // ---------- sidebar: a cube that scrambles, solves itself and bursts on click ----------
  const mul = (a, b) => { const o = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o.push(a[r] * b[c * 3] + a[r + 3] * b[c * 3 + 1] + a[r + 6] * b[c * 3 + 2]); return o; };
  const app = (m, v) => [0, 1, 2].map((r) => m[r] * v[0] + m[r + 3] * v[1] + m[r + 6] * v[2]);
  function rot(axis, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return axis === 0 ? [1, 0, 0, 0, c, s, 0, -s, c] : axis === 1 ? [c, 0, -s, 0, 1, 0, s, 0, c] : [c, s, 0, -s, c, 0, 0, 0, 1];
  }

  function cube(stage) {
    const cv = document.createElement('canvas');
    cv.className = 'cube-gl';
    const gl = context(cv);
    if (!gl) return null;
    const VIEW = `
      vec4 view(vec3 p) { float z = 11.5 - p.z; return vec4(p.x * 1.5, p.y * 1.5 + z * .025, (z - 4.) * 1.1, z); }`;
    const box = program(gl, `
      attribute vec3 a; uniform mat3 rig, own; uniform vec3 at; uniform float size;
      varying vec3 n, w; ${VIEW}
      void main() {
        const float r = .15;
        vec3 inner = clamp(a, -.5 + r, .5 - r), nn = normalize(a - inner);
        vec3 p = rig * (at + own * (inner + nn * r) * size);
        n = rig * own * nn; w = p; gl_Position = view(p);
      }`, `
      uniform vec3 color, rim; uniform float hot, light; varying vec3 n, w;
      void main() {
        vec3 N = normalize(n), V = normalize(vec3(0., 0., 11.5) - w), L = normalize(vec3(-.45, .8, .65));
        float d = max(dot(N, L), 0.), s = pow(max(dot(N, normalize(L + V)), 0.), 48.);
        float f = pow(1. - max(dot(N, V), 0.), 3.), up = reflect(-V, N).y * .5 + .5;
        vec3 c = color * (mix(.34, .62, light) + mix(.72, .5, light) * d) + color * up * up * .22 + vec3(1.) * s * .55 + rim * f * mix(.55, .25, light);
        gl_FragColor = vec4(c + color * hot * .75, 1.);
      }`);
    const orbit = program(gl, `
      attribute float a; uniform mat3 tilt; uniform float radius, head, px; varying float k; ${VIEW}
      void main() {
        float g = a * 6.28319; vec3 p = tilt * vec3(cos(g) * radius, 0., sin(g) * radius);
        k = pow(1. - fract(head - a), 7.);
        gl_Position = view(p); gl_PointSize = px * (1.1 + 5. * k * k) * (11.5 / (11.5 - p.z));
      }`, `
      uniform vec3 color; uniform float base; varying float k;
      void main() { float d = smoothstep(.5, .1, length(gl_PointCoord - .5)), q = d * (base + k * .95); gl_FragColor = vec4(color * q, q); }`);

    const steps = [-.5, -.46, -.41, -.35, .35, .41, .46, .5], geo = [];
    for (let ax = 0; ax < 3; ax++) for (const sgn of [-.5, .5]) for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++)
      for (const [u, v] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) {
        const q = [0, 0, 0]; q[ax] = sgn; q[(ax + 1) % 3] = steps[u]; q[(ax + 2) % 3] = steps[v]; geo.push(...q);
      }
    const geoBuf = buffer(gl, new Float32Array(geo)), DOTS = 220;
    const dotBuf = buffer(gl, new Float32Array(Array.from({ length: DOTS }, (_, i) => i / DOTS)));
    const rings = [[2.95, .5, .35, .17], [3.25, -.85, .2, -.12], [3.5, .15, -.75, .09]];
    const blocks = [];
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++)
      blocks.push({ p: [x, y, z], m: [1, 0, 0, 0, 1, 0, 0, 0, 1], layer: 1 - y, hot: 0, spin: Math.random() * 3, axis: Math.floor(Math.random() * 3), far: .7 + Math.random() * .8 });

    let rx = .5, ry = .65, vx = 0, vy = .006, drag = false, moved = 0, lx = 0, ly = 0;
    let burst = still ? 0 : 5, vel = 0, spread = 0, turn = null, rest = 1.4, queue = [], undo = [], last = 0, px = 1;
    function plan() {
      if (undo.length) { queue = undo.reverse().map(([a, l, d]) => [a, l, -d]); undo = []; rest = .9; return; }
      let prev = -1;
      for (let i = 0; i < 7; i++) {
        let a; do a = Math.floor(Math.random() * 3); while (a === prev);
        prev = a; queue.push([a, Math.floor(Math.random() * 3) - 1, Math.random() < .5 ? 1 : -1]);
      }
      undo = queue.slice(); rest = 2.2;
    }
    function advance(dt) {
      if (turn) {
        turn.t += dt / .42;
        if (turn.t < 1) return;
        const m = rot(turn.a, turn.d * Math.PI / 2);
        turn.set.forEach((b) => { b.p = app(m, b.p).map(Math.round); b.m = mul(m, b.m).map(Math.round); });
        turn = null;
        if (!queue.length) { rest = undo.length ? .9 : 2.4; return; }
      }
      if (Math.abs(burst) > .25) return;               // let the pieces come home first
      if ((rest -= dt) > 0) return;
      if (!queue.length) plan();
      const [a, l, d] = queue.shift();
      turn = { a, d, t: 0, set: blocks.filter((b) => b.p[a] === l) };
      rest = .06;
    }
    function draw(ms) {
      const dt = clamp((ms - last) / 1000, 0, .04), t = ms / 1000; last = ms;
      if (!still) {
        advance(dt);
        vel += (-burst * 34 - vel * 7.5) * dt; burst += vel * dt;
        if (!drag) { ry += vy; rx += vx; vy += (.006 - vy) * .03; vx += ((.5 - rx) * .012 - vx) * .06; }
      }
      spread += (clamp(scrollY / 900, 0, 1) * .16 - spread) * .08;
      const rig = mul(rot(0, rx), rot(1, ry)), colors = [theme.accent, theme.blue, theme.green];
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      gl.useProgram(box.p); attrib(gl, box, 'a', geoBuf, 3);
      gl.uniformMatrix3fv(box.u.rig, false, rig); gl.uniform1f(box.u.size, .94); gl.uniform1f(box.u.light, theme.light);
      gl.uniform3fv(box.u.rim, theme.blue);
      const e = turn && (turn.t < .5 ? 4 * turn.t ** 3 : 1 - (-2 * turn.t + 2) ** 3 / 2);
      const tm = turn && rot(turn.a, turn.d * Math.PI / 2 * e);
      for (const b of blocks) {
        const live = turn && turn.set.includes(b), out = 1.03 + spread + Math.sin(t * 1.4) * .015 + burst * b.far * .55;
        let at = b.p.map((v) => v * out), own = b.m;
        if (live) { at = app(tm, at); own = mul(tm, own); }
        if (Math.abs(burst) > .002) own = mul(rot(b.axis, burst * b.spin), own);
        b.hot *= .93;
        gl.uniform3fv(box.u.at, at); gl.uniformMatrix3fv(box.u.own, false, own);
        gl.uniform3fv(box.u.color, colors[b.layer]); gl.uniform1f(box.u.hot, b.hot);
        gl.drawArrays(gl.TRIANGLES, 0, geo.length / 3);
      }
      gl.depthMask(false);
      gl.useProgram(orbit.p); attrib(gl, orbit, 'a', dotBuf, 1);
      rings.forEach(([r, x, z, v], i) => {
        gl.uniformMatrix3fv(orbit.u.tilt, false, mul(rot(0, x + rx * .25), rot(2, z)));
        gl.uniform1f(orbit.u.radius, r + Math.max(0, burst) * .25); gl.uniform1f(orbit.u.px, px);
        gl.uniform1f(orbit.u.head, ((t * v + i * .37) % 1 + 1) % 1); gl.uniform1f(orbit.u.base, theme.light ? .2 : .13);
        gl.uniform3fv(orbit.u.color, colors[i]); gl.drawArrays(gl.POINTS, 0, DOTS);
      });
      gl.depthMask(true);
    }
    stage.prepend(cv);
    function size() {
      px = Math.min(devicePixelRatio || 1, 2);
      const s = Math.round(500 * clamp(stage.clientHeight / 170, .45, 1.2));   // the stage shrinks on short windows
      cv.style.width = cv.style.height = s + 'px'; cv.width = cv.height = s * px; gl.viewport(0, 0, cv.width, cv.height);
    }
    size(); new ResizeObserver(() => { size(); draw(still ? 1000 : last); }).observe(stage);
    stage.addEventListener('pointerdown', (e) => { drag = true; moved = 0; lx = e.clientX; ly = e.clientY; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      vy = dx * .011; vx = dy * .011; ry += vy; rx += vx;
      if (still) draw(1000);
    });
    stage.addEventListener('pointerup', () => { drag = false; if (moved < 6 && !still) vel += 22; });
    stage.addEventListener('pointercancel', () => { drag = false; });
    const api = { pulse(k) { blocks.forEach((b) => { if (b.layer === k % 3) b.hot = 1; }); } };
    if (still) { draw(1000); onTheme.push(() => draw(1000)); return api; }
    let alive = true, seen = true;
    new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; }).observe(stage);   // rest while scrolled away
    cv.addEventListener('webglcontextlost', () => { alive = false; });
    requestAnimationFrame(function loop(ms) { if (!alive) return; if (!document.hidden && seen) draw(ms); requestAnimationFrame(loop); });
    return api;
  }

  const safe = (fn, none) => (el) => { try { return fn(el); } catch (e) { console.warn('3D scene disabled:', e.message); return none; } };
  window.scene3d = { terrain: safe(terrain, false), cube: safe(cube, null) };
})();
