/* Home page background: tiny pixel-art heads that rain straight down from the top, swayed
   a little to either side by gusts. The panels and the footer are obstacles: a head that hits
   one either bursts into loose beard hairs or stays on the edge, rolling along the top to
   the nearer corner or sliding down the side it hit, and drops off at the end. The space
   below every panel gets only those few heads. Each head wears a random beard stage. It rains for everyone, also with prefers-reduced-motion set (Sebastian's
   decision, 2026-11-15: the head is the point of the page). */
(() => {
    const BEARDS = [3, 5, 8];
    const TURNS = 9;
    const OBSTACLES = ".home .panel, .site-footer";
    // Depth layers, far to near: head width in px, speed factor, opacity, share of all heads.
    const LAYERS = [
        { head: 19, speed: 0.6, alpha: 0.55, share: 0.3 },
        { head: 30, speed: 0.8, alpha: 0.85, share: 0.45 },
        { head: 44, speed: 1.1, alpha: 1, share: 0.25 },
    ];
    const FALL = 143;
    const ROLL_CHANCE = 0.25; // share of the heads landing on a top edge that roll instead of burst
    const SLIDE_CHANCE = 0.5; // share of the heads hitting a side edge that slide down it
    const HAIR = ["#3b2219", "#5a3324", "#7a4a35", "#9a6247"];
    // Source frames are 512px wide; the head takes 50.8% of that and its centre sits at
    // 50% / 35.1% of the width.
    const SRC_WIDTH = 512;
    const HEAD_SHARE = 0.508;
    const CENTRE_Y = 0.351;

    const host = document.querySelector("[data-rain]");
    if (!host) return;
    const canvas = document.createElement("canvas");
    canvas.className = "rain__canvas";
    host.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const version = new URL(document.currentScript.src).search;
    const images = [];
    for (const i of BEARDS) {
        const img = new Image();
        img.src = `/static/images/bartmann/beard-${i}.png${version}`;
        images.push(img);
    }

    let width = 0;
    let height = 0;
    let dpr = 1;
    let sprites = [];
    let motion;
    const drone = { x: 0, y: 0, vx: 0, vy: 0, yaw: 0, bank: 0, size: 0 };
    const intro = document.querySelector(".home-intro");
    const header = document.querySelector(".site-header");
    let rects = [];
    let time = 0;
    let wind = 0; // px per second to the left; negative blows to the right
    let last = null;
    const heads = [];
    const hairs = [];

    // Shrinks a frame so its head is `head` CSS px wide. Halving in steps keeps the face
    // readable where a single large downscale would alias.
    const shrink = (img, head) => {
        const scale = (head * dpr) / (SRC_WIDTH * HEAD_SHARE);
        let source = img;
        let w = img.width;
        let h = img.height;
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        while (w / 2 > targetW) {
            const half = document.createElement("canvas");
            half.width = Math.ceil(w / 2);
            half.height = Math.ceil(h / 2);
            half.getContext("2d").drawImage(source, 0, 0, half.width, half.height);
            source = half;
            w = half.width;
            h = half.height;
        }
        const out = document.createElement("canvas");
        out.width = targetW;
        out.height = targetH;
        const c = out.getContext("2d");
        c.imageSmoothingQuality = "high";
        c.drawImage(source, 0, 0, targetW, targetH);
        const cssW = targetW / dpr;
        return { canvas: out, w: cssW, h: targetH / dpr, ax: cssW / 2, ay: cssW * CENTRE_Y };
    };

    const readObstacles = () => {
        rects = [];
        for (const el of document.querySelectorAll(OBSTACLES)) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && r.bottom > -100 && r.top < height + 100) {
                rects.push({ el, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
            }
        }
    };

    const spawn = (h) => {
        const margin = 48;
        const layer = LAYERS[h.layer];
        h.state = "rain";
        h.frame = Math.floor(Math.random() * images.length);
        h.alpha = 1;
        h.on = null;
        h.angle = 0;
        h.vx = -wind * layer.speed * h.pace;
        h.vy = FALL * layer.speed * h.pace;
        // Heads enter through the top and the windward side in proportion to the rain crossing each.
        const top = width * h.vy;
        const side = height * Math.abs(h.vx);
        if (Math.random() < top / (top + side)) {
            h.x = -margin + Math.random() * (width + 2 * margin);
            h.y = -margin;
        } else {
            h.x = h.vx < 0 ? width + margin : -margin;
            h.y = Math.random() * height;
        }
    };

    const resize = () => {
        width = host.clientWidth; // the viewport without a scrollbar
        height = host.clientHeight;
        const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
        if (nextDpr !== dpr || sprites.length === 0) {
            dpr = nextDpr;
            sprites = LAYERS.map(() => images.map(() => []));
            images.forEach((img, i) => {
                for (let turn = 0; turn < TURNS; turn++) {
                    const view = window.turnBeard(img, 1.5 * (turn / (TURNS - 1) - 0.5));
                    LAYERS.forEach((layer, l) => sprites[l][i].push(shrink(view, layer.head)));
                }
            });
        }
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        // More heads on larger screens. Sorted far to near, so near heads are drawn on top.
        const count = Math.min(100, Math.max(14, Math.round((width * height) / 22000)));
        while (heads.length > count) heads.splice(Math.floor(Math.random() * heads.length), 1);
        while (heads.length < count) {
            const pick = Math.random();
            const layer = pick < LAYERS[0].share ? 0 : pick < LAYERS[0].share + LAYERS[1].share ? 1 : 2;
            const h = {
                layer,
                pace: 0.85 + Math.random() * 0.3,
                phase: Math.random() * Math.PI * 2,
                angle: 0,
                spin: 0,
                life: 0,
                side: 1,
            };
            spawn(h);
            heads.push(h);
        }
        heads.sort((a, b) => a.layer - b.layer);
    };

    // Loose hairs fly off where a head hit an edge; more of them the longer the beard.
    const shed = (h, nx, ny) => {
        const count = Math.min(2 + Math.round(BEARDS[h.frame] / 2), 120 - hairs.length);
        for (let i = 0; i < count; i++) {
            hairs.push({
                x: h.x,
                y: h.y,
                vx: nx * 70 - 60 + Math.random() * 120,
                vy: ny * 70 - 30 - Math.random() * 90,
                life: 0.35 + Math.random() * 0.3,
                size: LAYERS[h.layer].head / 12,
                alpha: LAYERS[h.layer].alpha,
                color: HAIR[Math.floor(Math.random() * HAIR.length)],
            });
        }
    };

    // The head bounces off the edge it hit, spins and fades.
    const burst = (h, nx, ny) => {
        shed(h, nx, ny);
        h.state = "burst";
        h.life = 0.45;
        h.spin = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 6);
        if (ny) {
            h.vx *= 0.45;
            h.vy = -Math.abs(h.vy) * 0.35 - 50;
        } else {
            h.vx = nx * (Math.abs(h.vx) * 0.4 + 30);
            h.vy *= 0.4;
        }
    };

    // A head leaves the edge it was on; the wind picks it up again.
    const release = (h, vx, vy, spin) => {
        h.state = "fall";
        h.life = 0.9;
        h.vx = vx;
        h.vy = vy;
        h.spin = spin;
        h.angle = Math.atan2(Math.sin(h.angle), Math.cos(h.angle));
    };

    // Moves a raining or falling head and resolves a hit on a top or side edge.
    const travel = (h, dt) => {
        const pad = LAYERS[h.layer].head * 0.42;
        const nx = h.x + h.vx * dt;
        const ny = h.y + h.vy * dt;
        for (const r of rects) {
            if (nx < r.left - pad || nx > r.right + pad || ny < r.top - pad || ny > r.bottom + pad) continue;
            if (h.y <= r.top - pad) {
                h.x = nx;
                h.y = r.top - pad;
                if (Math.random() < ROLL_CHANCE) {
                    h.state = "roll";
                    h.on = r.el;
                    h.life = 1.5 + Math.random() * 2;
                    const toLeft = nx - r.left < r.right - nx;
                    h.vx = (toLeft ? -1 : 1) * (80 + Math.random() * 40) * LAYERS[h.layer].speed;
                } else {
                    burst(h, 0, -1);
                }
            } else if (h.x >= r.right + pad || h.x <= r.left - pad) {
                h.side = h.x >= r.right + pad ? 1 : -1;
                h.x = h.side > 0 ? r.right + pad : r.left - pad;
                h.y = ny;
                if (Math.random() < SLIDE_CHANCE) {
                    h.state = "slide";
                    h.on = r.el;
                    h.vy = (90 + Math.random() * 40) * LAYERS[h.layer].speed;
                } else {
                    burst(h, h.side, 0);
                }
            } else {
                spawn(h); // the page scrolled or changed and a panel now covers this head
            }
            return;
        }
        h.x = nx;
        h.y = ny;
    };

    // Cruise the open sky, then dive around the left edge and hover under the intro.
    // Anchor the flight path to the actual page so it scrolls with the cards.
    const fly = (dt) => {
        const card = intro.getBoundingClientRect();
        const sky = (header.getBoundingClientRect().bottom + card.top) / 2;
        const size = Math.min(112, width * 0.22);
        const left = Math.max(size * 0.58, card.left / 2);
        const floor = Math.min(height, rects.find(r => r.el.matches("footer"))?.top ?? height);
        const dive = width > 800 && floor - card.bottom > size * 1.2;
        const lower = (card.bottom + floor) / 2;
        const path = [
            [0.24 * width, sky], [0.73 * width, sky - 6], [0.86 * width, sky + 8],
            [0.58 * width, sky], [left, sky],
        ];
        if (dive) path.push([left, lower], [card.left + card.width * 0.64, lower], [left, lower], [left, sky]);
        const beat = time / 2.25;
        const i = Math.floor(beat) % path.length;
        const [x, y] = path[i];
        const [nextX, nextY] = path[(i + 1) % path.length];
        const u = Math.min(1, (beat % 1) * 1.45);
        const mix = u * u * (3 - 2 * u);
        const dx = x + (nextX - x) * mix + Math.sin(time * 2) * 7 - drone.x;
        const dy = y + (nextY - y) * mix + Math.sin(time * 3) * 6 - drone.y;
        drone.vx = motion.spring(dx, drone.vx, dt);
        drone.vy = motion.spring(dy, drone.vy, dt);
        drone.x += drone.vx * dt;
        drone.y += drone.vy * dt;
        drone.yaw += (Math.atan(drone.vx / 115) - drone.yaw) * dt * 5;
        drone.bank = Math.atan(drone.vx / 750) * 0.66 + Math.sin(time * 3.5) * 0.055;
        drone.size = size * (0.94 + Math.sin(time * 1.5) * 0.1);
    };

    const update = (dt, rainingOnly = false) => {
        time += dt;
        if (!rainingOnly) fly(dt);
        wind = motion.drift(time, 0);
        for (const h of heads) {
            const layer = LAYERS[h.layer];
            if (h.state === "rain") {
                h.vx = -motion.drift(time, h.phase * 0.35) * layer.speed * h.pace
                    + motion.wash(h.x - drone.x, h.y - drone.y, drone.size * 1.2);
                h.vy = (FALL + Math.sin(time * 0.43) * 12) * layer.speed * h.pace;
                // The head leans the way it drifts, so the beard trails behind.
                const lean = Math.atan2(h.vx, h.vy) + Math.sin(time * 2.1 + h.phase) * 0.14;
                h.angle += (lean - h.angle) * Math.min(1, 6 * dt);
                travel(h, dt);
            } else if (h.state === "roll") {
                const r = rects.find((rect) => rect.el === h.on);
                const pad = layer.head * 0.42;
                h.life -= dt;
                if (!r) {
                    spawn(h);
                } else if (h.life <= 0) {
                    h.y = r.top - pad;
                    burst(h, 0, -1);
                } else {
                    h.x += h.vx * dt;
                    h.y = r.top - pad;
                    h.angle += (h.vx * dt) / pad;
                    if (h.x < r.left - pad * 0.4 || h.x > r.right + pad * 0.4) release(h, h.vx, 0, h.vx / pad);
                }
            } else if (h.state === "slide") {
                const r = rects.find((rect) => rect.el === h.on);
                const pad = layer.head * 0.42;
                if (!r) {
                    spawn(h);
                } else {
                    h.x = h.side > 0 ? r.right + pad : r.left - pad;
                    h.y += h.vy * dt;
                    h.angle += (0.25 * h.side - h.angle) * Math.min(1, 6 * dt);
                    if (h.y > r.bottom + pad * 0.4) release(h, 0, h.vy, 0);
                }
            } else if (h.state === "fall") {
                // Back up to rain speed within a second, then it is rain again.
                const pull = Math.min(1, 2.5 * dt);
                h.vx += (-wind * layer.speed * h.pace - h.vx) * pull;
                h.vy += (FALL * layer.speed * h.pace - h.vy) * pull;
                h.spin *= 1 - pull;
                h.angle += h.spin * dt;
                h.life -= dt;
                travel(h, dt);
                if (h.state === "fall" && h.life <= 0) h.state = "rain";
            } else {
                h.life -= dt;
                h.vy += 900 * dt;
                h.x += h.vx * dt;
                h.y += h.vy * dt;
                h.angle += h.spin * dt;
                h.alpha = Math.max(0, h.life / 0.45);
                if (h.life <= 0) spawn(h);
            }
            if (h.x < -60 || h.x > width + 60 || h.y > height + 60) spawn(h);
        }
        for (let i = hairs.length - 1; i >= 0; i--) {
            const hair = hairs[i];
            hair.life -= dt;
            if (hair.life <= 0) {
                hairs.splice(i, 1);
                continue;
            }
            hair.vx += (-wind * 0.3 - hair.vx) * dt;
            hair.vy += 520 * dt;
            hair.x += hair.vx * dt;
            hair.y += hair.vy * dt;
        }
    };

    const draw = () => {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        for (const h of heads) {
            const turn = Math.round((TURNS - 1) * (0.5 + 0.5 * Math.sin(time * 1.8 + h.phase)));
            const s = sprites[h.layer][h.frame][turn];
            ctx.globalAlpha = LAYERS[h.layer].alpha * h.alpha;
            ctx.translate(h.x, h.y);
            ctx.rotate(h.angle);
            ctx.drawImage(s.canvas, -s.ax, -s.ay, s.w, s.h);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        for (const hair of hairs) {
            ctx.globalAlpha = hair.alpha * Math.min(1, hair.life * 4);
            ctx.fillStyle = hair.color;
            ctx.translate(hair.x, hair.y);
            ctx.rotate(Math.atan2(hair.vy, hair.vx));
            ctx.fillRect(-hair.size * 1.5, -hair.size / 2, hair.size * 3, hair.size);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        ctx.globalAlpha = 1;
        window.drawQuad(ctx, drone.x, drone.y, drone.size, drone.yaw, drone.bank, time);
        // Nothing shows through the see-through panels: a rolling head's beard ends at the edge.
        for (const r of rects) ctx.clearRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
    };

    const step = (now) => {
        requestAnimationFrame(step);
        const dt = last === null ? 0 : Math.min(now - last, 50) / 1000;
        last = now;
        readObstacles();
        update(dt);
        draw();
    };

    const engine = WebAssembly.instantiateStreaming(fetch(`/static/scripts/bartsim.wasm${version}`));
    Promise.all([engine, ...images.map((img) => img.decode())]).then(([wasm]) => {
        motion = wasm.instance.exports;
        resize();
        readObstacles();
        // Start mid-shower: let the rain run unseen until it has crossed the whole page.
        time = -10;
        for (let i = 0; i < 300; i++) update(1 / 30, true);
        time = 0;
        drone.x = width * 0.24;
        drone.y = (header.getBoundingClientRect().bottom + intro.getBoundingClientRect().top) / 2;
        drone.vx = drone.vy = 0;
        hairs.length = 0;
        window.addEventListener("resize", resize);
        requestAnimationFrame(step);
    });
})();
