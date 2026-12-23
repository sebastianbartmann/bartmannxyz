/* Firefly 20 Pro–inspired 2-inch FPV quad, projected onto a pixel grid. */
(() => {
    const TAU = Math.PI * 2;
    const motors = [[-13.6, -11.2], [13.6, -11.2], [-13, 11.8], [13, 11.8]];
    const mesh = () => ({ points: [], faces: [] });
    const body = mesh();
    const blade = mesh();
    const wash = mesh();

    // Pack colors in the same byte order as ImageData.
    const swatch = new Uint8Array(4);
    const word = new Uint32Array(swatch.buffer);
    function ink(hex, alpha = 255) {
        swatch[0] = hex >> 16;
        swatch[1] = hex >> 8;
        swatch[2] = hex;
        swatch[3] = alpha;
        return word[0];
    }
    const paper = { size: 72, outline: ink(0x292631), wash: [ink(0xde672c, 28), ink(0xf28c43, 61)], inks: [] };
    const night = { size: 72, outline: ink(0x17152d), rim: ink(0x7355a6),
        wash: [ink(0x36fbd2, 41), ink(0xb696ff, 83)], inks: [] };
    const arcade = { size: 48, outline: ink(0x22234f),
        wash: [ink(0x2887d0, 46), ink(0xff725e, 100)], inks: [] };

    // Faces store material indices so all three finishes share the same mesh.
    function material(warm, neon, game) {
        const start = paper.inks.length;
        for (const [style, colors] of [[paper, warm], [night, neon], [arcade, game]]) {
            style.inks.push(...colors.map(color => ink(color)));
        }
        return [start, start + 1, start + 2, start + 3];
    }

    const carbon = material(
        [0x54525a, 0x302d36, 0x24212a, 0x413b46],
        [0x39375a, 0x211c3e, 0x14142e, 0x2e2850],
        [0x526fff, 0x344cce, 0x293788, 0x4460eb]);
    const alloy = material(
        [0xb1a69a, 0x625e68, 0x48424d, 0x817982],
        [0xdcc8ff, 0x775bb1, 0x514278, 0xad91ea],
        [0x9caaff, 0x526fff, 0x344cce, 0x758aff]);
    const black = material(
        [0x38333e, 0x211d27, 0x15141d, 0x302a35],
        [0x24213d, 0x18152c, 0x0f1022, 0x1e1a34],
        [0x344cce, 0x293788, 0x1a2045, 0x303d9d]);
    const pack = material(
        [0x69616a, 0x45404c, 0x322c39, 0x59505c],
        [0x50497b, 0x30294f, 0x201e3c, 0x3b335e],
        [0x526fff, 0x344cce, 0x293788, 0x4460eb]);
    const accent = material(
        [0xff994e, 0xd3542d, 0x9f3928, 0xed7139],
        [0x68ffcf, 0x25b798, 0x20766d, 0x42dbb1],
        [0xff7867, 0xe54d56, 0xaf344f, 0xf86359]);
    const trim = material(
        [0xffce84, 0xef873f, 0xb54b2b, 0xffa45a],
        [0xe3c4ff, 0x9b75e8, 0x654ba8, 0xbc94ff],
        [0xffe994, 0xefb44d, 0xc7823d, 0xffd166]);
    const glass = material(
        [0x77a5ae, 0x315368, 0x1d303e, 0x52798c],
        [0x42eadb, 0x3f8bb3, 0x273b62, 0x478f9e],
        [0x70d7f6, 0x356aa9, 0x263b75, 0x4da2d5]);
    const glint = material(
        [0xe0f3e8, 0xc3e7e1, 0x6bb2b8, 0xa2d5dd],
        [0xebfff2, 0xa3ffe7, 0x62e6cb, 0x96fff1],
        [0xfff9d3, 0xe0f7ff, 0x7ad4ee, 0xb5eafd]);
    const copper = material(
        [0xdca171, 0xa36147, 0x744236, 0xbc784e],
        [0xb898eb, 0x7d589a, 0x543d83, 0x9e73c1],
        [0xffd166, 0xe49e50, 0xac5f48, 0xefb44d]);

    function solid(model, loop, low, high, colors, front = false, lean = 0) {
        const rings = [low, high].map((level, ring) => loop.map(([x, z]) => {
            z += ring * lean;
            const point = front ? [x, z, level, 0, 0, 0] : [x, level, z, 0, 0, 0];
            model.points.push(point);
            return point;
        }));
        const [bottom, top] = rings;
        model.faces.push([colors[2], bottom], [colors[0], top]);
        for (let i = 0; i < loop.length; i++) {
            const j = (i + 1) % loop.length;
            const dx = loop[j][0] - loop[i][0];
            const dz = loop[j][1] - loop[i][1];
            const color = colors[dx > Math.abs(dz) ? 2 : dz > 0 ? 1 : 3];
            model.faces.push([color, [bottom[i], bottom[j], top[j], top[i]]]);
        }
    }

    function box(x0, x1, z0, z1, low, high, colors) {
        solid(body, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], low, high, colors);
    }

    function octagon(x, z, rx, rz = rx) {
        return Array.from({ length: 8 }, (_, i) => {
            const angle = (i + 0.5) * TAU / 8;
            return [x + rx * Math.cos(angle), z + rz * Math.sin(angle)];
        });
    }

    for (const [x, z] of motors) {
        const nx = Math.sign(z);
        const nz = -Math.sign(x) * 1.2;
        const arm = (start, end, inner, outer) => [
            [x * start - nx * inner, z * start - nz * inner],
            [x * end - nx * outer, z * end - nz * outer],
            [x * end + nx * outer, z * end + nz * outer],
            [x * start + nx * inner, z * start + nz * inner],
        ];
        solid(body, arm(0.14, 1, 1.8, 1.12), -0.92, 0.58, carbon);
        solid(body, arm(0.38, 0.81, 0.55, 0.55), 0.6, 1.22, black);
        solid(body, arm(0.67, 0.84, 0.56, 0.46), 1.22, 1.39, trim);
        solid(body, octagon(x, z, 2.7), -0.94, 0.55, carbon);
        solid(body, octagon(x, z, 2.35), 0.55, 1.4, copper);
        solid(body, octagon(x, z, 2.46), 1.4, 2.85, black);
        solid(body, octagon(x, z, 2.48), 2.72, 3.12, accent);
        solid(body, octagon(x, z, 1.85), 3.12, 3.47, alloy);
        solid(body, octagon(x, z, 0.86), 4.68, 5.22, alloy);
    }

    const frame = [[-3, -9.8], [3, -9.8], [4.65, -7.5], [4.45, 6.6],
        [3.35, 8.8], [-3.35, 8.8], [-4.45, 6.6], [-4.65, -7.5]];
    solid(body, frame, -1.05, 0.3, carbon);
    box(-3.1, 3.1, -6.2, 4.8, 0.3, 3.6, black);
    for (const x of [-3.35, 3.35]) {
        for (const z of [-7, 5.6]) {
            solid(body, octagon(x, z, 0.66), 0.3, 4.18, alloy);
        }
        const side = Math.sign(x);
        solid(body, [[x, -5.8], [x + side * 0.9, -4.6], [x + side * 0.9, 3.2], [x, 4.8]],
            0.63, 3.3, accent);
        box(x - 0.94, x + 0.94, -4.18, 3.07, 1.29, 1.99, black);
        for (const z of [-3.85, -1.65, 0.55]) {
            box(x - 1, x + 1, z, z + 0.67, 1.4, 1.87, alloy);
        }
    }
    solid(body, frame, 3.53, 4.35, carbon);
    box(-3.37, 3.37, -6.9, 3.2, 4.35, 7.52, pack);
    box(-3.02, 3.02, -6.55, 2.85, 7.52, 7.87, pack);
    box(-3.42, 3.42, -6.42, -5.04, 4.55, 7.93, accent);
    box(-3.54, 3.54, -2.78, -0.61, 3.75, 8.15, black);
    box(1.12, 3.9, -2.77, -0.63, 8.15, 8.65, alloy);
    box(-2.76, 1.4, 0.25, 2.26, 7.87, 7.96, trim);
    box(-2.25, -0.12, 0.73, 1.22, 7.96, 8.01, black);
    box(0.6, 2.15, -9.7, -7.95, 1.58, 2.99, trim);

    // Four damper pads frame an oversized digital FPV lens.
    for (const x of [-3.45, 3.45]) {
        box(x - 0.61, x + 0.61, 5.45, 9.55, 0.4, 5.68, carbon);
        for (const y of [1.32, 4.65]) {
            solid(body, octagon(x, y, 0.84), 9.55, 9.96, accent, true);
        }
    }
    box(-2.93, 2.93, 5.45, 8.77, 0.65, 5.88, black);
    solid(body, octagon(0, 3.32, 2.89), 8.7, 10.12, alloy, true);
    solid(body, octagon(0, 3.32, 2.15), 10.12, 10.48, black, true);
    solid(body, octagon(0, 3.32, 1.56), 10.48, 10.57, glass, true);
    solid(body, octagon(-0.58, 3.85, 0.63), 10.57, 10.67, glint, true);
    box(-3.18, 3.18, 8.35, 9.55, -0.87, 0.14, accent);

    solid(body, octagon(-1.93, -8.12, 0.52), 4.15, 8.35, black, false, -2.21);
    solid(body, octagon(-1.93, -10.33, 0.78), 8.3, 10.12, accent, false, -0.75);
    box(0.36, 2.68, -9.12, -7.08, 4.35, 5.49, carbon);
    box(0.88, 2.51, -9.15, -8.77, 5.2, 5.52, glint);

    const prop = [[0.45, -0.5], [3.27, -1.48], [6.68, -1.66], [8.36, -0.82],
        [8.08, 0.14], [4.63, 0.76], [0.42, 0.52]];
    const tip = [[6.37, -1.63], [6.68, -1.66], [8.36, -0.82], [8.08, 0.14], [6.54, 0.42]];
    for (let i = 0; i < 3; i++) {
        const c = Math.cos(i * TAU / 3);
        const s = Math.sin(i * TAU / 3);
        const turn = loop => loop.map(([x, z]) => [x * c - z * s, x * s + z * c]);
        solid(blade, turn(prop), 4.0, 4.53, accent);
        solid(blade, turn(tip), 4.53, 4.64, trim);
    }
    solid(blade, octagon(0, 0, 1.29), 3.47, 4.68, accent);

    for (let i = 0; i < 24; i++) {
        const a = i * TAU / 24;
        const b = (i + 1) * TAU / 24;
        const point = (r, angle) => [r * Math.cos(angle), 4.17, r * Math.sin(angle), 0, 0, 0];
        const face = [point(6.8, a), point(8.36, a), point(8.36, b), point(6.8, b)];
        wash.points.push(...face);
        wash.faces.push([Number(i % 8 < 3), face]);
    }

    const rasters = new Map();
    let size, scale, pixels, depth;

    function raster(size) {
        if (!rasters.has(size)) {
            const sprite = document.createElement("canvas");
            sprite.width = sprite.height = size;
            const surface = sprite.getContext("2d");
            const image = surface.createImageData(size, size);
            rasters.set(size, { sprite, surface, image, pixels: new Uint32Array(image.data.buffer),
                depth: new Float32Array(size * size) });
        }
        return rasters.get(size);
    }

    // A depth test keeps the arms, spinning blades and fine details in order at every yaw.
    function triangle(a, b, c, color, translucent) {
        const ax = a[3], ay = a[4];
        const bx = b[3] - ax, by = b[4] - ay;
        const cx = c[3] - ax, cy = c[4] - ay;
        const area = bx * cy - by * cx;
        if (Math.abs(area) < 0.001) return;
        const x0 = Math.max(0, Math.ceil(Math.min(ax, b[3], c[3]) - 0.5));
        const x1 = Math.min(size - 1, Math.floor(Math.max(ax, b[3], c[3]) - 0.5));
        const y0 = Math.max(0, Math.ceil(Math.min(ay, b[4], c[4]) - 0.5));
        const y1 = Math.min(size - 1, Math.floor(Math.max(ay, b[4], c[4]) - 0.5));
        const du = cy / area, dv = -by / area;
        const dzB = b[5] - a[5], dzC = c[5] - a[5];
        for (let y = y0; y <= y1; y++) {
            const py = y + 0.5 - ay;
            let u = (x0 + 0.5 - ax) * du - py * cx / area;
            let v = (x0 + 0.5 - ax) * dv + py * bx / area;
            for (let x = x0; x <= x1; x++, u += du, v += dv) {
                if (u < 0 || v < 0 || u + v > 1) continue;
                const index = y * size + x;
                const z = a[5] + u * dzB + v * dzC;
                if (z <= depth[index] || (translucent && pixels[index])) continue;
                pixels[index] = color;
                if (!translucent) depth[index] = z;
            }
        }
    }

    function render(model, colors, yaw, roll, pitch, axial, offsetX = 0, offsetZ = 0, spin = 0, translucent = false) {
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const cr = Math.cos(roll), sr = Math.sin(roll);
        const cp = Math.cos(pitch), sp = Math.sin(pitch);
        const cs = Math.cos(spin), ss = Math.sin(spin);
        const ca = Math.cos(axial), sa = Math.sin(axial);
        for (const p of model.points) {
            const localX = p[0] * cs - p[2] * ss + offsetX;
            const localZ = p[0] * ss + p[2] * cs + offsetZ;
            // Roll around the nose axis before pitch, yaw and camera-plane bank.
            const x = localX * ca + p[1] * sa;
            const up = p[1] * ca - localX * sa;
            const y = up * cp - localZ * sp;
            const z = localZ * cp + up * sp;
            const right = x * c + z * s;
            const forward = z * c - x * s;
            const down = forward * 0.53 - y * 0.848 + 2.5;
            p[3] = size / 2 + scale * (right * cr - down * sr);
            p[4] = size / 2 + scale * (right * sr + down * cr);
            p[5] = forward * 0.848 + y * 0.53;
        }
        for (const [color, face] of model.faces) {
            for (let i = 1; i < face.length - 1; i++) {
                triangle(face[0], face[i], face[i + 1], colors[color], translucent);
            }
        }
    }

    window.drawQuad = (ctx, x, y, width, yaw, bank, t, variant = "paper", pitch = 0, axial = 0) => {
        if (!(width > 0)) return;
        const style = variant === "night" ? night : variant === "arcade" ? arcade : paper;
        size = style.size;
        // Leave room for pitched prop tips while preserving the original level framing.
        scale = size / (54 + 6 * Math.max(Math.abs(Math.sin(pitch / 2)), Math.abs(Math.sin(axial / 2))));
        const frame = raster(size);
        ({ pixels, depth } = frame);
        pixels.fill(0);
        depth.fill(-Infinity);
        render(body, style.inks, yaw, bank, pitch, axial);
        const phase = style === arcade ? Math.floor(t * 18) / 18 : t;
        motors.forEach(([mx, mz], i) => {
            const spin = phase * TAU * 13 * Math.sign(mx * mz) + i * 0.37;
            render(blade, style.inks, yaw, bank, pitch, axial, mx, mz, spin);
        });
        for (let row = 1; row < size - 1; row++) {
            for (let col = 1; col < size - 1; col++) {
                const i = row * size + col;
                if (pixels[i]) continue;
                if (depth[i + size] > -Infinity) pixels[i] = style.rim || style.outline;
                else if (depth[i - 1] > -Infinity || depth[i + 1] > -Infinity ||
                    depth[i - size] > -Infinity) pixels[i] = style.outline;
            }
        }
        for (const [mx, mz] of motors) render(wash, style.wash, yaw, bank, pitch, axial, mx, mz, 0, true);
        frame.surface.putImageData(frame.image, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(frame.sprite, x - width / 2, y - width / 2, width, width);
        ctx.restore();
        return frame.image;
    };
})();
