/* Sepia relief print: the painting controls how much ink each cut leaves behind. */
(() => {
    const freestyle = new URLSearchParams(location.search).get("heads") === "freestyle";
    const sheets = new WeakMap();
    const ink = [67, 39, 26];
    const paper = [249, 226, 180];
    const faceTone = freestyle ? .56 : .48;
    const clamp = value => Math.max(0, Math.min(1, value));

    function etch(image) {
        if (sheets.has(image)) return sheets.get(image);

        const { width, height } = image;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0);
        const pixels = ctx.getImageData(0, 0, width, height);
        const { data } = pixels;
        const poseWidth = width / 13;
        const poseHeight = height / 5;

        for (let y = 0, i = 0; y < height; y++) {
            const row = y % poseHeight;
            // Restart the cut in each pose so the grain stays put as the head turns.
            const curve = row * .68 + 7 * Math.sin(row / 26) + 8;
            for (let x = 0; x < width; x++, i += 4) {
                if (!data[i + 3]) continue;
                const column = x % poseWidth;
                const light = .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
                const density = clamp((205 - light) / 166);
                const groove = Math.abs((column + curve) % 12 - 6) / 6;
                const grain = (((column * 73 ^ row * 151) & 7) - 3.5) / 80;
                // Keep some continuous tone under the broad cuts for eyes and beard detail.
                const cut = clamp((density - groove + grain) * 7 + .5);
                const face = clamp(1 - Math.abs(row - 79) / 42);
                const coverage = density + (.76 - faceTone * face) * (cut - density);
                for (let channel = 0; channel < 3; channel++) {
                    data[i + channel] = paper[channel] + coverage * (ink[channel] - paper[channel]);
                }
            }
        }

        ctx.putImageData(pixels, 0, 0);
        sheets.set(image, canvas);
        return canvas;
    }

    window.rainStyle = {
        layers: [
            { head: freestyle ? 19 : 23, speed: .62, share: .42 },
            { head: freestyle ? 25 : 30, speed: .82, share: .43 },
            { head: freestyle ? 32 : 38, speed: 1, share: .15 },
        ],
        count: freestyle
            ? (width, height) => Math.min(72, Math.max(12, Math.round(width * height / 23500)))
            : (width, height) => Math.min(50, Math.max(8, Math.round(width * height / 34000))),
        fall: 132,
        prepare: images => images.map(etch),
    };
})();
