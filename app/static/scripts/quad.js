/* Freestyle FPV quad, projected onto a small pixel grid before scaling. */
(() => {
    const SIZE = 72;
    const SCALE = 1.34;
    const TAU = Math.PI * 2;
    const motors = [[-14.4, -12], [14.4, -12], [-14.4, 12], [14.4, 12]];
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
    const palette = (...colors) => colors.map(color => ink(color));
    const carbon = palette(0x4c5865, 0x26303d, 0x18202b, 0x343f4e);
    const edge = palette(0x76828b, 0x394550, 0x2a3441, 0x526372);
    const alloy = palette(0xa4aeb3, 0x526170, 0x3e4a5b, 0x728595);
    const black = palette(0x343b49, 0x1b2230, 0x101824, 0x293342);
    const pack = palette(0x626273, 0x3b3c50, 0x292d40, 0x4a4b60);
    const orange = palette(0xff9b37, 0xc14316, 0x992d17, 0xf06a21);
    const amber = palette(0xffcd6b, 0xe87525, 0xbb4718, 0xff9c39);
    const glass = palette(0x6799ac, 0x1b455e, 0x152737, 0x386785);
    const glint = palette(0xc8edf0, 0x75b7c8, 0x4b8fa8, 0xa2d5dd);
    const copper = palette(0xe4a168, 0x965039, 0x733e34, 0xbc743e);
    const outline = ink(0x202838);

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
        const arm = (start, width) => [
            [x * start - nx * width, z * start - nz * width],
            [x - nx * width, z - nz * width],
            [x + nx * width, z + nz * width],
            [x * start + nx * width, z * start + nz * width],
        ];
        solid(body, arm(0.13, 1.3), -0.75, 0.65, carbon);
        solid(body, arm(0.35, 0.56), 0.65, 0.86, edge);
        solid(body, octagon(x, z, 2.85), -0.8, 0.55, black);
        solid(body, octagon(x, z, 2.4), 0.55, 1.65, copper);
        solid(body, octagon(x, z, 2.49), 1.65, 3.25, carbon);
        solid(body, octagon(x, z, 1.83), 3.25, 3.5, alloy);
        solid(body, octagon(x, z, 0.9), 4.65, 5.2, alloy);
    }

    const frame = [[-3.1, -8.7], [3.1, -8.7], [4.6, -6.7], [4.6, 6.8],
        [2.9, 8.7], [-2.9, 8.7], [-4.6, 6.8], [-4.6, -6.7]];
    solid(body, frame, -1.05, 0.3, carbon);
    box(-3.55, 3.55, -5.8, 4.5, 0.3, 3.6, black);
    box(-3.85, 3.85, -4.7, 3.7, 1.25, 1.75, glass);
    box(-3.85, 3.85, -4.15, 3.25, 2.4, 2.95, edge);
    for (const x of [-3.35, 3.35]) {
        for (const z of [-6.25, 5.8]) {
            solid(body, octagon(x, z, 0.64), 0.3, 4.3, alloy);
        }
    }
    solid(body, frame, 3.5, 4.35, carbon);
    box(-3.45, 3.45, -6.45, 2.9, 4.36, 7.7, pack);
    box(-3.11, 3.11, -6.05, 2.53, 7.7, 8, pack);
    box(-3.49, 3.49, -6.2, -4.95, 4.5, 7.83, orange);
    box(-3.62, 3.62, -2.72, -0.95, 3.75, 8.25, black);
    box(1.45, 3.82, -2.66, -1.04, 8.25, 8.62, alloy);
    box(-2.83, 0.55, 0.12, 1.84, 8, 8.06, amber);
    box(-1.35, 1.05, -8.25, -6.35, 4.3, 5.38, orange);

    // Bumper cheeks frame an octagonal FPV lens; the glass sits inside its hood.
    for (const x of [-3.3, 3.3]) {
        box(x - 0.73, x + 0.73, 5.2, 8.72, 0.1, 5.65, carbon);
        box(x - 0.78, x + 0.78, 7.86, 8.9, 2.35, 4.2, orange);
    }
    box(-2.82, 2.82, 5.45, 8.45, 0.65, 5.8, black);
    solid(body, octagon(0, 3.23, 2.45), 8.43, 9.77, edge, true);
    solid(body, octagon(0, 3.23, 1.88), 9.77, 9.94, black, true);
    solid(body, octagon(0, 3.23, 1.34), 9.94, 10.02, glass, true);
    solid(body, octagon(-0.4, 3.65, 0.46), 10.02, 10.08, glint, true);
    box(-2.6, 2.6, 8.25, 8.85, -0.85, -0.13, orange);

    solid(body, octagon(-1.85, -7.65, 0.58), 4.15, 9.8, black, false, -2.8);
    solid(body, octagon(-1.85, -10.45, 0.78), 9.6, 11.7, orange, false, -0.7);
    box(1.65, 2.55, -8.95, -7.15, 2.5, 3.45, glint);

    const prop = [[0.38, -0.45], [2.53, -1.17], [5.43, -1.36], [6.82, -0.66],
        [6.43, 0.07], [3.48, 0.49], [0.42, 0.38]];
    const stripe = [[2.24, -0.54], [5.46, -1.03], [6.43, -0.65], [5.22, -0.61]];
    for (let i = 0; i < 3; i++) {
        const c = Math.cos(i * TAU / 3);
        const s = Math.sin(i * TAU / 3);
        const turn = loop => loop.map(([x, z]) => [x * c - z * s, x * s + z * c]);
        solid(blade, turn(prop), 4.07, 4.54, orange);
        solid(blade, turn(stripe), 4.54, 4.62, amber);
    }
    solid(blade, octagon(0, 0, 1.14), 3.5, 4.7, orange);

    const blur = [ink(0xef661d, 34), ink(0xffa144, 71)];
    for (let i = 0; i < 24; i++) {
        const a = i * TAU / 24;
        const b = (i + 1) * TAU / 24;
        const point = (r, angle) => [r * Math.cos(angle), 4.17, r * Math.sin(angle), 0, 0, 0];
        const face = [point(4.55, a), point(6.72, a), point(6.72, b), point(4.55, b)];
        wash.points.push(...face);
        wash.faces.push([blur[Number(i % 8 < 3)], face]);
    }

    let sprite, surface, image, pixels, depth;

    // A depth test keeps the arms, spinning blades and fine details in order at every yaw.
    function triangle(a, b, c, color, translucent) {
        const ax = a[3], ay = a[4];
        const bx = b[3] - ax, by = b[4] - ay;
        const cx = c[3] - ax, cy = c[4] - ay;
        const area = bx * cy - by * cx;
        if (Math.abs(area) < 0.001) return;
        const x0 = Math.max(0, Math.ceil(Math.min(ax, b[3], c[3]) - 0.5));
        const x1 = Math.min(SIZE - 1, Math.floor(Math.max(ax, b[3], c[3]) - 0.5));
        const y0 = Math.max(0, Math.ceil(Math.min(ay, b[4], c[4]) - 0.5));
        const y1 = Math.min(SIZE - 1, Math.floor(Math.max(ay, b[4], c[4]) - 0.5));
        const du = cy / area, dv = -by / area;
        const dzB = b[5] - a[5], dzC = c[5] - a[5];
        for (let y = y0; y <= y1; y++) {
            const py = y + 0.5 - ay;
            let u = (x0 + 0.5 - ax) * du - py * cx / area;
            let v = (x0 + 0.5 - ax) * dv + py * bx / area;
            for (let x = x0; x <= x1; x++, u += du, v += dv) {
                if (u < 0 || v < 0 || u + v > 1) continue;
                const index = y * SIZE + x;
                const z = a[5] + u * dzB + v * dzC;
                if (z <= depth[index] || (translucent && pixels[index])) continue;
                pixels[index] = color;
                if (!translucent) depth[index] = z;
            }
        }
    }

    function render(model, yaw, roll, offsetX = 0, offsetZ = 0, spin = 0, translucent = false) {
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const cr = Math.cos(roll), sr = Math.sin(roll);
        const cp = Math.cos(spin), sp = Math.sin(spin);
        for (const p of model.points) {
            const x = p[0] * cp - p[2] * sp + offsetX;
            const z = p[0] * sp + p[2] * cp + offsetZ;
            const right = x * c + z * s;
            const forward = z * c - x * s;
            const down = forward * 0.53 - p[1] * 0.848 + 2.5;
            p[3] = SIZE / 2 + SCALE * (right * cr - down * sr);
            p[4] = SIZE / 2 + SCALE * (right * sr + down * cr);
            p[5] = forward * 0.848 + p[1] * 0.53;
        }
        for (const [color, face] of model.faces) {
            for (let i = 1; i < face.length - 1; i++) {
                triangle(face[0], face[i], face[i + 1], color, translucent);
            }
        }
    }

    window.drawQuad = (ctx, x, y, width, yaw, bank, t) => {
        if (!(width > 0)) return;
        if (!surface) {
            sprite = document.createElement("canvas");
            sprite.width = sprite.height = SIZE;
            surface = sprite.getContext("2d");
            image = surface.createImageData(SIZE, SIZE);
            pixels = new Uint32Array(image.data.buffer);
            depth = new Float32Array(SIZE * SIZE);
        }
        pixels.fill(0);
        depth.fill(-Infinity);
        render(body, yaw, bank);
        motors.forEach(([mx, mz], i) => {
            const spin = t * TAU * 13 * Math.sign(mx * mz) + i * 0.37;
            render(blade, yaw, bank, mx, mz, spin);
        });
        for (let y = 1; y < SIZE - 1; y++) {
            for (let x = 1; x < SIZE - 1; x++) {
                const i = y * SIZE + x;
                if (!pixels[i] && (depth[i - 1] > -Infinity || depth[i + 1] > -Infinity ||
                    depth[i - SIZE] > -Infinity || depth[i + SIZE] > -Infinity)) pixels[i] = outline;
            }
        }
        for (const [mx, mz] of motors) render(wash, yaw, bank, mx, mz, 0, true);
        surface.putImageData(image, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, x - width / 2, y - width / 2, width, width);
        ctx.restore();
    };
})();
