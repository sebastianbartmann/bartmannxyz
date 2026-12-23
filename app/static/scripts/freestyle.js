(() => {
    const PERIOD = 24;
    // Vary the approach to each trick. Ease back to real time before takeoff.
    const cruises = [[0, 4.5], [6.1, 8.6], [11.5, 14.6], [16, 19.3]];
    function advance(flight, dt) {
        let rate = 1;
        for (const [start, end] of cruises) {
            if (flight.t < start || flight.t >= end) continue;
            if (flight.start !== start) {
                flight.start = start;
                flight.pace = Math.random() * .8 - .4;
            }
            rate += flight.pace * Math.sin(Math.PI * (flight.t - start) / (end - start)) ** 2;
            break;
        }
        flight.t = (flight.t + dt * rate) % PERIOD;
    }
    const TAU = 2 * Math.PI;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const ease = (time, start, end) => {
        const u = clamp((time - start) / (end - start), 0, 1);
        return u * u * (3 - 2 * u);
    };

    const waypoint = (time, x, y, vx = 0, vy = 0) => ({ time, x, y, vx, vy });

    function plan(width, height, headline) {
        const { left, right, top, bottom, controlsTop } = headline;
        const center = width * .5;
        const baseSize = Math.min(148, width * .26, top * .78);
        const gap = controlsTop - bottom;
        const trickSize = Math.min(baseSize * .68, gap * 1.12);
        const closeSize = Math.min(322, width * .62, top * 1.22);
        const span = right - left;
        const entryY = top * .79;
        const underY = bottom + gap * .46;
        const drop = underY - entryY;
        const spinX = width * .61;
        const spinY = top * .49;
        const lift = Math.min(top * .32, (top - baseSize) * .38);
        const mid = top * .5;

        return {
            baseSize,
            trickSize,
            closeSize,
            path: [
                waypoint(0, center, top * .575),
                waypoint(1.65, width * .77, top * .42),
                waypoint(3.35, width * .23, top * .66),
                waypoint(4.85, spinX, spinY),
                waypoint(6.10, spinX, spinY),
                waypoint(7.50, center - span * .32, mid),
                // Fly toward the camera, pitch over, then sweep back under the name.
                waypoint(8.85, center + span * .06, entryY, span * .24, drop * .22),
                waypoint(9.38, center + span * .15, entryY + drop * .19, span * .09, drop * .64),
                waypoint(9.86, center + span * .13, entryY + drop * .74, -span * .22, drop * 1.22),
                waypoint(10.26, center, underY, -span * .37),
                waypoint(10.58, center - span * .105, underY - drop * .16, -span * .22, -drop * 1.08),
                waypoint(11.06, center - span * .14, entryY, span * .06, -drop * 1.54),
                waypoint(11.72, center, top * .51),
                waypoint(12.80, width * .26, top * .63),
                waypoint(14.55, width * .45, mid + lift * .45),
                waypoint(14.92, width * .47, mid, width * .06, -lift * 1.8),
                waypoint(15.34, width * .495, mid - lift * .38, width * .06),
                waypoint(15.76, width * .52, mid, width * .06, lift * 1.8),
                waypoint(16.12, width * .56, mid + lift * .35, width * .18),
                waypoint(17.55, width * .79, mid),
                waypoint(19.32, width * .36, mid + lift * .92),
                // Punch up, coast through the apex inverted, then catch the fall.
                waypoint(19.76, width * .36, mid, 0, -lift * 3.6),
                waypoint(20.27, width * .36, mid - lift * .92),
                waypoint(20.78, width * .36, mid, 0, lift * 3.6),
                waypoint(21.16, width * .36, mid + lift * .72),
                waypoint(22.65, width * .69, top * .46),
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
            flight = { vx: 0, vy: 0, t: 0 };
            flights.set(drone, flight);
        }
        if (flight.headline !== headline || flight.width !== width || flight.height !== height) {
            Object.assign(flight, plan(width, height, headline), { headline, width, height });
        }

        const before = flight.t;
        advance(flight, dt);
        const t = flight.t;
        if (dt > 0) {
            const previous = position(flight.path, before);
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
        const roll = ease(t, 14.28, 14.86) - ease(t, 15.8, 16.4);
        const flip = ease(t, 18.86, 19.46) - ease(t, 21.1, 21.72);
        const cruise = 1 - flat - matty - roll - flip;
        const cruiseYaw = Math.atan(drone.vx / 130);
        const spinYaw = TAU * ease(t, 5, 5.86);
        const yaw = cruiseYaw * cruise + spinYaw + Math.PI * .5 * flip
            + matty * (.38 - .31 * ease(t, 7.64, 8.78) + .64 * ease(t, 8.88, 9.64)
                - .78 * ease(t, 10.04, 11.48));
        // Coast through inverted, then feed throttle in with the nose high
        // to send the quad backwards. Slow the last quarter-turn for the catch.
        const pitch = .13 * matty + (Math.PI * 1.55 - .13) * ease(t, 8.85, 9.97)
            + Math.PI * .45 * ease(t, 9.86, 11.04) - TAU * ease(t, 19.74, 20.76);
        const pulse = (a, b, c, d) => ease(t, a, b) - ease(t, c, d);
        const thrust = .48 + .11 * matty - .51 * ease(t, 8.72, 9.03)
            + .84 * ease(t, 9.58, 10.21) - .33 * ease(t, 10.66, 11.45)
            + .38 * pulse(14.52, 14.72, 14.8, 14.92) - .42 * pulse(14.8, 14.92, 15.62, 15.76)
            + .32 * pulse(15.62, 15.76, 15.94, 16.12)
            + .52 * pulse(19.28, 19.5, 19.62, 19.76) - .44 * pulse(19.62, 19.76, 20.63, 20.78)
            + .48 * pulse(20.63, 20.78, 20.98, 21.2);
        const bank = (Math.atan(drone.vx / 700) * .55 + Math.sin(time * TAU / 3) * .035) * cruise
            - .29 * pulse(9.74, 10.28, 10.33, 10.91) + .17 * pulse(10.91, 11.46, 11.5, 12.2);
        // Reverse depth only after inversion. Switch layers in the clear gap
        // so the letters naturally occlude the return leg.
        const size = flight.baseSize + (flight.closeSize - flight.baseSize)
            * pulse(7.56, 8.94, 9.43, 10.09)
            + (flight.trickSize - flight.baseSize) * pulse(9.43, 10.09, 11.04, 12.24);
        drone.foreground = t > 7.5 && t < 10.26;

        const turn = 1 - Math.exp(-25 * dt);
        drone.yaw += angleDelta(yaw, drone.yaw) * turn;
        drone.pitch ??= 0;
        drone.pitch += angleDelta(pitch, drone.pitch) * turn;
        drone.axial ??= 0;
        drone.axial += angleDelta(TAU * ease(t, 14.91, 15.75), drone.axial) * turn;
        drone.bank += (bank - drone.bank) * turn;
        drone.thrust = thrust;
        drone.size += (size - drone.size) * (drone.size === 0 ? 1 : 1 - Math.exp(-14 * dt));
    };
})();
