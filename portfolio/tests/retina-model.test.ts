import { expect, test } from "bun:test";
import {
	createRetinalCup,
	updateRetinalCup,
} from "../src/components/eye/retina/retinaGeometry";
import {
	CUP_CENTRE_Z,
	CUP_RADIUS,
	cupPoint,
	layerBounds,
	receptorMosaic,
	samplingModel,
} from "../src/components/eye/retina/retinaModel";

test("retinal cup stays spherical at completion and reuses finite mesh buffers throughout construction", () => {
	const geometry = createRetinalCup(),
		positions = geometry.getAttribute("position");
	for (const value of [NaN, -1, 0, 0.5, 1, 2]) {
		updateRetinalCup(geometry, value);
		expect(geometry.getAttribute("position")).toBe(positions);
		expect([...positions.array].every(Number.isFinite)).toBe(true);
		expect(
			[...geometry.getAttribute("normal").array].every(Number.isFinite),
		).toBe(true);
	}
	for (const u of [0, 0.2, 0.7, 1])
		for (const a of [0, Math.PI / 2, Math.PI]) {
			const [x, y, z] = cupPoint(u, a, 1);
			expect(Math.hypot(x, y, z - CUP_CENTRE_Z)).toBeCloseTo(CUP_RADIUS, 10);
		}
	expect(cupPoint(0, 0, 1)[2]).toBeCloseTo(-18.4, 10);
	for (const badAngle of [NaN, Infinity, -Infinity]) {
		const pt = cupPoint(0.5, badAngle, 1);
		expect(pt.every(Number.isFinite)).toBe(true);
		expect(pt[0]).toBeCloseTo(cupPoint(0.5, 0, 1)[0], 10);
		expect(pt[1]).toBeCloseTo(cupPoint(0.5, 0, 1)[1], 10);
	}
	geometry.dispose();
});
test("layer profiles never cross, foveal centre retains outer bands, and parafoveal rim thickens", () => {
	for (const pit of [false, true])
		for (const separated of [false, true])
			for (let i = 0; i <= 100; i++) {
				const bands = layerBounds(-1 + i / 50, pit, separated);
				for (let j = 0; j < bands.length; j++) {
					expect(bands[j]!.top).toBeLessThanOrEqual(bands[j]!.bottom);
					if (j)
						expect(bands[j]!.top).toBeGreaterThanOrEqual(
							bands[j - 1]!.bottom - 1e-10,
						);
				}
			}
	const centre = layerBounds(0, true, false);
	for (let i = 0; i < 4; i++)
		expect(centre[i]!.top).toBeCloseTo(centre[i]!.bottom, 10);
	expect(centre[5]!.bottom - centre[5]!.top).toBeGreaterThan(0);
	const rim = layerBounds(0.55, true, false);
	const periphery = layerBounds(1, true, false);
	for (let i = 0; i < 4; i++)
		expect(rim[i]!.bottom - rim[i]!.top).toBeGreaterThan(
			periphery[i]!.bottom - periphery[i]!.top,
		);
	for (const bad of [NaN, Infinity, -Infinity]) {
		const bands = layerBounds(bad, true, false);
		expect(
			bands.every((b) => Number.isFinite(b.top) && Number.isFinite(b.bottom)),
		).toBe(true);
	}
});
test("alias alternative agrees at every receptor location including half-sample phase correction", () => {
	for (const count of [8, 16, 24, 32])
		for (const frequency of [1, 4, 7.5, 8, 12, 16, 20.5, 24])
			for (const phase of [0, Math.PI / 2, Math.PI, 2 * Math.PI]) {
				const m = samplingModel(frequency, count, phase);
				expect(Math.abs(m.alias)).toBeLessThanOrEqual(m.nyquist);
				for (const sample of m.samples) {
					expect(sample.value).toBeCloseTo(m.alternative(sample.x), 11);
					expect(sample.value).toBeGreaterThanOrEqual(0);
					expect(sample.value).toBeLessThanOrEqual(1);
				}
			}
	const m = samplingModel(NaN, Infinity, NaN);
	expect(m.samples.every((s) => Number.isFinite(s.value))).toBe(true);
});
test("the central mosaic is cone-only and both presets fit the instance allocation", () => {
	const central = receptorMosaic(true),
		outer = receptorMosaic(false);
	expect(central.rods.length).toBe(0);
	expect(outer.rods.length).toBeGreaterThan(outer.cones.length);
	expect(central.cones.length).toBeGreaterThan(outer.cones.length);
	for (const mosaic of [central, outer])
		for (const points of [mosaic.rods, mosaic.cones]) {
			expect(points.length).toBeLessThanOrEqual(441);
			expect(
				points.every(
					(p) => Number.isFinite(p.x + p.y) && Math.hypot(p.x, p.y) <= 4.7,
				),
			).toBe(true);
		}
});

