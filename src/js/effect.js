/* Arc Flow Gallery — WebGL image rail whose cards stretch toward the edges, with a circle intro on mount (autoIntro) and continuous auto flow. */
(() => {
    'use strict';
    const defaults = {
        cardWidth:350, cardHeight:375, gap:10, curvature:70, corner:0,
        momentum:60, smoothing:14, dragSpeed:100, wheelSpeed:100,
        autoIntro:true, autoScroll:true, speed:60, direction:'left', clickOpen:true, pauseOnHover:false,
        introDuration:42, introRing:190, introCard:120
    };
    const limits = {
        cardWidth:[160,560], cardHeight:[140,560], gap:[0,80], curvature:[0,200], corner:[0,60],
        momentum:[0,100], smoothing:[4,100], dragSpeed:[30,300], wheelSpeed:[20,300],
        speed:[5,300], introDuration:[35,50], introRing:[60,500], introCard:[30,260]
    };
    const BASE_W = 1200, BASE_H = 800;
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const range = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
    const inOutCubic = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    const outCubic = t => 1 - (1 - t) ** 3;
    const outQuad = t => 1 - (1 - t) * (1 - t);
    const outExpo = t => t >= 1 ? 1 : (1 - 2 ** (-9 * t)) / (1 - 2 ** -9);
    const wrap = (i, n) => (i % n + n) % n;
    const VERTEX = `precision highp float;
attribute vec2 aUv;
uniform vec2 uRes; uniform vec2 uSize; uniform float uCx; uniform float uDy; uniform float uRot; uniform float uScale; uniform float uCurv;
varying vec2 vUv; varying vec2 vLocal;
void main(){
  vec2 p = (aUv - 0.5) * uSize;
  float cs = cos(uRot), sn = sin(uRot);
  vec2 r = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
  float hw = uRes.x * 0.5;
  float x = (uCx + r.x) * uScale;
  float u = x / hw;
  float h = max(0.2, 1.0 + uCurv * u * u);
  float y = r.y * uScale * h + uDy;
  vec2 s = vec2(x + hw, y + uRes.y * 0.5);
  gl_Position = vec4(s.x / uRes.x * 2.0 - 1.0, 1.0 - s.y / uRes.y * 2.0, 0.0, 1.0);
  vUv = aUv; vLocal = p;
}`;
    const FRAGMENT = `precision highp float;
uniform sampler2D uTex; uniform float uHasTex; uniform vec4 uCrop; uniform vec3 uFill; uniform vec2 uSize; uniform float uRadius; uniform float uAlpha; uniform float uPx;
varying vec2 vUv; varying vec2 vLocal;
void main(){
  vec2 q = abs(vLocal) - (uSize * 0.5 - uRadius);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float a = clamp(0.5 - d / uPx, 0.0, 1.0) * uAlpha;
  vec3 c = uFill * (1.08 - 0.22 * vUv.y);
  if (uHasTex > 0.5) c = texture2D(uTex, uCrop.xy + vUv * uCrop.zw).rgb;
  gl_FragColor = vec4(c * a, a);
}`;

    function normalize(source) {
        const config = { ...defaults };
        for (const key of Object.keys(defaults)) {
            if (!(key in source)) continue;
            const value = source[key];
            if (limits[key]) { const n = Number(value); if (Number.isFinite(n)) config[key] = clamp(n,...limits[key]); }
            else if (key === 'direction') config[key] = value === 'right' ? 'right' : 'left';
            else config[key] = Boolean(value);
        }
        return config;
    }

    /* WebGL renderer: one 64-segment strip per card, curvature applied per vertex. */
    function createGL(canvas) {
        const gl = canvas.getContext('webgl',{ antialias:true, premultipliedAlpha:true, alpha:true });
        if (!gl) return null;
        const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s,source); gl.compileShader(s); return s; };
        const program = gl.createProgram();
        const shaders = [shader(gl.VERTEX_SHADER,VERTEX),shader(gl.FRAGMENT_SHADER,FRAGMENT)];
        shaders.forEach(s => gl.attachShader(program,s)); gl.linkProgram(program);
        shaders.forEach(s => { gl.detachShader(program,s); gl.deleteShader(s); });
        if (!gl.getProgramParameter(program,gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
        gl.useProgram(program);
        const verts = [], index = [];
        for (let i = 0; i <= 64; i++) verts.push(i / 64,0,i / 64,1);
        for (let i = 0; i < 64; i++) { const t = i * 2; index.push(t,t + 1,t + 2,t + 1,t + 3,t + 2); }
        const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,vbo); gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
        const ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(index),gl.STATIC_DRAW);
        const aUv = gl.getAttribLocation(program,'aUv'); gl.enableVertexAttribArray(aUv); gl.vertexAttribPointer(aUv,2,gl.FLOAT,false,0,0);
        const u = {};
        ['uRes','uSize','uCx','uDy','uRot','uScale','uCurv','uTex','uHasTex','uCrop','uFill','uRadius','uAlpha','uPx'].forEach(name => u[name] = gl.getUniformLocation(program,name));
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.uniform1i(u.uTex,0); gl.activeTexture(gl.TEXTURE0);
        const textures = new Map();
        return {
            kind:'webgl',
            texture(entry) {
                if (textures.has(entry)) return textures.get(entry);
                const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,tex);
                [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]].forEach(([k,v]) => gl.texParameteri(gl.TEXTURE_2D,k,v));
                try { gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,entry.image); } catch { gl.deleteTexture(tex); textures.set(entry,null); return null; }
                textures.set(entry,tex); return tex;
            },
            resize(w, h) { gl.viewport(0,0,w,h); },
            clear() { gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); },
            frame(W, H, cw, ch, curv, radius) {
                gl.uniform2f(u.uRes,W,H); gl.uniform2f(u.uSize,cw,ch); gl.uniform1f(u.uCurv,curv); gl.uniform1f(u.uRadius,Math.min(radius,cw / 2,ch / 2));
            },
            card(entry, cx, dy, rot, scale, alpha, cw, ch) {
                gl.uniform1f(u.uCx,cx); gl.uniform1f(u.uDy,dy); gl.uniform1f(u.uRot,rot); gl.uniform1f(u.uScale,scale); gl.uniform1f(u.uAlpha,alpha);
                gl.uniform1f(u.uPx,Math.max(.5,1 / Math.max(.05,scale)));
                const tex = entry && entry.ok ? this.texture(entry) : null;
                if (tex) {
                    const box = cw / ch, ratio = entry.w / entry.h; let sx = 1, sy = 1;
                    if (ratio > box) sx = box / ratio; else sy = ratio / box;
                    gl.uniform4f(u.uCrop,(1 - sx) / 2,(1 - sy) / 2,sx,sy); gl.bindTexture(gl.TEXTURE_2D,tex); gl.uniform1f(u.uHasTex,1);
                } else { gl.uniform3f(u.uFill,.54,.54,.54); gl.uniform1f(u.uHasTex,0); }
                gl.drawElements(gl.TRIANGLES,384,gl.UNSIGNED_SHORT,0);
            },
            destroy() {
                textures.forEach(tex => tex && gl.deleteTexture(tex)); textures.clear();
                gl.deleteBuffer(vbo); gl.deleteBuffer(ibo); gl.deleteProgram(program);
            },
            gl
        };
    }

    /* Canvas 2D fallback: the same geometry drawn as thin vertical slices. */
    function create2D(canvas) {
        const ctx = canvas.getContext('2d'); if (!ctx) return null;
        let W = 1, H = 1, CW = 1, CH = 1, CURV = 0, RADIUS = 0, ratio = 1;
        return {
            kind:'canvas2d',
            resize(w, h, dpr) { ratio = dpr; },
            clear() { ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,canvas.width,canvas.height); },
            frame(w, h, cw, ch, curv, radius) { W = w; H = h; CW = cw; CH = ch; CURV = curv; RADIUS = Math.min(radius,cw / 2,ch / 2); },
            card(entry, cx, dy, rot, scale, alpha) {
                ctx.globalAlpha = alpha;
                const hw = W / 2, img = entry && entry.ok ? entry.image : null;
                let sx = 0, sy = 0, sw = 1, sh = 1;
                if (img) {
                    const box = CW / CH, r = entry.w / entry.h; sw = entry.w; sh = entry.h;
                    if (r > box) { sw = entry.h * box; sx = (entry.w - sw) / 2; } else { sh = entry.w / box; sy = (entry.h - sh) / 2; }
                }
                const cy = H / 2 + dy;
                if (!CURV || rot) {
                    ctx.setTransform(ratio,0,0,ratio,0,0); ctx.translate(hw + cx * scale,H / 2 + dy); ctx.rotate(rot); ctx.scale(scale,scale);
                    ctx.save(); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-CW / 2,-CH / 2,CW,CH,RADIUS) : ctx.rect(-CW / 2,-CH / 2,CW,CH); ctx.clip();
                    if (img) ctx.drawImage(img,sx,sy,sw,sh,-CW / 2,-CH / 2,CW,CH);
                    else {
                        const fill = ctx.createLinearGradient(0,-CH / 2,0,CH / 2);
                        fill.addColorStop(0,'#959595'); fill.addColorStop(1,'#767676');
                        ctx.fillStyle = fill; ctx.fillRect(-CW / 2,-CH / 2,CW,CH);
                    }
                    ctx.restore(); return;
                }
                ctx.setTransform(ratio,0,0,ratio,0,0);
                if (!img) {
                    const fill = ctx.createLinearGradient(0,cy - CH * scale / 2,0,cy + CH * scale / 2);
                    fill.addColorStop(0,'#959595'); fill.addColorStop(1,'#767676'); ctx.fillStyle = fill;
                }
                const strips = 48;
                const xAt = i => -CW / 2 + CW * i / strips;
                const curvedPoint = (localX, side) => {
                    const x = (cx + localX) * scale, u = x / hw;
                    const dx = Math.max(0,Math.abs(localX) - (CW / 2 - RADIUS));
                    const edge = CH / 2 - RADIUS + Math.sqrt(Math.max(0,RADIUS ** 2 - dx ** 2));
                    return [x + hw,cy + side * edge * scale * Math.max(.2,1 + CURV * u * u)];
                };
                ctx.save(); ctx.beginPath(); ctx.moveTo(...curvedPoint(xAt(0),-1));
                for (let i = 1; i <= strips; i++) ctx.lineTo(...curvedPoint(xAt(i),-1));
                for (let i = strips; i >= 0; i--) ctx.lineTo(...curvedPoint(xAt(i),1));
                ctx.closePath(); ctx.clip();
                for (let i = 0; i < strips; i++) {
                    const a = xAt(i), b = xAt(i + 1);
                    const x0 = (cx + a) * scale, x1 = (cx + b) * scale, u = (x0 + x1) / 2 / hw;
                    if (x1 + hw < 0 || x0 + hw > W) continue;
                    const h = CH * scale * Math.max(.2,1 + CURV * u * u);
                    if (img) ctx.drawImage(img,sx + sw * i / strips,sy,sw / strips,sh,x0 + hw,H / 2 + dy - h / 2,x1 - x0 + .6,h);
                    else ctx.fillRect(x0 + hw,cy - h / 2,x1 - x0 + .6,h);
                }
                ctx.restore();
            },
            destroy() {}
        };
    }

    function mount(root, options = {}, items = []) {
        root.libraryComponent?.destroy();
        let config = normalize(options);
        const doc = root.ownerDocument, win = doc.defaultView, cleanups = [];
        const media = win.matchMedia('(prefers-reduced-motion: reduce)');
        const listen = (node, name, fn, opts) => { node.addEventListener(name,fn,opts); cleanups.push(() => node.removeEventListener(name,fn,opts)); };
        const list = items.filter(item => item && item.src).map(item => ({ src:item.src, alt:item.alt || '' }));
        root.replaceChildren(); root.classList.add('library-arc-flow');
        root.tabIndex = 0; root.setAttribute('role','region'); root.setAttribute('aria-roledescription','图片画廊');
        root.setAttribute('aria-label','弧流画廊，横向拖拽或滚轮浏览，左右方向键切换，Enter 放大中间图片');
        const veil = doc.createElement('div'); veil.className = 'arc-flow-veil'; veil.setAttribute('aria-hidden','true');
        const sr = doc.createElement('ul'); sr.className = 'arc-flow-list';
        list.forEach((item, i) => { const li = doc.createElement('li'); li.textContent = item.alt || '图片 ' + (i + 1); sr.append(li); });
        let canvas = doc.createElement('canvas'); canvas.className = 'arc-flow-canvas'; canvas.setAttribute('aria-hidden','true');
        root.append(veil,canvas,sr);
        let renderer = createGL(canvas);
        if (!renderer) { canvas.remove(); canvas = doc.createElement('canvas'); canvas.className = 'arc-flow-canvas'; canvas.setAttribute('aria-hidden','true'); root.insertBefore(canvas,sr); renderer = create2D(canvas); }
        root.dataset.renderer = renderer ? renderer.kind : 'none';

        /* Image cache */
        const cache = new Map();
        const entry = src => {
            if (cache.has(src)) return cache.get(src);
            const record = { image:new Image(), w:1, h:1, ok:false, done:false };
            cache.set(src,record);
            record.image.decoding = 'async';
            record.image.onload = () => { record.w = record.image.naturalWidth || 1; record.h = record.image.naturalHeight || 1; record.ok = record.done = true; if (!destroyed) request(); };
            record.image.onerror = () => { record.done = true; };
            record.image.src = src; return record;
        };
        list.forEach(item => entry(item.src));

        const s = {
            W:1, H:1, dpr:1, scale:1, scroll:0, target:0, tv:0, dragging:false, pid:-1, lastX:0, downX:0, downY:0, moved:0, samples:[],
            pointerIn:false, mouse:null, hovering:false, intro:null, popup:null, last:0
        };
        let frame = 0, running = false, destroyed = false, visible = !doc.hidden, focused = true, onscreen = true, suspended = false;
        const reduced = () => media.matches;
        const metrics = () => {
            const k = s.scale, cw = config.cardWidth * k, ch = config.cardHeight * k;
            return { cw, ch, gap:config.gap * k, pitch:cw + config.gap * k, curv:config.curvature / 100, radius:config.corner * k };
        };
        s.scroll = s.target = metrics().pitch / 2;

        function resize() {
            const rect = root.getBoundingClientRect();
            const prev = metrics().pitch;
            s.W = Math.max(1,rect.width); s.H = Math.max(1,rect.height); s.dpr = Math.min(2,win.devicePixelRatio || 1);
            s.scale = clamp(Math.min(s.W / BASE_W,s.H / BASE_H),.2,2);
            const next = metrics().pitch; if (prev > 0 && next !== prev) { s.scroll *= next / prev; s.target *= next / prev; }
            canvas.width = Math.round(s.W * s.dpr); canvas.height = Math.round(s.H * s.dpr);
            renderer?.resize(canvas.width,canvas.height,s.dpr);
        }
        resize();

        const bandHit = (x, y) => {
            if (!list.length) return false;
            const { ch, curv } = metrics(), u = (x - s.W / 2) / (s.W / 2);
            return Math.abs(y - s.H / 2) <= ch * Math.max(.2,1 + curv * u * u) / 2;
        };
        const cardAt = (x, y) => {
            if (!list.length) return null;
            const { cw, ch, pitch, curv, radius } = metrics(), hw = s.W / 2, u = (x - hw) / hw;
            const h = Math.max(.2,1 + curv * u * u), dy = y - s.H / 2, along = x - hw + s.scroll, j = Math.round(along / pitch);
            const localX = Math.abs(along - j * pitch), localY = Math.abs(dy / h);
            if (localX > cw / 2 || localY > ch / 2) return null;
            const corner = Math.min(radius,cw / 2,ch / 2);
            const dx = Math.max(0,localX - cw / 2 + corner), edgeY = Math.max(0,localY - ch / 2 + corner);
            return dx ** 2 + edgeY ** 2 <= corner ** 2 ? j : null;
        };
        const local = event => { const r = root.getBoundingClientRect(); return { x:event.clientX - r.left, y:event.clientY - r.top }; };
        function syncHover() {
            const previous = s.hovering;
            s.hovering = false;
            if (config.pauseOnHover && s.mouse) {
                const { x, y } = local(s.mouse);
                s.hovering = x >= 0 && x < s.W && y >= 0 && y < s.H && cardAt(x,y) !== null;
            }
            return previous !== s.hovering;
        }
        const cardBox = j => {
            const { cw, ch, pitch, curv } = metrics(), hw = s.W / 2, cx = j * pitch - s.scroll;
            const pts = [-1,1].flatMap(sx => [-1,1].map(sy => { const x = cx + sx * cw / 2, u = x / hw; return { x:x + hw, y:s.H / 2 + sy * ch / 2 * Math.max(.2,1 + curv * u * u) }; }));
            const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
            return { left:Math.min(...xs), top:Math.min(...ys), width:Math.max(...xs) - Math.min(...xs), height:Math.max(...ys) - Math.min(...ys) };
        };

        function drawRail() {
            if (!renderer) return;
            renderer.clear(); if (!list.length) return;
            const m = metrics(); renderer.frame(s.W,s.H,m.cw,m.ch,m.curv,m.radius);
            const span = s.W / 2 * 1.25 + m.cw, from = Math.floor((s.scroll - span) / m.pitch), to = Math.ceil((s.scroll + span) / m.pitch);
            for (let j = from; j <= to; j++) renderer.card(entry(list[wrap(j,list.length)].src),j * m.pitch - s.scroll,0,0,1,1,m.cw,m.ch);
        }
        const introSetup = () => {
            const m = metrics(), ringSize = config.introRing * s.scale;
            const R = Math.min(ringSize,Math.min(s.W,s.H) * .34), k = R / ringSize;
            return { N:Math.min(12,list.length), R, sRing:config.introCard * s.scale * k / m.cw, duration:config.introDuration / 10 };
        };
        function drawIntro(p) {
            renderer.clear(); if (!list.length) return;
            const m = metrics(), { N, R, sRing } = introSetup(), half = Math.floor(N / 2), mid = (N - 1) / 2;
            veil.style.opacity = String(1 - range(p,.8,.9));
            const spin = 600 * Math.PI / 180 * outQuad(range(p,0,.46)), gather = inOutCubic(range(p,.47,.62)), tight = inOutCubic(range(p,.6,.71)), open = range(p,.71,1);
            const fin = sRing * .92;
            if (open <= 0) {
                renderer.frame(s.W,s.H,m.cw,m.ch,0,m.radius);
                const base = sRing + (fin - sRing) * gather;
                for (let i = 0; i < N; i++) {
                    const start = .02 + i * .12 / N, appear = outCubic(range(p,start,start + .05));
                    const angle = -Math.PI / 2 + i * Math.PI * 2 / N + spin, radius = R * (1 - gather), stack = gather * (1 - tight * .45);
                    const x = Math.cos(angle) * radius + (i - mid) * 2.2 * stack, y = Math.sin(angle) * radius + (i - mid) * 1.4 * stack;
                    const rot = Math.sin(i * 2.3 + .7) * .2 * Math.sin(Math.PI * gather) * (1 - tight), sc = base * (.9 + .1 * appear);
                    renderer.card(entry(list[wrap(i - half,list.length)].src),x / sc,y,rot,sc,appear,m.cw,m.ch);
                }
                return;
            }
            const e = outExpo(open), sc = fin * (1 / fin) ** e, spread = outCubic(range(open,0,.42)), shift = m.pitch / 2 * e;
            s.scroll = s.target = shift;
            renderer.frame(s.W,s.H,m.cw,m.ch,m.curv,m.radius);
            const reach = Math.min(40,Math.ceil((s.W / 2 / sc + m.pitch) / (m.pitch * Math.max(spread,.02))) + 1), rest = 1 - spread;
            for (let j = -reach; j <= reach; j++) {
                if (j >= -half && j < N - half) continue;
                const a = range(spread,.35,.85); if (a > 0) renderer.card(entry(list[wrap(j,list.length)].src),j * m.pitch * spread - shift,0,0,sc,a,m.cw,m.ch);
            }
            for (let i = 0; i < N; i++) {
                const j = i - half, dx = (i - mid) * 2.2 * .55 * rest, dy = (i - mid) * 1.4 * .55 * rest;
                renderer.card(entry(list[wrap(j,list.length)].src),j * m.pitch * spread - shift + dx / sc,dy,0,sc,1,m.cw,m.ch);
            }
        }
        function finishIntro() {
            s.intro = null; veil.style.opacity = '0'; root.removeAttribute('data-intro');
            s.scroll = s.target = metrics().pitch / 2;
        }

        const active = () => !destroyed && visible && focused && onscreen && !suspended && renderer;
        const autoFlow = () => list.length > 0 && config.autoScroll && !reduced() && !s.dragging && !s.popup && !s.intro && !(config.pauseOnHover && s.hovering);
        function tick(time) {
            frame = 0;
            if (!active()) { running = false; s.last = 0; paint(); return; }
            const dt = s.last ? Math.min(40,time - s.last) : 16.67; s.last = time;
            const n = dt / 16.67;
            if (s.intro) {
                if (!s.intro.ready) {
                    s.intro.wait += dt;
                    const ready = list.slice(0,introSetup().N).every(item => entry(item.src).done);
                    if (ready || s.intro.wait > 1500) s.intro.ready = true;
                }
                if (s.intro.ready) s.intro.p += dt / (introSetup().duration * 1000);
                if (s.intro.p >= 1) { finishIntro(); drawRail(); }
                else { drawIntro(s.intro.p); paint(); frame = win.requestAnimationFrame(tick); return; }
            }
            const decay = reduced() ? 0 : .88 + config.momentum / 100 * .1;
            if (!s.dragging) { s.target += s.tv * n; s.tv *= decay ** n; if (Math.abs(s.tv) < .01) s.tv = 0; }
            syncHover();
            if (autoFlow()) {
                const flow = config.speed * s.scale * (config.direction === 'right' ? -1 : 1) * dt / 1000;
                s.target += flow;
                s.scroll += flow;
            }
            const ease = reduced() ? 1 : clamp(config.smoothing / 100,.04,1);
            s.scroll += (s.target - s.scroll) * (1 - (1 - ease) ** n);
            if (Math.abs(s.target - s.scroll) < .02) s.scroll = s.target;
            syncHover();
            drawRail();
            if (s.tv === 0 && s.scroll === s.target && !autoFlow()) { running = false; s.last = 0; }
            else frame = win.requestAnimationFrame(tick);
            paint();
        }
        function request() {
            if (running || !active()) return;
            running = true; s.last = 0; frame = win.requestAnimationFrame(tick);
        }
        function halt() { win.cancelAnimationFrame(frame); frame = 0; running = false; s.last = 0; }
        function paint() {
            root.dataset.scroll = s.scroll.toFixed(2);
            root.dataset.moving = String(running);
            root.toggleAttribute('data-dragging',s.dragging);
        }

        function activateCard(j) {
            if (!list.length) return;
            const item = list[wrap(j,list.length)];
            const event = new win.CustomEvent('arc-flow-activate', { cancelable:true, detail:item });
            if (root.dispatchEvent(event)) openPopup(j);
        }

        /* Popup: FLIP from the curved card bounds to a centered frame. */
        function openPopup(j) {
            if (!list.length || s.popup || s.intro) return;
            const item = list[wrap(j,list.length)], rec = entry(item.src), dur = reduced() ? 0 : 520, curve = 'cubic-bezier(0.22, 1, 0.36, 1)';
            s.tv = 0; s.target = s.scroll;
            const layer = doc.createElement('div'); layer.className = 'arc-flow-popup'; layer.setAttribute('role','dialog'); layer.setAttribute('aria-modal','true'); layer.setAttribute('aria-label',item.alt || '图片');
            const back = doc.createElement('div'); back.className = 'arc-flow-backdrop'; back.style.transition = `opacity ${dur * .8}ms ease`;
            const ratio = rec.ok ? rec.w / rec.h : config.cardWidth / config.cardHeight;
            let w = s.W * .8, h = w / ratio; const maxH = s.H * .74; if (h > maxH) { h = maxH; w = h * ratio; }
            const left = (s.W - w) / 2, top = (s.H - h) / 2;
            const box = doc.createElement('div'); box.className = 'arc-flow-frame';
            Object.assign(box.style,{ left:left + 'px', top:top + 'px', width:w + 'px', height:h + 'px', borderRadius:config.corner * s.scale + 'px' });
            const img = doc.createElement('img'); img.src = item.src; img.alt = item.alt; img.draggable = false; box.append(img);
            const close = doc.createElement('button'); close.type = 'button'; close.className = 'arc-flow-close'; close.setAttribute('aria-label','关闭');
            const icon = doc.createElement('span'); icon.className = 'arc-flow-close-icon'; icon.setAttribute('aria-hidden','true'); close.append(icon);
            close.style.transition = `opacity ${dur * .6}ms ease ${dur * .3}ms, transform ${dur}ms ${curve} ${dur * .3}ms`;
            layer.append(back,box,close); root.append(layer);
            const from = cardBox(j);
            if (dur) {
                box.style.transition = 'none';
                box.style.transform = `translate(${from.left - left}px, ${from.top - top}px) scale(${from.width / w}, ${from.height / h})`;
                void box.offsetWidth;
                box.style.transition = `transform ${dur}ms ${curve}, opacity ${dur * .6}ms ease`;
            }
            const state = { layer, back, box, close, j, closing:false, left, top, w, h, timer:0, raf:0 };
            state.raf = win.requestAnimationFrame(() => { box.style.transform = 'none'; layer.dataset.open = ''; });
            const stop = event => event.stopPropagation();
            ['wheel','pointerdown','pointermove','pointerup'].forEach(name => layer.addEventListener(name,stop));
            layer.addEventListener('keydown',event => {
                event.stopPropagation();
                if (event.key === 'Escape') { event.preventDefault(); closePopup(); }
                else if (event.key === 'Tab') { event.preventDefault(); close.focus({ preventScroll:true }); }
            });
            [back,box,close].forEach(node => node.addEventListener('click',() => closePopup()));
            s.popup = state; root.dataset.popup = String(wrap(j,list.length));
            try { close.focus({ preventScroll:true }); } catch {}
            paint();
        }
        function closePopup(immediate = false) {
            const p = s.popup; if (!p || p.closing) return;
            p.closing = true; win.cancelAnimationFrame(p.raf);
            const dur = immediate || reduced() ? 0 : 420, to = cardBox(p.j), inView = to.left + to.width > 0 && to.left < s.W;
            p.box.style.transition = dur ? `transform ${dur}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${dur}ms ease` : 'none';
            p.back.style.transition = dur ? `opacity ${dur}ms ease` : 'none';
            delete p.layer.dataset.open;
            if (dur && inView) p.box.style.transform = `translate(${to.left - p.left}px, ${to.top - p.top}px) scale(${to.width / p.w}, ${to.height / p.h})`;
            else if (dur) { p.box.style.opacity = '0'; p.box.style.transform = 'scale(0.96)'; }
            const returnFocus = !immediate || p.layer.contains(doc.activeElement);
            const done = () => {
                p.layer.remove(); if (s.popup === p) s.popup = null; root.removeAttribute('data-popup');
                if (!destroyed && returnFocus) { try { root.focus({ preventScroll:true }); } catch {} }
                if (!immediate) request();
            };
            if (dur) p.timer = win.setTimeout(done,dur + 30); else done();
        }

        /* Input */
        const endDrag = () => {
            if (!s.dragging) return;
            const id = s.pid; s.dragging = false; s.pid = -1;
            try { if (root.hasPointerCapture(id)) root.releasePointerCapture(id); } catch {}
        };
        const cancelMovement = () => { endDrag(); s.tv = 0; s.target = s.scroll; };
        const pauseMotion = () => { cancelMovement(); halt(); paint(); };
        const trackMouse = event => {
            if (event.pointerType !== 'mouse') return;
            s.mouse = { clientX:event.clientX, clientY:event.clientY };
            if (syncHover()) request();
        };
        listen(root,'pointerenter',trackMouse);
        listen(root,'pointerdown',event => {
            if (s.intro || s.popup || s.dragging || (event.button !== undefined && event.button !== 0)) return;
            const p = local(event); if (!bandHit(p.x,p.y)) return;
            Object.assign(s,{ dragging:true, pid:event.pointerId, lastX:event.clientX, downX:event.clientX, downY:event.clientY, moved:0, tv:0, samples:[{ x:event.clientX, t:performance.now() }] });
            try { root.setPointerCapture(event.pointerId); } catch {}
            paint(); request();
        });
        listen(root,'pointermove',event => {
            trackMouse(event);
            const p = local(event);
            s.pointerIn = bandHit(p.x,p.y);
            if (!s.dragging) { root.style.cursor = s.pointerIn && !s.intro ? 'grab' : ''; return; }
            if (event.pointerId !== s.pid) return;
            const now = performance.now(), speed = config.dragSpeed / 100;
            s.target -= (event.clientX - s.lastX) * speed; s.lastX = event.clientX;
            s.samples.push({ x:event.clientX, t:now });
            while (s.samples.length > 1 && now - s.samples[0].t > 100) s.samples.shift();
            s.moved = Math.max(s.moved,Math.hypot(event.clientX - s.downX,event.clientY - s.downY));
            request();
        });
        const release = event => {
            if (!s.dragging || event.pointerId !== s.pid) return;
            const cancelled = event.type === 'pointercancel';
            endDrag();
            const now = performance.now(), a = s.samples.find(sample => now - sample.t <= 100), b = s.samples.at(-1);
            let v = 0; if (a && b && b.t > a.t) v = (b.x - a.x) / (b.t - a.t);
            s.tv = cancelled || reduced() ? 0 : clamp(-v * 16.67 * config.dragSpeed / 100,-90,90);
            if (cancelled) s.target = s.scroll;
            if (!cancelled && s.moved < 6) {
                s.tv = 0;
                const p = local(event), j = cardAt(p.x,p.y);
                if (j !== null && config.clickOpen) activateCard(j);
            }
            paint(); request();
        };
        listen(root,'pointerup',release); listen(root,'pointercancel',release);
        listen(root,'lostpointercapture',event => { if (s.dragging && event.pointerId === s.pid) { cancelMovement(); paint(); request(); } });
        listen(root,'pointerleave',event => {
            s.pointerIn = false; if (!s.dragging) root.style.cursor = '';
            if (event.pointerType === 'mouse') {
                s.mouse = null;
                if (syncHover()) request();
            }
        });
        listen(root,'wheel',event => {
            if (s.intro || s.popup || event.ctrlKey) return;
            const p = local(event); if (!bandHit(p.x,p.y)) return;
            const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? s.W : 1;
            const dx = event.deltaX * unit, dy = event.deltaY * unit, delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
            if (!delta) return;
            event.preventDefault(); s.tv = 0; s.target += clamp(delta,-240,240) * config.wheelSpeed / 100; request();
        },{ passive:false });
        listen(root,'keydown',event => {
            if (s.intro || s.popup || event.target !== root) return;
            const { pitch } = metrics();
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault(); s.tv = 0;
                s.target = (Math.round((s.target - pitch / 2) / pitch) + (event.key === 'ArrowRight' ? 1 : -1)) * pitch + pitch / 2; request();
            } else if (event.key === 'Home') { event.preventDefault(); s.tv = 0; s.target = pitch / 2; request(); }
            else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activateCard(Math.round(s.scroll / pitch)); }
            else if (event.key === 'Escape') { s.tv = 0; s.target = s.scroll; request(); }
        });
        listen(win,'blur',() => { focused = false; pauseMotion(); });
        listen(win,'focus',() => { focused = true; request(); });
        listen(win,'scroll',() => { if (syncHover()) request(); },{ passive:true });
        listen(doc,'visibilitychange',() => { visible = !doc.hidden; if (!visible) pauseMotion(); else request(); });
        const onMotion = () => { if (reduced() && s.intro) { finishIntro(); } request(); };
        media.addEventListener ? listen(media,'change',onMotion) : (media.addListener(onMotion),cleanups.push(() => media.removeListener(onMotion)));
        let ro = null, io = null;
        if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => { resize(); if (s.popup) closePopup(true); request(); }); ro.observe(root); }
        if (typeof IntersectionObserver !== 'undefined') { io = new IntersectionObserver(entries => { onscreen = entries[0]?.isIntersecting ?? true; onscreen ? request() : pauseMotion(); }); io.observe(root); }
        if (renderer?.kind === 'webgl') {
            listen(canvas,'webglcontextlost',event => {
                event.preventDefault(); halt(); renderer.destroy(); renderer = null;
                const next = doc.createElement('canvas'); next.className = 'arc-flow-canvas'; next.setAttribute('aria-hidden','true');
                canvas.replaceWith(next); canvas = next; renderer = create2D(canvas); root.dataset.renderer = renderer ? renderer.kind : 'none';
                resize(); request();
            });
        }

        const api = {
            update(next = {}) {
                const prevPitch = metrics().pitch;
                config = normalize({ ...config, ...next });
                const pitch = metrics().pitch; if (pitch !== prevPitch && prevPitch > 0) { s.scroll *= pitch / prevPitch; s.target *= pitch / prevPitch; }
                if (s.popup) closePopup(true);
                request();
            },
            playIntro() {
                if (!list.length || !renderer) return false;
                if (s.popup) closePopup(true);
                endDrag(); s.tv = 0;
                if (reduced()) { s.scroll = s.target = metrics().pitch / 2; request(); return false; }
                s.intro = { p:0, wait:0, ready:false }; root.dataset.intro = ''; veil.style.opacity = '1';
                suspended = false; halt(); request(); return true;
            },
            reset() {
                if (s.popup) closePopup(true);
                if (s.intro) finishIntro();
                endDrag(); s.tv = 0; s.scroll = s.target = metrics().pitch / 2; halt(); drawRail(); paint();
            },
            settle() {
                suspended = true; endDrag(); s.tv = 0; s.target = s.scroll;
                if (s.popup) closePopup(true);
                if (s.intro) { finishIntro(); drawRail(); }
                halt(); paint();
            },
            resume() { if (destroyed) return; suspended = false; request(); },
            getConfig() { return { ...config }; },
            inspect() {
                return { scroll:s.scroll, target:s.target, velocity:s.tv, dragging:s.dragging, hovering:s.hovering, moving:running, intro:s.intro ? s.intro.p : null,
                    popup:s.popup ? wrap(s.popup.j,list.length) : null, renderer:renderer ? renderer.kind : 'none', scale:s.scale, pitch:metrics().pitch, autoScroll:config.autoScroll,
                    loaded:[...cache.values()].filter(record => record.ok).length, reducedMotion:reduced(), disposed:destroyed };
            },
            destroy() {
                if (destroyed) return; destroyed = true; halt();
                if (s.popup) { win.clearTimeout(s.popup.timer); win.cancelAnimationFrame(s.popup.raf); s.popup.layer.remove(); s.popup = null; }
                ro?.disconnect(); io?.disconnect(); cleanups.splice(0).forEach(fn => fn());
                renderer?.destroy(); renderer = null;
                cache.forEach(({image}) => { image.onload = image.onerror = null; }); cache.clear();
                root.replaceChildren(); ['scroll','moving','renderer','intro','popup'].forEach(key => delete root.dataset[key]);
                root.removeAttribute('data-dragging'); root.style.cursor = '';
                if (root.libraryComponent === api) delete root.libraryComponent;
            }
        };
        root.libraryComponent = api;
        drawRail(); paint();
        if (config.autoIntro) api.playIntro();
        else request();
        return api;
    }
    window.LibraryArcFlow = { defaults:{ ...defaults }, limits, mount };
})();
