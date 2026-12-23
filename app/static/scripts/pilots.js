(() => {
    const palette = {
        "#": "#17181d", d: "#25262e", b: "#383a44", s: "#515563", h: "#737987",
        v: "#252c39", r: "#4b5e71", m: "#323e50", a: "#a84b28", o: "#f88938", p: "#ffbe6e",
    };

    // Stub antennas, stepped upper shell, smoked faceplate and split foam skirt.
    const front = [
        "..###...........###....",
        "..#o#...........#o#....",
        "..#b#...........#b#....",
        "...##...........##.....",
        "..###################..",
        ".#hhhhhhhhhhhhhhhhhss#.",
        ".#hbbbbbbbbbbbbbbbsdd#.",
        "##bbvvvvvvvvvvvvvvvbd##",
        "#bbvvrrrvvvvvvvvvvvbbd#",
        "#bbvrrvvvvvvvvvmrvvbbd#",
        "#bbvvvvvvvvvvvmmvvvbbd#",
        "##bbbvvvvvvvvvvvbbbdd##",
        ".#obbbbaopobbbbddddod#.",
        "..########..#########..",
    ];
    const hinge = [
        "....##",
        "..#ss#",
        ".#sbb#",
        "#bddb#",
        "#opab#",
        "#oadb#",
        "#bddb#",
        ".#dbb#",
        "..####",
    ];
    const strap = [
        ".########",
        "#sssbbbbb",
        "#bbbbdddd",
        "#dddddddd",
        ".########",
    ];

    function paint(ctx, art, x, y, width, step, rise = 0) {
        const unit = width / art[0].length;
        for (const [row, line] of art.entries()) {
            for (let col = 0; col < line.length; col++) {
                if (line[col] === ".") continue;
                const left = Math.round(x + col * unit);
                const right = Math.round(x + (col + 1) * unit);
                const top = y - rise * col / line.length;
                ctx.fillStyle = palette[line[col]];
                ctx.fillRect(left, Math.round(top + row * step), right - left,
                    Math.round(top + (row + 1) * step) - Math.round(top + row * step));
            }
        }
    }

    function prepare(images) {
        return images.map((image, style) => {
            const sheet = document.createElement("canvas");
            sheet.width = image.width;
            sheet.height = image.height;
            const ctx = sheet.getContext("2d");
            ctx.drawImage(image, 0, 0);
            const w = sheet.width / 13;
            const h = sheet.height / 5;

            for (let pose = 0; pose < 65; pose++) {
                const turn = pose - 32;
                const yaw = Math.abs(turn) / 32;
                // Follow the eye landmarks in portraits.py through the turn.
                // Coordinates include the transparent gutter in each baked cell.
                const travel = 38 * yaw;
                const width = 73 - 30 * yaw ** 1.4;
                const left = 66 + travel - width / 2;
                const top = 41 - (style === 2 ? 6 : 0);

                ctx.save();
                ctx.translate((pose % 13) * w, Math.floor(pose / 13) * h);
                if (turn < 0) {
                    ctx.translate(w, 0);
                    ctx.scale(-1, 1);
                }
                paint(ctx, strap, 24 - 3 * yaw, top + 22 + 3 * yaw, left - 19, 2.5, 3 * yaw);
                paint(ctx, strap, left + width - 5, top + 22 - 4 * yaw, Math.max(0, 11 - 28 * yaw), 2.5);
                paint(ctx, hinge, left - 4 - 15 * yaw, top + 15 + 2 * yaw, 10 + 16 * yaw, 2.6, 2 * yaw);
                paint(ctx, front, left, top, width, 3.2, 4 * yaw);
                ctx.restore();
            }
            return sheet;
        });
    }

    window.rainStyle = {
        layers: [
            { head: 26, speed: 0.66, share: 0.36 },
            { head: 32, speed: 0.84, share: 0.46 },
            { head: 40, speed: 1.02, share: 0.18 },
        ],
        count: (width, height) => Math.min(42, Math.max(7, Math.round(width * height / 35000))),
        fall: 130,
        prepare,
    };
})();
