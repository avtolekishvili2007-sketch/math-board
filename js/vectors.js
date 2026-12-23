// Small helpers for points and directions in space.
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = a => Math.hypot(...a), unit = a => mul(a, 1 / (length(a) || 1)), between = (a, b, t) => add(a, mul(sub(b, a), t));
export const middleOf = pts => mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length);
export const RAD = Math.PI / 180;
