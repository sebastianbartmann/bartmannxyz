(() => {
    const models = new WeakMap();
    const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
    const mix = (a, b, t) => a + (b - a) * t;
    const ease = (start, end, value) => {
        const t = clamp((value - start) / (end - start), 0, 1);
        return t * t * (3 - 2 * t);
    };
    const roundness = (x) => Math.sqrt(Math.max(0, 1 - x * x));
    const bump = (distance, radius) => Math.exp(-((distance / radius) ** 2));

    function canvasOf(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        return canvas;
    }

    function buildModel(image, width, height) {
        const front = canvasOf(width, height);
        const context = front.getContext('2d');
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, width, height);
        const scale = width / 512;
        const opaque = (x, y) => data[(y * width + x) * 4 + 3] !== 0;
        // The three-strand portrait is the one with gaps on both sides of the
        // center braid here. The other beards curl around a single volume.
        const braidRow = Math.round(500 * scale);
        const braided = braidRow < height && !opaque(Math.round(201 * scale), braidRow)
            && !opaque(Math.round(311 * scale), braidRow)
            && [169, 256, 342].every((x) => opaque(Math.round(x * scale), braidRow));

        const rows = [];
        for (let y = 0; y < height; y++) {
            let left = 0;
            let right = width - 1;
            while (left < width && !opaque(left, y)) left++;
            while (right > left && !opaque(right, y)) right--;
            rows.push({ left, right });
        }

        for (let y = 0; y < height; y++) {
            const row = rows[y];
            if (row.left === width) continue;

            const v = (y + 0.5) / scale;
            const bottom = height / scale;
            const beard = ease(247, 322, v);
            const fall = ease(280, bottom, v);
            // Pull the skull in behind the ears. Round off the step where the
            // ears meet the temple and where the beard takes over at the jaw.
            const ear = ease(169, 192, v) * (1 - ease(248, 274, v));
            const rimLeft = mix(row.left / scale, 155, ear);
            const rimRight = mix((row.right + 1) / scale, 357, ear);
            const middle = (rimLeft + rimRight) / 2;
            const radius = (rimRight - rimLeft) / 2;
            const base = mix(-14, 43, fall);
            const fullness = radius * mix(0.82, 0.53, beard);

            const braid = braided ? ease(320, 420, v) : 0;
            const looseBraids = ease(420, 465, v);
            const splitLeft = Math.round(202 * scale);
            const splitRight = Math.round(308 * scale);
            const strands = [];
            if (braid > 0) {
                const splits = [row.left, splitLeft, splitRight, row.right + 1];
                for (let i = 0; i < 3; i++) {
                    let start = Math.max(row.left, splits[i]);
                    let end = Math.min(row.right, splits[i + 1] - 1);
                    while (start < end && !opaque(start, y)) start++;
                    while (end > start && !opaque(end, y)) end--;
                    strands.push({
                        center: (start + end + 1) / (2 * scale),
                        radius: Math.max(0.5, (end - start + 1) / (2 * scale)),
                    });
                }
            }

            row.depth = new Float32Array(row.right - row.left + 1);
            for (let x = row.left; x <= row.right; x++) {
                const u = (x + 0.5) / scale;
                const face = u - 256;
                const cheek = Math.abs(face) - 60;
                const profile = (u - middle) / radius;
                let depth = base + fullness * roundness(profile);
                if (Math.abs(profile) > 1) {
                    // The pinna sits behind the cheek, with a little raised rim.
                    const outer = Math.abs(u - middle) - radius;
                    depth += (-0.85 * outer + 12 * bump(outer - 13, 9)) * ear;
                }
                // Brow ridge, recessed sockets, cheeks, bridge and tip of the nose.
                depth += bump(cheek + 15, 26) * (7 * bump(v - 161, 17) - 11 * bump(v - 187, 14));
                depth += 12 * bump(cheek, 25) * bump(v - 216, 26);
                depth += 16 * bump(face, 13) * bump(v - 208, 33);
                depth += 29 * bump(face, 19) * bump(v - 231, 15);
                depth += 10 * bump(Math.abs(face) - 18, 11) * bump(v - 240, 13);
                depth += 12 * bump(face, 57) * bump(v - 270, 24);
                if (braid > 0) {
                    const index = x < splitLeft ? 0 : x < splitRight ? 1 : 2;
                    const strand = strands[index];
                    // The middle braid bulges out of a continuous root before
                    // it hangs freely in front of one of the side strands.
                    const middleBraid = ease(202, 224, u) * (1 - ease(286, 308, u));
                    const root = 7 + 34 * mix(middleBraid, Number(index === 1), looseBraids);
                    const cylinder = root + 0.66 * strand.radius * roundness((u - strand.center) / strand.radius);
                    depth = mix(depth, cylinder, braid);
                }
                row.depth[x - row.left] = depth * scale;
            }
        }
        return { front, data, rows };
    }

    function render(model, yaw) {
        const { front, data, rows } = model;
        const { width, height } = front;
        const canvas = canvasOf(width, height);
        const context = canvas.getContext('2d');
        const output = context.createImageData(width, height);
        const sin = Math.sin(yaw);
        const cos = Math.cos(yaw);
        const center = width / 2;
        // Two horizontal samples retain diagonal edges without blurring the
        // original pixel art. Y is unchanged by rotation around the upright axis.
        const zBuffer = new Float32Array(width * 2);
        const colors = new Int32Array(width * 2);

        for (let y = 0; y < height; y++) {
            const { left, right, depth } = rows[y];
            if (!depth) continue;
            zBuffer.fill(-Infinity);
            colors.fill(-1);
            const rowStart = y * width;
            for (let x = left; x <= right; x++) {
                const pixel = (rowStart + x) * 4;
                if (!data[pixel + 3]) continue;
                const z = depth[x - left];
                const zLeft = x > left && data[pixel - 1] ? (z + depth[x - left - 1]) / 2 : z;
                const zRight = x < right && data[pixel + 7] ? (z + depth[x - left + 1]) / 2 : z;
                const xLeft = x - center;
                const xRight = xLeft + 1;
                const a = center + cos * xLeft + sin * zLeft;
                const b = center + cos * xRight + sin * zRight;
                const start = Math.max(0, Math.ceil(2 * Math.min(a, b) - 0.5));
                const end = Math.min(width * 2, Math.ceil(2 * Math.max(a, b) - 0.5));
                for (let sample = start; sample < end; sample++) {
                    const t = ((sample + 0.5) / 2 - a) / (b - a);
                    const cameraDepth = cos * mix(zLeft, zRight, t) - sin * (xLeft + t);
                    if (cameraDepth <= zBuffer[sample]) continue;
                    zBuffer[sample] = cameraDepth;
                    colors[sample] = pixel;
                }
            }
            for (let x = 0; x < width; x++) {
                const first = colors[2 * x];
                const second = colors[2 * x + 1];
                const alphaA = first < 0 ? 0 : data[first + 3];
                const alphaB = second < 0 ? 0 : data[second + 3];
                const alpha = alphaA + alphaB;
                if (!alpha) continue;
                const a = Math.max(first, 0);
                const b = Math.max(second, 0);
                const dest = (rowStart + x) * 4;
                for (let channel = 0; channel < 3; channel++) {
                    output.data[dest + channel] = (data[a + channel] * alphaA + data[b + channel] * alphaB) / alpha;
                }
                output.data[dest + 3] = alpha / 2;
            }
        }
        context.putImageData(output, 0, 0);
        return canvas;
    }

    window.turnBeard = (image, yaw) => {
        const width = image.naturalWidth;
        const height = image.naturalHeight;
        if (!width || !height) throw new Error('turnBeard needs a loaded image');
        let model = models.get(image);
        const source = image.currentSrc || image.src;
        if (!model || model.source !== source || model.front.width !== width || model.front.height !== height) {
            model = buildModel(image, width, height);
            model.source = source;
            models.set(image, model);
        }
        const angle = clamp(yaw, -0.75, 0.75);
        return angle ? render(model, angle) : model.front;
    };
})();
