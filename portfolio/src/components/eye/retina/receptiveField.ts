// Balanced difference of two normalised Gaussians: a spatial teaching filter.
// Coordinates, widths and gain are illustrative; outputs are signed drive, not spikes.
export type LightPattern = "spot" | "dark" | "annulus" | "uniform";
const cells: { x: number; y: number; centre: number; surround: number }[] = [];
let centreTotal = 0;
let surroundTotal = 0;
const HALF_STEPS = 55;
const GRID_STEP = 2.75 / HALF_STEPS;
for (let iy = -HALF_STEPS; iy <= HALF_STEPS; iy++) {
	for (let ix = -HALF_STEPS; ix <= HALF_STEPS; ix++) {
		const x = ix * GRID_STEP;
		const y = iy * GRID_STEP;
		const r2 = x * x + y * y;
		const centre = Math.exp(-r2 / (2 * 0.22 ** 2));
		const surround = Math.exp(-r2 / (2 * 0.7 ** 2));
		cells.push({ x, y, centre, surround });
		centreTotal += centre;
		surroundTotal += surround;
	}
}
const peakDog = 1 / centreTotal - 1 / surroundTotal;
/** Continuous radial Difference-of-Gaussians weight normalised to 1 at r = 0. */
export function dogWeight(radius: number) {
	const r = Number.isFinite(radius) ? Math.abs(radius) : 0;
	const r2 = r * r;
	const raw =
		Math.exp(-r2 / (2 * 0.22 ** 2)) / centreTotal -
		Math.exp(-r2 / (2 * 0.7 ** 2)) / surroundTotal;
	return raw / peakDog;
}
export function fieldResponse(pattern: LightPattern, position: number) {
	const x = Number.isFinite(position)
		? Math.max(-1.5, Math.min(1.5, position))
		: 0;
	let centre = 0;
	let surround = 0;
	for (const cell of cells) {
		const r = Math.hypot(cell.x - x, cell.y);
		const contrast =
			pattern === "uniform"
				? 1
				: pattern === "annulus"
					? Number(r >= 0.55 - 1e-12 && r <= 1.15 + 1e-12)
					: r <= 0.28 + 1e-12
						? pattern === "dark"
							? -1
							: 1
						: 0;
		centre += contrast * cell.centre;
		surround += contrast * cell.surround;
	}
	centre /= centreTotal;
	surround /= surroundTotal;
	const difference = centre - surround;
	const on = Math.abs(difference) < 1e-12 ? 0 : difference;
	return { x, centre, surround, on, off: on === 0 ? 0 : -on };
}
