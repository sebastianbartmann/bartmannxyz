"""Bake portrait turns offline: uv run --with opencv-python-headless python bartsim/portraits.py"""
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1] / "app/static/images/bartmann"
STEPS = 16
WIDTH = 160

# Corresponding landmarks in the three paintings, at half source resolution.
# Head contour, ears, hairline, brows, eyes, nose, cheeks, mouth and jaw.
POINTS = [
    [(128, 3), (138, 3), (143, 3)],
    [(65, 53), (64, 53), (61, 53)],
    [(190, 53), (191, 53), (185, 53)],
    [(69, 108), (78, 108), (90, 108)],
    [(77, 134), (91, 134), (102, 134)],
    [(193, 108), (190, 108), (198, 108)],
    [(128, 45), (147, 42), (157, 41)],
    [(81, 77), (102, 77), (121, 76)],
    [(174, 77), (182, 77), (188, 77)],
    [(102, 88), (134, 84), (155, 84)],
    [(151, 88), (177, 84), (190, 84)],
    [(104, 98), (137, 95), (158, 95)],
    [(150, 98), (178, 95), (191, 95)],
    [(128, 123), (160, 120), (188, 117)],
    [(84, 125), (101, 125), (124, 125)],
    [(171, 125), (185, 125), (194, 125)],
    [(128, 145), (155, 142), (179, 142)],
    [(102, 144), (132, 141), (157, 141)],
    [(153, 144), (178, 141), (192, 141)],
    [(128, 181), (149, 181), (170, 181)],
    [(89, 160), (108, 160), (126, 160)],
    [(167, 160), (181, 160), (193, 160)],
]


def kernel(a, b):
    r = ((a[:, None] - b) ** 2).sum(axis=2)
    return r * np.log(r + 1e-8)


def warp(a, b, t, grid):
    """Fit a smooth thin-plate spline from the intermediate pose to each source."""
    p = a + t * (b - a)
    affine = np.c_[np.ones(len(p)), p]
    matrix = np.block([[kernel(p, p) + np.eye(len(p)) * 14, affine],
                       [affine.T, np.zeros((3, 3))]])
    weights = np.linalg.solve(matrix, np.vstack([b - a, np.zeros((3, 2))]))
    return np.c_[kernel(grid, p), np.ones(len(grid)), grid] @ weights


def align(left, right, t, grid):
    """Match small features missed by the landmarks before combining the paintings."""
    def gray(frame):
        return cv2.cvtColor(frame, cv2.COLOR_BGRA2GRAY).astype(np.uint8)

    def refine(src, dst, fraction):
        flow = cv2.calcOpticalFlowFarneback(gray(src), gray(dst), None, .5, 3, 17, 4, 5, 1.2, 0)
        flow = cv2.GaussianBlur(flow, (0, 0), 1.6).clip(-13, 13)
        uv = grid - flow * fraction
        return cv2.remap(src, uv, None, cv2.INTER_LINEAR)

    a = refine(left, right, t)
    b = refine(right, left, 1 - t)
    # Keep one dominant texture except near the midpoint of the turn.
    weight = t * t * (3 - 2 * t)
    frame = cv2.addWeighted(a, 1 - weight, b, weight, 0)
    # Interpolate the silhouette by distance, not opacity: separated contours
    # would otherwise show a transparent copy of the other ear or braid.
    def distance(image):
        mask = (image[:, :, 3] >= 128).astype(np.uint8)
        return cv2.distanceTransform(mask, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - mask, cv2.DIST_L2, 5)

    contour = (1 - t) * distance(a) + t * distance(b)
    frame[:, :, :3] *= 255 / np.maximum(frame[:, :, 3:], 1)
    frame[:, :, 3] = 255 * (contour > 0)
    frame[contour <= 0] = 0
    return frame


def bake(style):
    points = np.array(POINTS, dtype=float)
    if style == "braids":
        points[9:19, :, 1] -= 9
        points = np.concatenate([points[:19], [
            [(87, y), (104, y), (139, y)] for y in (159, 220, 274)
        ] + [
            [(128, y), (149, y), (175, y)] for y in (156, 233, 290)
        ] + [
            [(168, y), (182, y), (195, y)] for y in (159, 220, 274)
        ]])
    elif style == "full":
        points[19:] = [[(128, 204), (149, 204), (172, 204)],
                       [(74, 151), (88, 151), (105, 151)],
                       [(181, 151), (193, 151), (201, 151)]]
    points = np.concatenate([points, [
        [(83, 22), (81, 22), (80, 22)],
        [(174, 22), (175, 22), (169, 22)],
        [(67, 82), (63, 82), (57, 82)],
        [(187, 82), (191, 82), (196, 82)],
        [(192, 120), (190, 120), (201, 120)],
        [(78, 124), (79, 124), (69, 124)],
    ]])
    images = []
    for i in range(3):
        image = cv2.imread(str(ROOT / f"{style}-{i}.webp"), cv2.IMREAD_UNCHANGED).astype(np.float32)
        image[:, :, :3] *= image[:, :, 3:] / 255
        images.append(image)
    height = images[0].shape[0] // 2
    grid = np.mgrid[:height, :WIDTH][::-1].transpose(1, 2, 0).astype(np.float32)
    local = grid.copy()
    grid[:, :, 0] += 48
    # Evaluate the smooth motion field on a coarse grid, then upsample the offsets.
    coarse = grid[2::4, 2::4].reshape(-1, 2)
    frames = []
    for n in range(-2 * STEPS, 2 * STEPS + 1):
        i = min(abs(n) // STEPS, 1)
        t = abs(n) / STEPS - i
        a, b = points[:, i].copy(), points[:, i + 1].copy()
        if n < 0:
            a[:, 0] = 256 - a[:, 0]
            b[:, 0] = 256 - b[:, 0]
        offset = warp(a, b, t, coarse).reshape(-1, WIDTH // 4, 2)
        delta = cv2.resize(offset.astype(np.float32), (WIDTH, height), interpolation=cv2.INTER_CUBIC)

        def sample(index, factor):
            uv = (grid + delta * factor) * 2 + .5
            if n < 0 and index:
                uv[:, :, 0] = 511 - uv[:, :, 0]
            return cv2.remap(images[index], uv, None, cv2.INTER_LINEAR)

        frame = align(sample(i, -t), sample(i + 1, 1 - t), t, local)
        frame = cv2.resize(frame, (120, round(height * .75)), interpolation=cv2.INTER_AREA)
        frame[:, :, :3] *= 255 / np.maximum(frame[:, :, 3:], 1)
        frame = frame.clip(0, 255).astype(np.uint8)
        # A transparent gutter keeps browser downsampling from reading adjacent poses.
        frames.append(np.pad(frame, ((6, 6), (6, 6), (0, 0))))
    sheet = np.vstack([np.hstack(frames[i:i+13]) for i in range(0, len(frames), 13)])
    cv2.imwrite(str(ROOT / f"turn-{style}.webp"), sheet, [cv2.IMWRITE_WEBP_QUALITY, 83])


if __name__ == "__main__":
    for style in ("clean", "full", "braids"):
        bake(style)
