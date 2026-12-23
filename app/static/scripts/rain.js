/* Rain is confined to the first screen. Heads pass behind the name and collide with links.
   The homepage animation runs for everyone (Sebastian's decision, 2026-11-15). */
(() => {
    const original = new URLSearchParams(location.search).get("heads") === "original";
    const style = window.rainStyle;
    const BEARDS = original ? [0, 1, 3, 5, 8] : ["clean", "full", "braids"];
    const OBSTACLES = ".flight-links, .descend";
    // Depth layers, far to near: head width in px, speed factor, opacity, share of all heads.
    const LAYERS = style?.layers ?? [
        { head: 20, speed: 0.6, share: 0.40 },
        { head: 29, speed: 0.8, share: 0.42 },
        { head: 38, speed: 1, share: 0.15 },
        { head: 58, speed: 1.1, share: 0.03 },
    ];
    const FALL = style?.fall ?? 143;
    const GUTTER = 6; // transparent border around each baked pose
    const SLIDE_CHANCE = 0.5; // share of the heads hitting a side edge that slide down it
    const HAIR = ["#3b2219", "#5a3324", "#7a4a35", "#9a6247"];

    const host = document.querySelector("[data-rain]");
    if (!host) return;
    const canvas = document.createElement("canvas");
    canvas.className = "rain__canvas";
    host.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    // Only the Matty pass crosses in front of the name. Keep rain behind it.
    const front = document.createElement("canvas");
    front.className = "flight-pass";
    front.hidden = true;
    front.setAttribute("aria-hidden", "true");
    host.parentElement.appendChild(front);
    const pass = front.getContext("2d");

    const version = new URL(document.currentScript.src).search;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let portraits = BEARDS.map(stage => {
        const img = new Image();
        const file = original ? `beard-${stage}.png` : `turn-${stage}.webp`;
        img.src = `/static/images/bartmann/${file}${version}`;
        return img;
    });
    const sprites = LAYERS.map(() => portraits.map(() => []));
    // The originals share a 260px face width. Bend only the hair below the chin
    // before downsampling, keeping eyes, cheekbones and jaw rigid in every frame.
    function portrait(layer, frame, sway) {
        const source = portraits[frame];
        let sheet = source;
        if (sway) {
            sheet = document.createElement("canvas");
            sheet.width = source.width;
            sheet.height = source.height;
            const c = sheet.getContext("2d");
            let start = 0, dx = 0;
            for (let y = 345; y <= sheet.height; y++) {
                const next = Math.round(sway * 12 * ((y - 345) / 395) ** 2);
                if (next === dx && y < sheet.height) continue;
                c.drawImage(source, 0, start, source.width, y - start, dx, start, source.width, y - start);
                start = y;
                dx = next;
            }
        }
        const sprite = document.createElement("canvas");
        const scale = LAYERS[layer].head * 2 / 260;
        sprite.width = Math.round(sheet.width * scale);
        sprite.height = Math.round(sheet.height * scale);
        const dest = sprite.getContext("2d");
        dest.imageSmoothingQuality = "high";
        dest.drawImage(sheet, 0, 0, sprite.width, sprite.height);
        return sprite;
    }
    let motion;
    const drone = { x: 0, y: 0, vx: 0, vy: 0, yaw: 0, bank: 0, size: 0 };
    const intro = document.querySelector(".signature");
    let rects = [];
    let time = 0;
    let wind = 0; // px per second to the left; negative blows to the right
    let last = null;
    const heads = [];
    const hairs = [];
    const hits = [];

    // The name guides the drone's route but never clips or stops the rain.
    let headline;
    const readObstacles = () => {
        rects = [];
        const origin = host.getBoundingClientRect();
        const title = intro.getBoundingClientRect();
        headline = { left: title.left - origin.left - 10, top: title.top - origin.top - 12 };
        for (const el of document.querySelectorAll(OBSTACLES)) {
            const r = el.getBoundingClientRect();
            rects.push({ el, left: r.left - origin.left - 10, top: r.top - origin.top - 12,
                right: r.right - origin.left + 10, bottom: r.bottom - origin.top + 10 });
        }
        if (window.flyFreestyle) {
            headline = {
                left: title.left - origin.left, right: title.right - origin.left,
                top: title.top - origin.top, bottom: title.bottom - origin.top,
                controlsTop: rects[0].top,
            };
        }
    };

    const spawn = (h) => {
        const margin = 48;
        let pick = Math.random();
        h.layer = 0;
        while (h.layer < LAYERS.length - 1 && pick >= LAYERS[h.layer].share) {
            pick -= LAYERS[h.layer].share;
            h.layer++;
        }
        const layer = LAYERS[h.layer];
        h.state = "rain";
        h.frame = Math.floor(Math.random() * BEARDS.length);
        const image = portraits[h.frame];
        h.length = layer.head * (original ? (image.height - 180) / 260 : (image.height / 5 - 2 * GUTTER - 67.5) / 97.5);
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
            h.y = -h.length - 6;
        } else {
            h.x = h.vx < 0 ? width + margin : -margin;
            h.y = Math.random() * height;
        }
    };

    const resize = () => {
        width = host.clientWidth; // the viewport without a scrollbar
        height = host.clientHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        front.width = canvas.width;
        front.height = canvas.height;
        pass.setTransform(dpr, 0, 0, dpr, 0, 0);
        // More heads on larger screens.
        const count = style?.count(width, height) ?? Math.min(58, Math.max(8, Math.round((width * height) / 31000)));
        while (heads.length > count) heads.splice(Math.floor(Math.random() * heads.length), 1);
        while (heads.length < count) {
            const h = {
                pace: 0.85 + Math.random() * 0.3,
                phase: Math.random() * Math.PI * 2,
                angle: 0,
                life: 0,
                side: 1,
            };
            spawn(h);
            heads.push(h);
        }
    };

    // Loose hairs fly off where a head hit an edge; more of them the longer the beard.
    const shed = (h, nx, ny) => {
        const count = Math.min(2 + h.frame * 2, 120 - hairs.length);
        for (let i = 0; i < count; i++) {
            hairs.push({
                x: h.x,
                y: h.y,
                vx: nx * 70 - 60 + Math.random() * 120,
                vy: ny * 70 - 30 - Math.random() * 90,
                life: 0.35 + Math.random() * 0.3,
                size: LAYERS[h.layer].head / 12,
                alpha: 1,
                color: HAIR[Math.floor(Math.random() * HAIR.length)],
            });
        }
    };

    // Settle at the edge without a rebound or tumble.
    const burst = (h, nx, ny) => {
        shed(h, nx, ny);
        h.state = "burst";
        h.life = 0.16;
    };

    // A head leaves the edge it was on; the wind picks it up again.
    const release = (h, vx, vy) => {
        h.state = "fall";
        h.life = 0.9;
        h.vx = vx;
        h.vy = vy;
    };

    // Moves a raining or falling head and resolves a hit on a top or side edge.
    const travel = (h, dt) => {
        const pad = LAYERS[h.layer].head * 0.42;
        const chin = Math.max(pad, h.length * Math.cos(h.angle));
        const nx = h.x + h.vx * dt;
        const ny = h.y + h.vy * dt;
        for (const r of rects) {
            if (nx < r.left - pad || nx > r.right + pad || ny < r.top - chin || ny > r.bottom + pad) continue;
            if (h.y <= r.top - pad && h.x >= r.left - pad && h.x <= r.right + pad) {
                h.x = nx;
                h.y = r.top - chin;
                burst(h, 0, -1);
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

    // Bank across the sky and dive beside the name when there's room.
    const fly = (dt) => {
        if (window.flyFreestyle) return window.flyFreestyle(drone, dt, time, width, height, headline, motion);
        const card = headline;
        const sky = card.top / 2;
        const size = Math.min(154, width * 0.35, card.top * 0.92);
        const left = Math.max(size * 0.58, card.left / 2);
        const dive = card.left > size * 1.2;
        const lower = height * 0.81;
        const path = [
            [0.5 * width, sky * 1.15], [0.78 * width, sky * .8], [0.3 * width, sky * 1.4],
            [0.61 * width, sky * .68], [left, sky],
        ];
        if (dive) path.push([left, lower], [left, sky]);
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
        // Only the downward component of prop wash pushes falling heads apart.
        const wash = (drone.thrust ?? 1) * Math.max(0, Math.cos(drone.pitch ?? 0) * Math.cos(drone.axial ?? 0));
        for (const h of heads) {
            const layer = LAYERS[h.layer];
            if (h.state === "rain") {
                h.vx = -motion.drift(time, h.phase * 0.35) * layer.speed * h.pace
                    + 0.45 * wash * motion.wash(h.x - drone.x, h.y - drone.y, drone.size);
                h.vy = (FALL + Math.sin(time * 0.43) * 12) * layer.speed * h.pace;
                style?.velocity?.(h, time, width, height);
                // The head leans the way it drifts, so the beard trails behind.
                const lean = Math.atan2(h.vx, h.vy) * .55 + Math.sin(time * 2.1 + h.phase) * .08;
                h.angle += (lean - h.angle) * Math.min(1, 6 * dt);
                travel(h, dt);
            } else if (h.state === "slide") {
                const r = rects.find((rect) => rect.el === h.on);
                const pad = layer.head * 0.42;
                if (!r) {
                    spawn(h);
                } else {
                    h.x = h.side > 0 ? r.right + pad : r.left - pad;
                    h.y += h.vy * dt;
                    h.angle += (0.25 * h.side - h.angle) * Math.min(1, 6 * dt);
                    if (h.y > r.bottom + pad * 0.4) release(h, 0, h.vy);
                }
            } else if (h.state === "fall") {
                // Back up to rain speed within a second, then it is rain again.
                const pull = Math.min(1, 2.5 * dt);
                h.vx += (-wind * layer.speed * h.pace - h.vx) * pull;
                h.vy += (FALL * layer.speed * h.pace - h.vy) * pull;
                h.angle *= 1 - pull;
                h.life -= dt;
                travel(h, dt);
                if (h.state === "fall" && h.life <= 0) h.state = "rain";
            } else {
                h.life -= dt;
                h.alpha = Math.max(0, h.life / 0.16);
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

    // Read each sheet once, never the live canvas. Test actual painted pixels
    // so the space between propellers and gaps in a braid count as misses.
    const masks = new WeakMap();
    function mask(image) {
        if (!masks.has(image)) {
            const buffer = document.createElement("canvas");
            buffer.width = image.width;
            buffer.height = image.height;
            const c = buffer.getContext("2d");
            c.drawImage(image, 0, 0);
            const rgba = c.getImageData(0, 0, buffer.width, buffer.height).data;
            const alpha = new Uint8Array(buffer.width * buffer.height);
            for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
            masks.set(image, alpha);
        }
        return masks.get(image);
    }

    function contact(h, quad) {
        const dx = h.x - drone.x, dy = h.y - drone.y;
        const reach = drone.size / 2 + Math.max(h.length, LAYERS[h.layer].head);
        if (h.state !== "rain" || Math.abs(dx) > reach || Math.abs(dy) > reach) return;
        const { image, sx, sy, w, height, anchor, scale } = h.sprite;
        const alpha = mask(image);
        const cos = Math.cos(h.angle) / scale, sin = Math.sin(h.angle) / scale;
        const unit = drone.size / quad.width;
        // Only scan rows within reach of this head, especially in the dense rain.
        const radius = Math.max(h.length, LAYERS[h.layer].head) * 1.15;
        const first = Math.max(0, Math.floor((dy - radius + drone.size / 2) / unit));
        const end = Math.min(quad.height, Math.ceil((dy + radius + drone.size / 2) / unit));
        for (let i = first * quad.width * 4 + 3; i < end * quad.width * 4; i += 4) {
            if (quad.data[i] < 160) continue;
            const pixel = i >> 2;
            const x = (pixel % quad.width + .5) * unit - drone.size / 2;
            const y = (Math.floor(pixel / quad.width) + .5) * unit - drone.size / 2;
            const u = Math.floor((x - dx) * cos + (y - dy) * sin + w / 2);
            const v = Math.floor((y - dy) * cos - (x - dx) * sin + anchor);
            if (u < 0 || u >= w || v < 0 || v >= height || alpha[(sy + v) * image.width + sx + u] < 160) continue;
            const side = Math.sign(dx || drone.vx) || 1;
            hits.push({ x: drone.x + x, y: drone.y + y, start: time });
            release(h, side * 225 + drone.vx * .35, dy < 0 ? 0 : h.vy);
            drone.vy += dy < 0 ? 32 : -32;
            return;
        }
    }

    function drawHits(ctx) {
        while (hits.length && time - hits[0].start >= .22) hits.shift();
        for (const hit of hits) {
            const t = (time - hit.start) / .22;
            ctx.globalAlpha = 1 - t * t;
            ctx.beginPath();
            for (let i = 0; i < 6; i++) {
                const a = i * Math.PI / 3 + .3;
                const r = 2 + t * 13;
                ctx.moveTo(hit.x + Math.cos(a) * r, hit.y + Math.sin(a) * r);
                ctx.lineTo(hit.x + Math.cos(a) * (r + 6), hit.y + Math.sin(a) * (r + 6));
            }
            ctx.strokeStyle = "#713818";
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.strokeStyle = "#ffcc75";
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    }

    const draw = () => {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "medium";
        heads.sort((a, b) => a.layer - b.layer);
        for (const h of heads) {
            ctx.globalAlpha = h.alpha;
            ctx.translate(h.x, h.y);
            ctx.rotate(h.angle);
            if (original) {
                const sway = portraits[h.frame].height > 500 ? Math.round(4 * Math.sin(time * 3 + h.phase)) : 0;
                const s = sprites[h.layer][h.frame][sway + 4] ??= portrait(h.layer, h.frame, sway);
                h.sprite = { image: s, sx: 0, sy: 0, w: s.width, height: s.height, anchor: s.width * .351, scale: .5 };
            } else {
                // 13 columns × 5 rows, ordered left to right through the front view.
                const s = portraits[h.frame];
                const pose = 32 + Math.round(32 * Math.sin(time * 1.15 + h.phase));
                const w = s.width / 13, height = s.height / 5;
                const scale = LAYERS[h.layer].head / 97.5;
                h.sprite = { image: s, sx: (pose % 13) * w, sy: Math.floor(pose / 13) * height,
                    w, height, anchor: 67.5 + GUTTER, scale };
            }
            const { image, sx, sy, w, height, anchor, scale } = h.sprite;
            ctx.drawImage(image, sx, sy, w, height, -w * scale / 2, -anchor * scale, w * scale, height * scale);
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
        const target = drone.foreground ? pass : ctx;
        if (front.hidden === !!drone.foreground) front.hidden = !drone.foreground;
        if (drone.foreground) pass.clearRect(0, 0, width, height);
        const quad = window.drawQuad(target, drone.x, drone.y, drone.size, drone.yaw, drone.bank, time, "paper", drone.pitch, drone.axial);
        for (const h of heads) contact(h, quad);
        drawHits(target);
        // Keep the controls clear.
        for (const r of rects) ctx.clearRect(r.left, r.top, r.right - r.left, r.bottom - r.top);
    };

    let frame;
    const step = (now) => {
        frame = requestAnimationFrame(step);
        const dt = last === null ? 0 : Math.min(now - last, 50) / 1000;
        last = now;
        update(dt);
        draw();
    };

    const engine = WebAssembly.instantiateStreaming(fetch(`/static/scripts/bartsim.wasm${version}`));
    Promise.all([engine, document.fonts.ready, ...portraits.map(img => img.decode())]).then(([wasm]) => {
        motion = wasm.instance.exports;
        if (style?.prepare) portraits = style.prepare(portraits);
        resize();
        readObstacles();
        // Start mid-shower: let the rain run unseen until it has crossed the whole page.
        time = -10;
        for (let i = 0; i < 300; i++) update(1 / 30, true);
        time = 0;
        drone.x = width * 0.5;
        drone.y = headline.top * .575;
        drone.vx = drone.vy = 0;
        hairs.length = 0;
        new ResizeObserver(() => { resize(); readObstacles(); }).observe(host);
        new ResizeObserver(readObstacles).observe(intro);
        new IntersectionObserver(([entry]) => {
            cancelAnimationFrame(frame);
            if (entry.isIntersecting) { last = null; frame = requestAnimationFrame(step); }
        }).observe(host);
    });
})();
