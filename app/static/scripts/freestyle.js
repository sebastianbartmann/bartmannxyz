(() => {
    const PERIOD = 15;
    const TAU = 2 * Math.PI;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const ease = (time, start, end) => {
        const u = clamp((time - start) / (end - start), 0, 1);
        return u * u * (3 - 2 * u);
    };

    const waypoint = (time, x, y, vx = 0, vy = 0) => ({ time, x, y, vx, vy });

    function plan(width, height, headline) {
        const { right, top, bottom, controlsTop } = headline;
        const center = width * .5;
        const baseSize = Math.min(148, width * .26, top * .78);
        const gap = controlsTop - bottom;
        const compact = gap < 32;
        const trickSize = compact ? baseSize * .82 : Math.min(baseSize * .84, gap * 1.32);
        const clearance = trickSize * .5 + 2;

        const farX = compact ? width * .69 : Math.min(width - clearance, right + clearance * 1.6);
        const backX = compact ? farX - Math.min(width * .17, 146) : width * .21;
        const runX = compact ? backX - Math.min(width * .07, 50) : width * .28;
        const run = farX - runX;
        const entryY = top * (compact ? .40 : .52);
        const underY = compact ? Math.min(top - clearance, top * .75)
            : bottom + gap * .44;
        const drop = underY - entryY;
        const back = farX - backX;
        const spinX = width * .61;
        const spinY = top * .49;

        return {
            baseSize,
            trickSize,
            path: [
                waypoint(0, center, top * .575),
                waypoint(1.65, width * .77, top * .42),
                waypoint(3.35, width * .23, top * .66),
                waypoint(4.85, spinX, spinY),
                waypoint(6.10, spinX, spinY),
                waypoint(7.50, runX, entryY),
                waypoint(8.75, farX - run * .21, entryY, run * .80),
                waypoint(9.17, farX - run * .035, entryY + drop * .16, run * .23, drop * .88),
                waypoint(9.53, farX, entryY + drop * .57, 0, drop * 1.20),
                waypoint(9.90, farX - back * .045, entryY + drop * .90, -back * .27, drop * .58),
                waypoint(10.24, farX - back * .24, underY, -back * .83),
                waypoint(10.82, farX - back * .80, underY, -back * .72),
                waypoint(11.25, backX, underY),
                waypoint(12.80, width * .26, top * .63),
                waypoint(13.73, width * .38, top * .46, width * .17),
                waypoint(PERIOD, center, top * .575),
            ],
        };
    }

    function position(path, time) {
        const index = path.findIndex(point => point.time >= time);
        if (index === 0) return path[0];
        const from = path[index - 1];
        const to = path[index];
        const span = to.time - from.time;
        const u = (time - from.time) / span;
        // Hermite interpolation carries momentum through the cut and dive.
        const mix = u * u * (3 - 2 * u);
        const leave = span * u * (1 - u) ** 2;
        const enter = span * u * u * (u - 1);
        return {
            x: from.x + (to.x - from.x) * mix + from.vx * leave + to.vx * enter,
            y: from.y + (to.y - from.y) * mix + from.vy * leave + to.vy * enter,
        };
    }

    const angleDelta = (target, current) => Math.atan2(Math.sin(target - current), Math.cos(target - current));
    const flights = new WeakMap();
    window.flyFreestyle = (drone, dt, time, width, height, headline, motion) => {
        let flight = flights.get(drone);
        if (!flight) {
            flight = { vx: 0, vy: 0 };
            flights.set(drone, flight);
        }
        if (flight.headline !== headline || flight.width !== width || flight.height !== height) {
            Object.assign(flight, plan(width, height, headline), { headline, width, height });
        }

        const t = time % PERIOD;
        if (dt > 0) {
            const previous = position(flight.path, (t - dt + PERIOD) % PERIOD);
            const target = position(flight.path, t);
            const vx = (target.x - previous.x) / dt;
            const vy = (target.y - previous.y) / dt;
            // Track the planned velocity; Blood's spring corrects displacement
            // and absorbs head collisions instead of snapping back onto the route.
            drone.vx = vx + motion.spring(previous.x - drone.x, drone.vx - flight.vx, dt);
            drone.vy = vy + motion.spring(previous.y - drone.y, drone.vy - flight.vy, dt);
            drone.x += drone.vx * dt;
            drone.y += drone.vy * dt;
            flight.vx = vx;
            flight.vy = vy;
        }

        const flat = ease(t, 4.48, 4.95) - ease(t, 5.91, 6.40);
        const matty = ease(t, 7.14, 7.83) - ease(t, 11.42, 12.30);
        const cruiseYaw = Math.atan(drone.vx / 130);
        const spinYaw = TAU * ease(t, 5, 5.86);
        const yaw = cruiseYaw * (1 - flat - matty) + spinYaw + Math.PI * .5 * matty;
        // Coast through inverted, then feed throttle in with the nose high
        // to send the quad backwards. Slow the last quarter-turn for the catch.
        const pitch = .20 * matty + (Math.PI * 1.55 - .20) * ease(t, 8.80, 10)
            + Math.PI * .45 * ease(t, 9.70, 11.20);
        const thrust = .48 + .11 * matty - .51 * ease(t, 8.72, 9.03)
            + .84 * ease(t, 9.58, 10.21) - .44 * ease(t, 10.66, 11.45);
        const bank = (Math.atan(drone.vx / 700) * .55 + Math.sin(t * TAU / 3) * .035) * (1 - flat - matty);
        const size = flight.baseSize + (flight.trickSize - flight.baseSize)
            * (ease(t, 7.30, 8.86) - ease(t, 11.26, 12.80));

        const turn = 1 - Math.exp(-25 * dt);
        drone.yaw += angleDelta(yaw, drone.yaw) * turn;
        drone.pitch ??= 0;
        drone.pitch += angleDelta(pitch, drone.pitch) * turn;
        drone.bank += (bank - drone.bank) * turn;
        drone.thrust = thrust;
        drone.size += (size - drone.size) * (drone.size === 0 ? 1 : 1 - Math.exp(-14 * dt));
    };
})();
