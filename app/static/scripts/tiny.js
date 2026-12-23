window.rainStyle = {
    layers: [
        { head: 9, speed: 0.84, share: 0.32 },
        { head: 12, speed: 1, share: 0.49 },
        { head: 15, speed: 1.12, share: 0.19 },
    ],
    count(width, height) {
        return Math.min(240, Math.max(48, Math.round(width * height / 4600)));
    },
    fall: 165,
    prepare(images) {
        // Keep the face and beard distinct after downsampling without changing the silhouette.
        const contrast = Uint8ClampedArray.from({ length: 256 }, (_, value) => (value - 128) * 1.14 + 128);
        return images.map(image => {
            const sheet = document.createElement("canvas");
            sheet.width = image.width;
            sheet.height = image.height;
            const ctx = sheet.getContext("2d");
            ctx.drawImage(image, 0, 0);
            const pixels = ctx.getImageData(0, 0, sheet.width, sheet.height);
            const rgba = pixels.data;
            for (let i = 0; i < rgba.length; i += 4) {
                if (!rgba[i + 3]) continue;
                rgba[i] = contrast[rgba[i]];
                rgba[i + 1] = contrast[rgba[i + 1]];
                rgba[i + 2] = contrast[rgba[i + 2]];
            }
            ctx.putImageData(pixels, 0, 0);
            return sheet;
        });
    },
    velocity(h) {
        // Keep a slight shared slant while letting the wind and prop wash show through.
        h.vx = h.vx * 0.3 + h.vy * 0.12;
    },
};
