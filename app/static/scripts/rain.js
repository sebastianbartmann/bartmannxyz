/* Rain is confined to the first screen. Heads collide with the lettering and links.
   The homepage animation runs for everyone (Sebastian's decision, 2026-11-15). */
(() => {
    const original = new URLSearchParams(location.search).get("heads") === "original";
    const BEARDS = original ? [0, 1, 3, 5, 8] : ["clean", "full", "braids"];
    const OBSTACLES = ".signature, .flight-links, .descend";
    // Depth layers, far to near: head width in px, speed factor, opacity, share of all heads.
    const LAYERS = [
        { head: 27, speed: 0.6, alpha: 0.7, share: 0.3 },
        { head: 41, speed: 0.8, alpha: 0.95, share: 0.45 },
        { head: 58, speed: 1.1, alpha: 1, share: 0.25 },
    ];
    const FALL = 143;
    const ROLL_CHANCE = 0.25; // share of the heads landing on a top edge that roll instead of burst
    const SLIDE_CHANCE = 0.5; // share of the heads hitting a side edge that slide down it
    const HAIR = ["#3b2219", "#5a3324", "#7a4a35", "#9a6247"];

    const host = document.querySelector("[data-rain]");
    if (!host) return;
    const canvas = document.createElement("canvas");
    canvas.className = "rain__canvas";
    host.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    const version = new URL(document.currentScript.src).search;

    let width = 0;
    let height = 0;
    let dpr = 1;
    const portraits = BEARDS.map(stage => {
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

    // Let the nearest letter give a little when a head lands on the name.
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const name = intro.firstElementChild;
    name.replaceChildren(...Array.from(name.textContent, char => {
        const letter = document.createElement("i");
        letter.textContent = char;
        return letter;
    }));
    const bump = x => {
        if (time <= 0 || reduced.matches || !name.childElementCount) return;
        const index = Math.floor((x - intro.offsetLeft) / intro.offsetWidth * name.childElementCount);
        name.children[index]?.animate([
            { transform: "translateY(0)" }, { transform: "translateY(5px)", offset: .2 },
            { transform: "translateY(-2px)", offset: .55 }, { transform: "translateY(0)" }
        ], { duration: 330, easing: "ease-out" });
    };

    const readObstacles = () => {
        rects = [];
        const origin = host.getBoundingClientRect();
        for (const el of document.querySelectorAll(OBSTACLES)) {
            const r = el.getBoundingClientRect();
            rects.push({ el, left: r.left - origin.left - 10, top: r.top - origin.top - 12,
                right: r.right - origin.left + 10, bottom: r.bottom - origin.top + 10 });
        }
    };

    const spawn = (h) => {
        const margin = 48;
        const layer = LAYERS[h.layer];
        h.state = "rain";
        h.frame = Math.floor(Math.random() * BEARDS.length);
        const image = portraits[h.frame];
        h.length = layer.head * (original ? (image.height - 180) / 260 : (image.height / 5 - 67.5) / 97.5);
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
        // More heads on larger screens. Sorted far to near, so near heads are drawn on top.
        const count = Math.min(58, Math.max(8, Math.round((width * height) / 31000)));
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
        const count = Math.min(2 + h.frame * 2, 120 - hairs.length);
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
        const chin = Math.max(pad, h.length * Math.cos(h.angle));
        const nx = h.x + h.vx * dt;
        const ny = h.y + h.vy * dt;
        for (const r of rects) {
            if (nx < r.left - pad || nx > r.right + pad || ny < r.top - chin || ny > r.bottom + pad) continue;
            if (h.y <= r.top - pad && h.x >= r.left - pad && h.x <= r.right + pad) {
                if (r.el === intro) bump(nx);
                h.x = nx;
                h.y = r.top - chin;
                if (h.length < LAYERS[h.layer].head && Math.random() < ROLL_CHANCE) {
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

    // Bank across the sky and dive beside the name when there's room.
    const fly = (dt) => {
        const card = rects[0];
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
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "medium";
        for (const h of heads) {
            ctx.globalAlpha = LAYERS[h.layer].alpha * h.alpha;
            ctx.translate(h.x, h.y);
            ctx.rotate(h.angle);
            if (original) {
                const sway = portraits[h.frame].height > 500 ? Math.round(4 * Math.sin(time * 3 + h.phase)) : 0;
                const s = sprites[h.layer][h.frame][sway + 4] ??= portrait(h.layer, h.frame, sway);
                ctx.drawImage(s, -s.width / 4, -s.width * .1755, s.width / 2, s.height / 2);
            } else {
                // 13 columns × 5 rows, ordered left to right through the front view.
                const s = portraits[h.frame];
                const pose = 32 + Math.round(32 * Math.sin(time * 1.15 + h.phase));
                const w = s.width / 13, height = s.height / 5;
                const scale = LAYERS[h.layer].head / 97.5;
                ctx.drawImage(s, (pose % 13) * w, Math.floor(pose / 13) * height, w, height,
                    -w * scale / 2, -67.5 * scale, w * scale, height * scale);
            }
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
        window.drawQuad(ctx, drone.x, drone.y, drone.size, drone.yaw, drone.bank, time, "paper");
        // Keep lettering and links legible even as the sprites roll past.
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
        resize();
        readObstacles();
        // Start mid-shower: let the rain run unseen until it has crossed the whole page.
        time = -10;
        for (let i = 0; i < 300; i++) update(1 / 30, true);
        time = 0;
        drone.x = width * 0.5;
        drone.y = rects[0].top * .575;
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