test("cup has no collapsed pole triangles and normals face its receiving surface", () => {
	const geometry = createRetinalCup(),
		index = geometry.index!;
	const position = geometry.getAttribute("position"),
		normal = geometry.getAttribute("normal");
	for (const curvature of [0, 0.5, 1]) {
		updateRetinalCup(geometry, curvature);
		for (let i = 0; i < index.count; i += 3) {
			const a = index.getX(i),
				b = index.getX(i + 1),
				c = index.getX(i + 2);
			const ux = position.getX(b) - position.getX(a),
				uy = position.getY(b) - position.getY(a),
				uz = position.getZ(b) - position.getZ(a);
			const vx = position.getX(c) - position.getX(a),
				vy = position.getY(c) - position.getY(a),
				vz = position.getZ(c) - position.getZ(a);
			expect(
				Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx),
			).toBeGreaterThan(1e-6);
		}
		for (let i = 0; i < position.count; i++) {
			expect(
				Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)),
			).toBeCloseTo(1, 5);
			if (curvature === 1)
				expect(
					-position.getX(i) * normal.getX(i) -
						position.getY(i) * normal.getY(i) +
						(CUP_CENTRE_Z - position.getZ(i)) * normal.getZ(i),
				).toBeGreaterThan(0);
		}
	}
	geometry.dispose();
});

test("Nyquist samples depend on phase, DC fold is distinguished, and all exposed half-cycle steps match their aliases", () => {
	const boundary = samplingModel(8, 16, 0);
	expect(boundary.phaseNull).toBe(true);
	expect(boundary.dcFold).toBe(false);
	expect(Math.abs(boundary.alias)).toBe(boundary.nyquist);
	expect(boundary.foldedFrequency).toBe(8);
	expect(boundary.samples.every((s) => Math.abs(s.value - 0.5) < 1e-12)).toBe(
		true,
	);
	for (const x of [0, 0.13, 0.25, 0.5, 0.87, 1])
		expect(boundary.alternative(x)).toBe(0.5);

	const dc = samplingModel(16, 16, 0);
	expect(dc.dcFold).toBe(true);
	expect(dc.phaseNull).toBe(false);
	expect(dc.foldedFrequency).toBe(0);

	const aliasedNull = samplingModel(24, 16, 0);
	expect(aliasedNull.phaseNull).toBe(true);
	expect(aliasedNull.dcFold).toBe(false);
	expect(Math.abs(aliasedNull.alias)).toBe(8);
	expect(aliasedNull.foldedFrequency).toBe(8);
	for (const x of [0, 0.25, 0.5, 0.75, 1])
		expect(aliasedNull.alternative(x)).toBe(0.5);

	const shifted = samplingModel(8, 16, Math.PI / 2);
	expect(shifted.phaseNull).toBe(false);
	expect(shifted.dcFold).toBe(false);
	expect(Math.abs(shifted.alias)).toBe(shifted.nyquist);
	expect(
		Math.max(...shifted.samples.map((s) => s.value)) -
			Math.min(...shifted.samples.map((s) => s.value)),
	).toBeCloseTo(0.9, 10);
	for (const count of [8, 16, 24, 32])
		for (let f = 1; f <= 24; f += 0.5)
			for (const phase of [0, Math.PI / 2]) {
				const model = samplingModel(f, count, phase);
				for (const sample of model.samples)
					expect(model.alternative(sample.x)).toBeCloseTo(sample.value, 10);
			}
});
