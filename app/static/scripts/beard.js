(() => {
    const width = 64;
    const height = 96;
    const eyeLine = 23;
    const minX = -23, maxX = 23;
    const minY = -26, maxY = 62;
    const minZ = -21, maxZ = 25;
    const nx = maxX - minX, nz = maxZ - minZ;
    const layer = nx * nz;
    const models = new Map();
    let image;
    let pixels;

    // Each row describes the skull from ear to ear and crown to chin.
    // The front narrows towards the temples and the back rounds into the neck.
    const skull = [
        [-22, 3, 0, 7], [-20, 9, 4, 12], [-17, 13, 8, 15],
        [-12, 15, 11, 16], [-7, 15.6, 12, 16.4], [-2, 15.3, 11.8, 16.3],
        [3, 16.2, 12, 15], [7, 15.5, 12, 13.6], [11, 14.5, 11.4, 11.8],
        [15, 13.5, 11.8, 9.6], [19, 12.2, 12.2, 7],
        [22, 10.1, 11.6, 5], [24, 8.0, 9.2, 3.4], [25, 0, 6, 1],
    ];
    const nose = [[-7, 0], [-4, 1.8], [0, 3.5], [4, 5.5], [6.5, 6.7], [8, 5.5], [9.5, 2], [11, 0]];
    const rgb = (r, g, b) => [r, g, b];
    const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
    const mix = (a, b, t) => a + (b - a) * t;
    const sq = x => x * x;
    const bell = (x, y) => Math.exp(-x * x - y * y);
    const oval = (x, y, z) => x * x + y * y + z * z;
    const grain = (x, y, z) => {
        const n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 144664877);
        return (Math.imul(n ^ (n >>> 13), 1274126177) >>> 24) / 255;
    };

    function profile(rows, y, column) {
        if (y < rows[0][0] || y > rows.at(-1)[0]) return 0;
        const end = rows.findIndex(row => row[0] >= y);
        if (end === 0) return rows[0][column];
        const a = rows[end - 1], b = rows[end];
        return mix(a[column], b[column], (y - a[0]) / (b[0] - a[0]));
    }

    function face(x, y, front, w, noseHeight) {
        const a = Math.abs(x);
        const edge = a / w;
        const socket = bell((a - 7.6) / 3.6, (y - 0.4) / 3);
        const cheek = bell((a - 10) / 4.3, (y - 5.5) / 4);
        const brow = bell((a - 7) / 4.5, (y + 3.8) / 1.8);
        const bridge = Math.exp(-sq((x - 0.2) / (1.75 + 0.14 * Math.max(y, 0))));
        const wings = bell((a - 2.25) / 1.25, (y - 7.4) / 1.35);
        return mix(front, -2, 0.45 * sq(edge) + 0.55 * edge ** 6)
            + 1.6 * cheek - 1.65 * socket + 0.5 * brow
            + noseHeight * bridge + 1.95 * wings
            + 0.8 * bell(x / 4.7, (y - 14) / 2.5);
    }

    function skin(x, y, z, surface, ear, noise) {
        const a = Math.abs(x);
        const warmth = bell((a - 10) / 4, (y - 6.4) / 3.6);
        const plane = (z - 7) * 0.86 - Math.max(0, x) * 1.35
            + 17 * bell((x + 5.5) / 10, (y + 9) / 10)
            + 18 * bell((x + 1.1) / 2.35, (y - 5) / 5.6)
            + 8 * bell((a - 9.5) / 4.5, (y - 5.1) / 2.5)
            + 7 * bell((x + 3.4) / 6, (y - 19) / 4)
            - 17 * bell((a - 7.5) / 4.5, (y + 0.1) / 2.3)
            - 12 * bell((a - 12.5) / 3.7, (y - 13) / 5.3)
            - 9 * bell(x / 4, (y - 17.4) / 0.95);
        const value = plane + (noise - 0.5) * 8;
        if (ear) {
            const fold = bell((a - 17) / 1.75, (y - 3.4) / 3.5);
            return rgb(199 + value - 49 * fold, 126 + value - 46 * fold, 98 + value - 35 * fold);
        }
        if (z > 3 && z >= surface - 1.3) {
            const browY = -3.2 - 0.90 * Math.sin(clamp((a - 3.4) / 9.1, 0, 1) * Math.PI)
                + Math.max(0, a - 11.6) * 0.54;
            if (a > 3.1 && a < 13.5 && Math.abs(y - browY) < (a < 11.5 ? 0.80 : 0.56)) {
                return rgb(84 + value, 53 + value, 42 + value);
            }

            const eyeX = a - 7.8 + (x < 0 ? 0.18 : -0.12);
            const eyeY = y + eyeX * 0.1;
            const opening = 1.10 * (1 - sq(eyeX / 4.15));
            if (opening > 0 && eyeY > -opening - 0.5 && eyeY < opening) {
                const iris = Math.abs(x - (x < 0 ? -7.65 : 7.65));
                if (eyeY < -0.65 * opening || iris < 0.7 && eyeY < 0.6) return rgb(50, 37, 32);
                if (iris < 1.75) {
                    if (x + (x < 0 ? 7.65 : -7.65) < -0.65 && eyeY < 0.35) return rgb(240, 227, 188);
                    return rgb(112 + value, 119 + value, 91 + value);
                }
                return rgb(218 + value, 201 + value, 178 + value);
            }
            if (opening > 0 && eyeY < opening + 0.75 && eyeY > 0) {
                return rgb(172 + value, 108 + value, 86 + value);
            }

            if (oval((a - 2.3) / 1.23, (y - 8.2) / 0.79, (z - surface) / 1.4) < 1) {
                return rgb(124 + value, 76 + value, 58 + value);
            }

            const smile = 14.9 - 0.033 * x * x + 0.19 * Math.cos(0.94 * x);
            const lip = y - smile;
            if (a < 6.4 && Math.abs(lip) < 0.56) return rgb(102 + value, 54 + value, 46 + value);
            if (a < 5.7 && lip > 0 && lip < 1.75 - a * 0.18) {
                return rgb(207 + value, 124 + value, 108 + value);
            }
            if (a < 5.3 && lip < 0 && lip > -1.32 + a * 0.13) {
                return rgb(180 + value, 99 + value, 87 + value);
            }
            if (Math.abs(x + 2.5) < 0.51 && Math.abs(y - 20.5) < 0.51) {
                return rgb(142 + value, 86 + value, 62 + value);
            }
        }
        return rgb(220 + value + 8 * warmth, 155 + value - 8 * warmth, 122 + value - 5 * warmth);
    }

    function hair(x, y, z, noise, beard = false) {
        const sweep = beard
            ? Math.sin(Math.abs(x) * 1.35 + y * 0.76 + z * 0.32)
            : Math.sin((z + 0.70 * x + 0.022 * x * x - 0.85 * y) * 1.44);
        const lit = -x * 0.95 - y * (beard ? 0.25 : 0.59) + z * 0.46;
        const contrast = beard ? 14 : 14 - 6 * clamp((Math.abs(x) - 8) / 8, 0, 1);
        const strand = (noise - 0.5) * 15 + Math.sign(sweep) * sweep * sweep * contrast + lit;
        return beard ? rgb(89 + strand, 55 + strand * 0.77, 43 + strand * 0.62)
            : rgb(94 + strand, 59 + strand * 0.73, 45 + strand * 0.57);
    }

    function braid(x, y, z, noise, middle) {
        const start = middle ? 25 : 20;
        const end = middle ? 58 : 49;
        if (y < start || y > end) return null;
        const t = (y - start) / (end - start);
        const cx = middle ? 0.4 + Math.sin(t * 3.5) * 0.7 : 10.1 + 1.5 * Math.sin(t * 3.4) - 1.7 * t;
        const cz = middle ? 13 + t * 5 : 10 + t * 4;
        const dx = (middle ? x : Math.abs(x)) - cx;
        const dz = z - cz;
        const cuff = Math.abs(y - (middle ? 51 : 41)) < 1.6 || !middle && Math.abs(y - 25) < 1.1;
        const radius = mix(middle ? 5.6 : 4.0, middle ? 2.8 : 2.4, t);
        if (cuff && dx * dx + sq(dz * 1.07) < sq(radius * 1.12)) {
            const glint = dz * 11 - dx * 7 - 17 * Math.abs(y % 2 - 0.5) + noise * 9;
            return rgb(190 + glint, 126 + glint, 59 + glint * 0.75);
        }

        let nearest = Infinity;
        let fiber = 0;
        for (let strand = 0; strand < 3; strand++) {
            const turn = (y - start) * 0.35 + strand * 2 * Math.PI / 3;
            const offsetX = Math.cos(turn), offsetZ = Math.sin(turn);
            const dist = sq(dx - 0.38 * radius * offsetX) + sq(dz - 0.38 * radius * offsetZ);
            if (dist >= nearest) continue;
            nearest = dist;
            fiber = offsetZ * 22 + offsetX * 10 + Math.cos(dx * 2 - offsetZ * 3) * 6;
        }
        const tip = clamp((end - y) / 4.5, 0.12, 1);
        if (nearest > sq(radius * 0.72 * tip)) return null;
        const value = fiber + 5.6 * dz - 1.6 * (middle ? x : dx) + (noise - 0.5) * 9;
        return rgb(104 + value, 65 + value * 0.76, 48 + value * 0.57);
    }

    function pack(color) {
        return (clamp(color[0], 1, 255) << 16) | (clamp(color[1], 0, 255) << 8) | clamp(color[2], 0, 255);
    }

    function makeModel(style) {
        const model = new Uint32Array(layer * (maxY - minY));
        for (let iy = minY; iy < maxY; iy++) {
            const y = iy + 0.5;
            const w = profile(skull, y, 1);
            const front = profile(skull, y, 2);
            const back = profile(skull, y, 3);
            const noseHeight = profile(nose, y, 1);
            for (let ix = minX; ix < maxX; ix++) {
                const x = ix + 0.5;
                const a = Math.abs(x);
                const surface = a < w ? face(x, y, front, w, noseHeight) : -Infinity;
                const rear = -2 - back * Math.sqrt(Math.max(0, 1 - sq(a / w)));
                const hairline = -14.1 + 3.1 * bell((a - 12) / 2.75, 0) + 0.09 * x;
                for (let iz = minZ; iz < maxZ; iz++) {
                    const z = iz + 0.5;
                    const noise = grain(ix, iy, iz);
                    const scalp = oval(x / 16.5, (y + 8.35 - 0.17 * Math.max(0, -z)) / 13.5, (z + 2.7) / 17.8);
                    const wave = 0.023 * Math.cos((z + 0.62 * x - 0.76 * y) * 1.35);
                    const quiff = oval((x + 2.8 + (z - 3) * 0.47) / 11.3,
                        (y + 16.0 + 0.13 * z) / 4.9, (z - 3) / 10.4);
                    const clipped = hairline + clamp((10.5 - z) * 1.30, 0, 22)
                        + (z < -4 ? (a - 11.5) * 0.23 : 0);
                    const sideburn = y > -7.5 && y < 0.8 && a > 13.9 && a < 16
                        && z > 1.8 && z < 5.4 - (y + 2) * 0.2;
                    const head = a < w && z > rear && z < surface;
                    const ear = oval((a - 16.6) / 3, (y - 3.0 - 0.43 * (z + 1)) / 5.8, (z + 0.2) / 3.6) < 1;
                    const shortHair = (scalp < 1 + wave || head) && y < clipped;
                    const longHair = quiff < 1 + 2.7 * wave;
                    let color = null;
                    if (ear || head) color = skin(x, y, z, surface, ear && !head, noise);
                    if (shortHair || longHair || sideburn) {
                        const roots = hair(x, y, z, noise);
                        const fade = longHair || sideburn ? 0 : clamp(1 - (clipped - y) / 3.5, 0, 1) * 0.62;
                        if (fade && !head && !ear) color = clipped - y > 1 ? roots : null;
                        else if (fade) color = roots.map((value, i) => mix(value, color[i], fade));
                        else color = roots;
                    }

                    if (style !== 'clean' && y > 0) {
                        const jawFront = oval(x / 16.7, (y - 19) / 13.9,
                            (z - 7.7 - 0.16 * (y - 18)) / 11.6);
                        const jawSide = oval((a - 13.4) / 3.0, (y - 10.1) / 10.4,
                            (z - 5.8) / 7.8);
                        const boundary = 18.9 - 0.029 * x * x - 5.1 * bell((a - 13.0) / 4.6, 0);
                        const whiskers = 0.024 * Math.sin(x * 2.4 - y * 1.1 + z * 1.9) + 0.024 * noise;
                        const beard = y > boundary && (jawFront < 1 + whiskers || jawSide < 1);
                        const moustacheY = 10.8 + 0.08 * a + 0.056 * a * a;
                        const moustache = a < 9 && oval(a / 9.5, (y - moustacheY) / 2.65,
                            (z - (14.2 - a * 0.26)) / 2.7) < 1;
                        if (beard || moustache) color = hair(x, y, z, noise, true);
                        if (style === 'viking') {
                            color = braid(x, y, z, noise, true) || braid(x, y, z, noise, false) || color;
                        }
                    }
                    if (color) model[(iy - minY) * layer + (iz - minZ) * nx + ix - minX] = pack(color);
                }
            }
        }
        return model;
    }

    function trace(model, ox, oy, oz, dx, dy, dz, ix, iy, iz, sx, sy, sz) {
        // Clip the ray to the grid, then visit only the cells it crosses.
        const ax = (minX - ox) * ix, bx = (maxX - ox) * ix;
        const ay = (minY - oy) * iy, by = (maxY - oy) * iy;
        const az = (minZ - oz) * iz, bz = (maxZ - oz) * iz;
        const tx = Math.min(ax, bx), ty = Math.min(ay, by), tz = Math.min(az, bz);
        const entry = Math.max(tx, ty, tz) + 0.00001;
        const exit = Math.min(Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
        if (entry >= exit) return 0;

        const x = Math.floor(ox + entry * dx);
        const y = Math.floor(oy + entry * dy);
        const z = Math.floor(oz + entry * dz);
        let index = (y - minY) * layer + (z - minZ) * nx + x - minX;
        let nextX = (x + (sx > 0 ? 1 : 0) - ox) * ix;
        let nextY = (y + (sy > 0 ? 1 : 0) - oy) * iy;
        let nextZ = (z + (sz > 0 ? 1 : 0) - oz) * iz;
        const stepX = sx * ix, stepY = sy * iy, stepZ = sz * iz;
        let light = tx > ty && tx > tz ? 0.90 : 1;
        while (true) {
            const color = model[index];
            if (color) {
                const r = Math.min(255, ((color >> 16) & 255) * light);
                const g = Math.min(255, ((color >> 8) & 255) * light);
                const b = Math.min(255, (color & 255) * light);
                return (255 << 24) | (b << 16) | (g << 8) | r;
            }
            if (nextX <= nextY && nextX <= nextZ) {
                if (nextX >= exit) return 0;
                nextX += stepX;
                index += sx;
                light = sx > 0 ? 1.02 : 0.89;
            } else if (nextY < nextZ) {
                if (nextY >= exit) return 0;
                nextY += stepY;
                index += sy * layer;
                light = sy > 0 ? 1.07 : 0.84;
            } else {
                if (nextZ >= exit) return 0;
                nextZ += stepZ;
                index += sz * nx;
                light = sz < 0 ? 1 : 0.92;
            }
        }
    }

    window.voxelHead = (style, yaw, pitch = 0) => {
        const name = style === 'full' || style === 'viking' ? style : 'clean';
        let model = models.get(name);
        if (!model) {
            model = makeModel(name);
            models.set(name, model);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!image) {
            image = ctx.createImageData(width, height);
            pixels = new Uint32Array(image.data.buffer);
        }
        const c = Math.cos(yaw), s = Math.sin(yaw);
        const cp = Math.cos(pitch), sp = Math.sin(pitch);
        const dx = s * cp || 1e-10, dy = sp || 1e-10, dz = -c * cp || 1e-10;
        const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
        const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
        // A little vertical clearance keeps the crown in frame as pitch reveals it.
        const tiltPadding = 8.5 * Math.abs(sp);
        for (let py = 0; py < height; py++) {
            const v = py + 0.5 - eyeLine - tiltPadding;
            const ox = -72 * dx - s * sp * v;
            const oy = -72 * dy + cp * v;
            const oz = 1 - 72 * dz + c * sp * v;
            for (let px = 0; px < width; px++) {
                const u = px - width / 2 + 0.5;
                pixels[py * width + px] = trace(model, ox + c * u, oy, oz + s * u,
                    dx, dy, dz, ix, iy, iz, sx, sy, sz);
            }
        }
        ctx.putImageData(image, 0, 0);
        return canvas;
    };
})();
