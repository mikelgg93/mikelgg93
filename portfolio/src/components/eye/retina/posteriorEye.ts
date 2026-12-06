import * as THREE from "three";
import {
	anteriorCoatRadius,
	INNER_LIMBUS_Z,
	ORA_Z,
	OUTER_LIMBUS_Z,
} from "./globeProfile";
import { createOcularSurface, scleralMaterial } from "./ocularSurface";
import {
	CANAL_ANGLE,
	CHOROID_WALL,
	createRetinalVessels,
	DISC_ANGLE,
	innerRetinalRadius,
	MACULA_RADIUS,
	opticDiscDepth,
	RETINAL_WALL,
	SCLERAL_WALL,
	vesselPaths,
	vesselTaper,
} from "./retinaAnatomy";
import { CUP_CENTRE_Z, CUP_RADIUS } from "./retinaModel";

// Drawing dimensions in mm, not fitted anatomy or measured tissue thicknesses.
// +x is nasal in this schematic; the disc is offset from the posterior pole.
const centre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
const axis = new THREE.Vector3(Math.sin(DISC_ANGLE), 0, -Math.cos(DISC_ANGLE));
const tangent = new THREE.Vector3(
	Math.cos(DISC_ANGLE),
	0,
	Math.sin(DISC_ANGLE),
);
export const eyeCoats = [
	{
		key: "retina",
		en: "Retina",
		es: "Retina",
		inner: CUP_RADIUS,
		outer: CUP_RADIUS + RETINAL_WALL,
		color: "#9f431b",
	},
	{
		key: "choroid",
		en: "Choroid",
		es: "Coroides",
		inner: CUP_RADIUS + RETINAL_WALL,
		outer: CUP_RADIUS + RETINAL_WALL + CHOROID_WALL,
		color: "#733b38",
	},
	{
		key: "sclera",
		en: "Sclera",
		es: "Esclerótica",
		inner: CUP_RADIUS + RETINAL_WALL + CHOROID_WALL,
		outer: CUP_RADIUS + RETINAL_WALL + CHOROID_WALL + SCLERAL_WALL,
		color: "#dfd8c6",
	},
] as const;
type Coat = (typeof eyeCoats)[number];
type Surface = (side: number, u: number, phi: number) => THREE.Vector3;

// A closed wall: two surfaces, two end rims and, for a cutaway, two cut faces.
// Separate patches give the cut edges crisp normals. Both views are built once.
function wallGeometry(
	surface: Surface,
	half: boolean,
	rows = 64,
	reverse = false,
	openStart = false,
) {
	const positions: number[] = [],
		wallCoords: number[] = [],
		phis: number[] = [],
		indices: number[] = [];
	const start = half ? Math.PI : 0,
		span = half ? Math.PI : 2 * Math.PI;
	function patch(
		point: (u: number, v: number) => THREE.Vector3,
		coord: (u: number, v: number) => readonly [number, number, number],
		phiAt: (u: number, v: number) => number,
		nu: number,
		nv: number,
		flip: boolean,
		wrapV = false,
	) {
		const offset = positions.length / 3;
		const cols = wrapV ? nv : nv + 1;
		for (let i = 0; i <= nu; i++) {
			const u = i / nu;
			for (let j = 0; j < cols; j++) {
				const v = j / nv;
				positions.push(...point(u, v).toArray());
				const [side, along, isCut] = coord(u, v);
				wallCoords.push(side, along, isCut);
				phis.push(phiAt(u, v));
			}
		}
		for (let i = 0; i < nu; i++)
			for (let j = 0; j < nv; j++) {
				const jNext = wrapV ? (j + 1) % nv : j + 1;
				const a = offset + i * cols + j,
					aNext = offset + i * cols + jNext,
					b = offset + (i + 1) * cols + j,
					bNext = offset + (i + 1) * cols + jNext;
				if (flip !== reverse) indices.push(a, aNext, b, b, aNext, bNext);
				else indices.push(a, b, aNext, b, bNext, aNext);
			}
	}
	const sectors = half ? 64 : 128;
	const wrap = !half;
	for (const side of openStart ? [1] : [0, 1])
		patch(
			(u, v) => surface(side, u, start + span * v),
			(u) => [side, u, 0],
			(_u, v) => start + span * v,
			rows,
			sectors,
			side === 1,
			wrap,
		);
	for (const end of openStart ? [1] : [0, 1])
		patch(
			(s, v) => surface(s, end, start + span * v),
			(s) => [s, end, 1],
			(_s, v) => start + span * v,
			1,
			sectors,
			end === 0,
			wrap,
		);
	if (half)
		for (const phi of [Math.PI, 2 * Math.PI])
			patch(
				(s, u) => surface(s, u, phi),
				(s, u) => [s, u, 1],
				() => phi,
				1,
				rows,
				phi === 2 * Math.PI,
			);
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(positions, 3),
	);
	geometry.setAttribute(
		"aWallCoord",
		new THREE.Float32BufferAttribute(wallCoords, 3),
	);
	geometry.setAttribute("aPhi", new THREE.Float32BufferAttribute(phis, 1));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	geometry.computeBoundingSphere();
	return geometry;
}

function coatSurface(coat: Coat, posteriorOnly = false): Surface {
	const cache = new Map<
		string,
		{ radial: THREE.Vector3; end: number; knots: [number, number][] }
	>();
	return (side, u, phi) => {
		const radius = THREE.MathUtils.lerp(coat.inner, coat.outer, side);
		const isRetina = coat.key === "retina",
			isSclera = coat.key === "sclera";
		const cropped = isRetina && posteriorOnly;
		const maxZ = cropped ? -Math.cos(Math.PI * 0.49) : 0.8;
		const endZ = isSclera
			? side === 0
				? INNER_LIMBUS_Z
				: OUTER_LIMBUS_Z
			: ORA_Z;

		const key = `${side}:${phi}`;
		let meridian = cache.get(key);
		if (!meridian) {
			const radial = tangent.clone().multiplyScalar(Math.cos(phi));
			radial.y = Math.sin(phi);
			let low = CANAL_ANGLE,
				high = Math.PI;
			for (let i = 0; i < 32; i++) {
				const angle = (low + high) / 2;
				if (axis.z * Math.cos(angle) + radial.z * Math.sin(angle) < maxZ)
					low = angle;
				else high = angle;
			}
			const end = (low + high) / 2;
			const angleAt = (z: number) => {
				let lo = CANAL_ANGLE,
					hi = end;
				const target = (0.8 * (z - CUP_CENTRE_Z)) / (endZ - CUP_CENTRE_Z);
				for (let k = 0; k < 32; k++) {
					const a = (lo + hi) / 2;
					if (axis.z * Math.cos(a) + radial.z * Math.sin(a) < target) lo = a;
					else hi = a;
				}
				return (lo + hi) / 2;
			};
			const knots: [number, number][] = cropped
				? [
						[0, CANAL_ANGLE],
						[1, end],
					]
				: isSclera
					? [
							[0, CANAL_ANGLE],
							[0.5, angleAt(CUP_CENTRE_Z)],
							[0.625, angleAt(ORA_Z)],
							[0.75, angleAt(-2)],
							[0.875, angleAt(0)],
							[0.9375, angleAt(1.65)],
							[1, end],
						]
					: [
							[0, CANAL_ANGLE],
							[0.5, angleAt(CUP_CENTRE_Z)],
							[1, end],
						];
			meridian = { radial, end, knots };
			cache.set(key, meridian);
		}
		const { radial, knots } = meridian;
		const clampedU = Number.isFinite(u) ? THREE.MathUtils.clamp(u, 0, 1) : 0;
		const rawIndex = knots.findIndex((k) => clampedU <= k[0]);
		const index = rawIndex === -1 ? knots.length - 1 : Math.max(1, rawIndex);
		const a = knots[index - 1]!,
			b = knots[index]!;
		const angle = THREE.MathUtils.lerp(
			a[1],
			b[1],
			(clampedU - a[0]) / (b[0] - a[0]),
		);
		const direction = axis
			.clone()
			.multiplyScalar(Math.cos(angle))
			.addScaledVector(radial, Math.sin(angle));
		const r = isRetina
			? THREE.MathUtils.lerp(innerRetinalRadius(direction), coat.outer, side)
			: radius;
		const p = direction.multiplyScalar(r);
		if (p.z > 0 && !cropped) {
			const z = CUP_CENTRE_Z + (endZ - CUP_CENTRE_Z) * (p.z / r / 0.8);
			const targetRadius = anteriorCoatRadius(coat.key, side, z),
				old = Math.hypot(p.x, p.y);
			if (old > 1e-6) {
				p.x *= targetRadius / old;
				p.y *= targetRadius / old;
			}
			p.z = z - CUP_CENTRE_Z;
		}

		return p.add(centre);
	};
}

function createSeededRng(seed: number) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function paintFundusVascularMap(
	ctx: CanvasRenderingContext2D,
	size: number,
): void {
	const halfSpan = 10.5;
	const scale = size / (2 * halfSpan);
	const toPxX = (x: number) => ((x + halfSpan) / (2 * halfSpan)) * size;
	const toPxY = (y: number) => ((halfSpan - y) / (2 * halfSpan)) * size;
	const discX = CUP_RADIUS * Math.sin(DISC_ANGLE);
	const rng = createSeededRng(0x5e71a93b);
	const paths = vesselPaths();

	ctx.clearRect(0, 0, size, size);
	ctx.lineCap = "round";
	ctx.lineJoin = "round";

	// 1. Soft dark-maroon under-vessel ambient occlusion halos under major arcades.
	const aoLayers: readonly [number, number, string][] = [
		[6.4, 0.07, "rgba(36, 5, 5, 0.13)"],
		[3.8, 0.03, "rgba(28, 4, 4, 0.21)"],
		[2.2, 0.0, "rgba(22, 3, 3, 0.27)"],
	];
	for (const path of paths) {
		const curve = new THREE.SplineCurve(path.points);
		const steps = 36;
		for (const [radiusMul, padMm, stroke] of aoLayers) {
			ctx.strokeStyle = stroke;
			for (let i = 0; i < steps; i++) {
				const t0 = i / steps;
				const t1 = (i + 1) / steps;
				const p0 = curve.getPointAt(t0);
				const p1 = curve.getPointAt(t1);
				const localR = path.radius * vesselTaper((t0 + t1) * 0.5);
				ctx.lineWidth = Math.max(1, (localR * radiusMul + padMm) * scale);
				ctx.beginPath();
				ctx.moveTo(toPxX(p0.x), toPxY(p0.y));
				ctx.lineTo(toPxX(p1.x), toPxY(p1.y));
				ctx.stroke();
			}
		}
	}

	// 2. Delicate 3rd-5th-order arteriolar/venular twigs & perifoveal/peripheral capillary loops.
	const terminals: { x: number; y: number; artery: boolean }[] = [];
	const strokeSegment = (
		x0: number,
		y0: number,
		x1: number,
		y1: number,
		widthPx: number,
		color: string,
	) => {
		ctx.lineWidth = widthPx;
		ctx.strokeStyle = color;
		ctx.beginPath();
		ctx.moveTo(toPxX(x0), toPxY(y0));
		ctx.lineTo(toPxX(x1), toPxY(y1));
		ctx.stroke();
	};

	const growTwig = (
		startX: number,
		startY: number,
		angle: number,
		length: number,
		radius: number,
		artery: boolean,
		order: number,
	) => {
		const steps = order === 3 ? 12 : order === 4 ? 9 : 7;
		const stepLen = length / steps;
		const baseCurv = (rng() - 0.5) * 0.14;
		let cx = startX;
		let cy = startY;
		let theta = angle;
		let branchSign = rng() < 0.5 ? 1 : -1;

		for (let i = 0; i < steps; i++) {
			const frac = i / steps;
			theta += baseCurv + (rng() - 0.5) * 0.24;
			let nx = cx + Math.cos(theta) * stepLen;
			let ny = cy + Math.sin(theta) * stepLen;

			// Deflect smoothly around the central FAZ (r > 0.55 mm) and optic disc.
			const r = Math.hypot(nx, ny);
			if (r < 0.58 && r > 1e-6) {
				const push = (0.58 - r) / 0.58;
				const radialAngle = Math.atan2(ny, nx);
				const tangentDir = Math.sin(radialAngle - theta) >= 0 ? -1 : 1;
				const tangAngle = radialAngle + tangentDir * Math.PI * 0.5;
				nx = (nx / r) * (0.56 + 0.04 * push);
				ny = (ny / r) * (0.56 + 0.04 * push);
				theta = theta * (1 - 0.65 * push) + tangAngle * (0.65 * push);
			}
			const discDist = Math.hypot(nx - discX, ny);
			if (discDist < 1.05 && discDist > 1e-6) {
				nx = discX + ((nx - discX) / discDist) * 1.05;
				ny = (ny / discDist) * 1.05;
			}
			// Respect horizontal temporal raphe so superior/inferior networks interlock naturally.
			if (nx < -0.4 && Math.abs(ny) < 0.28) {
				ny += Math.sign(ny || branchSign) * 0.04;
			}
			if (Math.hypot(nx, ny) > 9.7) break;

			const taper = 1 - 0.45 * frac;
			const pxWidth = Math.max(0.75, radius * taper * 2 * scale);
			const alpha = order === 3 ? 0.58 : order === 4 ? 0.44 : 0.3;
			if (order <= 4) {
				strokeSegment(cx, cy, nx, ny, pxWidth + 1.6, "rgba(38, 6, 5, 0.11)");
			}
			strokeSegment(
				cx,
				cy,
				nx,
				ny,
				pxWidth,
				artery
					? `rgba(170, 42, 36, ${alpha})`
					: `rgba(92, 26, 40, ${Math.min(0.64, alpha + 0.05)})`,
			);

			if (
				order < 5 &&
				(i === Math.floor(steps * 0.38) || i === Math.floor(steps * 0.74)) &&
				(order < 4 || rng() < 0.85)
			) {
				branchSign = -branchSign;
				const daughterAngle = theta + branchSign * (0.48 + 0.34 * rng());
				growTwig(
					nx,
					ny,
					daughterAngle,
					length * (0.58 + 0.18 * rng()),
					radius * taper * 0.68,
					artery,
					order + 1,
				);
			}

			cx = nx;
			cy = ny;
		}
		if (order >= 4 && Math.hypot(cx, cy) > 0.56 && Math.hypot(cx, cy) < 9.3) {
			terminals.push({ x: cx, y: cy, artery });
		}
	};

	for (const [idx, path] of paths.entries()) {
		const curve = new THREE.SplineCurve(path.points);
		const isPrimaryTemporal = idx < 4;
		const isPrimaryNasal = idx >= 4 && idx < 8;
		const isMacular = idx >= 20;
		const fracs = isPrimaryTemporal
			? [0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 0.9]
			: isPrimaryNasal
				? [0.24, 0.42, 0.6, 0.78, 0.92]
				: isMacular
					? [0.42, 0.76]
					: [0.28, 0.55, 0.82];

		for (const [fIdx, frac] of fracs.entries()) {
			const pt = curve.getPointAt(frac);
			const tang = curve.getTangentAt(frac);
			const baseAngle = Math.atan2(tang.y, tang.x);
			if (Math.hypot(pt.x - discX, pt.y) < 1.08) continue;
			const localR = path.radius * vesselTaper(frac);
			const side = (idx + fIdx) % 2 === 0 ? 1 : -1;
			const spread = isMacular ? 0.68 : 0.52 + 0.28 * rng();
			const len = isMacular
				? 0.55 + 0.25 * rng()
				: isPrimaryTemporal || isPrimaryNasal
					? 1.55 + 0.75 * rng()
					: 1.15 + 0.55 * rng();
			growTwig(
				pt.x,
				pt.y,
				baseAngle + side * spread,
				len,
				Math.max(0.0085, localR * 0.62),
				path.artery,
				isMacular ? 4 : 3,
			);
		}
		// Terminal bifurcation at the distal tip of each arcade/branch.
		const tip = curve.getPointAt(1);
		const tipTang = curve.getTangentAt(1);
		const tipAngle = Math.atan2(tipTang.y, tipTang.x);
		const tipR = Math.max(0.008, path.radius * vesselTaper(1) * 0.72);
		for (const side of [-1, 1] as const) {
			growTwig(
				tip.x,
				tip.y,
				tipAngle + side * (0.34 + 0.24 * rng()),
				isMacular ? 0.48 + 0.16 * rng() : 1.3 + 0.65 * rng(),
				tipR,
				path.artery,
				isMacular ? 4 : 3,
			);
		}
	}

	// Perifoveal capillary arcade rings framing the FAZ (strictly outside r = 0.54 mm).
	const drawCapillaryRing = (
		meanRadius: number,
		jitter: number,
		segments: number,
	) => {
		const pts: [number, number][] = [];
		for (let i = 0; i < segments; i++) {
			const a = (i / segments) * Math.PI * 2;
			const r =
				meanRadius +
				jitter * (0.6 * Math.sin(a * 5 + meanRadius * 4) + (rng() - 0.5));
			pts.push([Math.cos(a) * r, Math.sin(a) * r]);
		}
		ctx.lineWidth = 0.9;
		ctx.strokeStyle = "rgba(128, 32, 34, 0.30)";
		ctx.beginPath();
		for (let i = 0; i <= segments; i++) {
			const p = pts[i % segments]!;
			const next = pts[(i + 1) % segments]!;
			const mx = (p[0] + next[0]) * 0.5;
			const my = (p[1] + next[1]) * 0.5;
			if (i === 0) ctx.moveTo(toPxX(mx), toPxY(my));
			else ctx.quadraticCurveTo(toPxX(p[0]), toPxY(p[1]), toPxX(mx), toPxY(my));
		}
		ctx.closePath();
		ctx.stroke();
		return pts;
	};
	const innerRing = drawCapillaryRing(0.61, 0.045, 22);
	const outerRing = drawCapillaryRing(0.95, 0.08, 26);
	ctx.lineWidth = 0.85;
	ctx.strokeStyle = "rgba(124, 30, 34, 0.26)";
	for (let i = 0; i < innerRing.length; i += 2) {
		const a = innerRing[i]!;
		const b = outerRing[Math.floor((i / innerRing.length) * outerRing.length)]!;
		const mx = (a[0] + b[0]) * 0.5 + (rng() - 0.5) * 0.1;
		const my = (a[1] + b[1]) * 0.5 + (rng() - 0.5) * 0.1;
		ctx.beginPath();
		ctx.moveTo(toPxX(a[0]), toPxY(a[1]));
		ctx.quadraticCurveTo(toPxX(mx), toPxY(my), toPxX(b[0]), toPxY(b[1]));
		ctx.stroke();
	}

	// Peripheral & mid-peripheral capillary anastomoses bridging nearby terminal twigs.
	ctx.lineWidth = 0.85;
	ctx.strokeStyle = "rgba(116, 28, 32, 0.24)";
	const paired = new Uint8Array(terminals.length);
	for (let i = 0; i < terminals.length; i++) {
		if (paired[i]! >= 2) continue;
		const a = terminals[i]!;
		for (let j = i + 1; j < terminals.length; j++) {
			if (paired[j]! >= 2) continue;
			const b = terminals[j]!;
			if (a.artery === b.artery) continue;
			const d = Math.hypot(b.x - a.x, b.y - a.y);
			if (d < 0.32 || d > 1.25) continue;
			const mx = (a.x + b.x) * 0.5;
			const my = (a.y + b.y) * 0.5;
			if (Math.hypot(mx, my) < 0.56 || Math.hypot(mx - discX, my) < 1.05) {
				continue;
			}
			const bow = (rng() - 0.5) * 0.28;
			const cx = mx - ((b.y - a.y) / d) * bow;
			const cy = my + ((b.x - a.x) / d) * bow;
			ctx.beginPath();
			ctx.moveTo(toPxX(a.x), toPxY(a.y));
			ctx.quadraticCurveTo(toPxX(cx), toPxY(cy), toPxX(b.x), toPxY(b.y));
			ctx.stroke();
			paired[i]!++;
			paired[j]!++;
			if (paired[i]! >= 2) break;
		}
	}

	// Enforce a clean avascular foveola (FAZ r <= 0.48 mm) and smooth ora serrata fade.
	const cx0 = toPxX(0);
	const cy0 = toPxY(0);
	ctx.globalCompositeOperation = "destination-out";
	const fazMask = ctx.createRadialGradient(
		cx0,
		cy0,
		0.48 * scale,
		cx0,
		cy0,
		0.56 * scale,
	);
	fazMask.addColorStop(0, "rgba(0, 0, 0, 1)");
	fazMask.addColorStop(1, "rgba(0, 0, 0, 0)");
	ctx.fillStyle = fazMask;
	ctx.fillRect(0, 0, size, size);

	const oraMask = ctx.createRadialGradient(
		cx0,
		cy0,
		8.3 * scale,
		cx0,
		cy0,
		10.0 * scale,
	);
	oraMask.addColorStop(0, "rgba(0, 0, 0, 0)");
	oraMask.addColorStop(1, "rgba(0, 0, 0, 1)");
	ctx.fillStyle = oraMask;
	ctx.fillRect(0, 0, size, size);
	ctx.globalCompositeOperation = "source-over";
}

/**
 * Generates the deterministic 512x512 fundus capillary & under-vessel AO map
 * (with a 4x4 DataTexture fallback in headless environments without a DOM).
 */
export function createFundusVascularTexture(): THREE.Texture {
	if (typeof document !== "undefined") {
		const canvas = document.createElement("canvas");
		canvas.width = 512;
		canvas.height = 512;
		const ctx = canvas.getContext("2d");
		if (ctx) {
			paintFundusVascularMap(ctx, 512);
			const texture = new THREE.CanvasTexture(canvas);
			texture.colorSpace = THREE.SRGBColorSpace;
			texture.wrapS = THREE.ClampToEdgeWrapping;
			texture.wrapT = THREE.ClampToEdgeWrapping;
			texture.generateMipmaps = true;
			texture.minFilter = THREE.LinearMipmapLinearFilter;
			texture.magFilter = THREE.LinearFilter;
			texture.anisotropy = 4;
			texture.needsUpdate = true;
			return texture;
		}
	}
	const fallback = new THREE.DataTexture(
		new Uint8Array(4 * 4 * 4),
		4,
		4,
		THREE.RGBAFormat,
	);
	fallback.colorSpace = THREE.SRGBColorSpace;
	fallback.needsUpdate = true;
	return fallback;
}

const GLSL_TISSUE_COMMON = /* glsl */ `
	varying vec3 vWallCoord;
	varying vec2 vPhiDir;
	varying vec3 vTissuePos;
	float tissueHash(vec3 p) {
		vec3 q = fract(p * 0.1031);
		q += dot(q, q.yzx + 33.33);
		return fract((q.x + q.y) * q.z);
	}
	float tissueNoise(vec3 p) {
		vec3 i = floor(p), f = fract(p);
		f = f * f * (3.0 - 2.0 * f);
		float n00 = mix(tissueHash(i), tissueHash(i + vec3(1.0, 0.0, 0.0)), f.x);
		float n10 = mix(tissueHash(i + vec3(0.0, 1.0, 0.0)), tissueHash(i + vec3(1.0, 1.0, 0.0)), f.x);
		float n01 = mix(tissueHash(i + vec3(0.0, 0.0, 1.0)), tissueHash(i + vec3(1.0, 0.0, 1.0)), f.x);
		float n11 = mix(tissueHash(i + vec3(0.0, 1.0, 1.0)), tissueHash(i + vec3(1.0, 1.0, 1.0)), f.x);
		return mix(mix(n00, n10, f.y), mix(n01, n11, f.y), f.z);
	}
	vec2 tissueHash2(vec2 p) {
		vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
		q += dot(q, q.yzx + 33.33);
		return fract((q.xx + q.yz) * q.zy);
	}
	float tissuePhi() {
		return dot(vPhiDir, vPhiDir) > 1e-6 ? atan(vPhiDir.y, vPhiDir.x) : 0.0;
	}
	vec3 perturbTissueNormal(vec3 pos, vec3 n, float h, float faceDir) {
		vec3 sx = dFdx(pos);
		vec3 sy = dFdy(pos);
		vec3 tx = cross(sy, n);
		vec3 ty = cross(n, sx);
		float det = dot(sx, tx) * faceDir;
		if (abs(det) <= 1e-8) return n;
		vec3 grad = sign(det) * (dFdx(h) * tx + dFdy(h) * ty);
		return normalize(abs(det) * n - grad);
	}
`;

function injectWallVaryings(vertexShader: string) {
	return `attribute vec3 aWallCoord;
attribute float aPhi;
varying vec3 vWallCoord;
varying vec2 vPhiDir;
varying vec3 vTissuePos;
${vertexShader}`.replace(
		"#include <project_vertex>",
		`vWallCoord = aWallCoord;
vPhiDir = vec2(cos(aPhi), sin(aPhi));
vTissuePos = transformed;
#include <project_vertex>`,
	);
}

function createRetinaMaterial() {
	const material = new THREE.MeshPhysicalMaterial({
		color: 0xffffff,
		vertexColors: true,
		side: THREE.FrontSide,
		roughness: 0.66,
		metalness: 0,
		clearcoat: 0.16,
		clearcoatRoughness: 0.42,
		specularIntensity: 0.32,
		envMapIntensity: 0.34,
	});
	const fundusTexture = createFundusVascularTexture();
	const showCapillaries = { value: 1 };
	let textureDisposed = false;
	material.userData.fundusTexture = fundusTexture;
	material.userData.showCapillaries = showCapillaries;
	material.addEventListener("dispose", () => {
		if (!textureDisposed) {
			textureDisposed = true;
			fundusTexture.dispose();
		}
	});
	const discX = (CUP_RADIUS * Math.sin(DISC_ANGLE)).toFixed(4);
	const maculaSigma = (MACULA_RADIUS * 0.65).toFixed(4);
	const cupCentreZ = CUP_CENTRE_Z.toFixed(2);
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uFundusMap = { value: fundusTexture };
		shader.uniforms.uShowCapillaries = showCapillaries;
		shader.vertexShader = injectWallVaryings(shader.vertexShader);
		shader.fragmentShader = `
			uniform sampler2D uFundusMap;
			uniform float uShowCapillaries;
			${GLSL_TISSUE_COMMON}
			${shader.fragmentShader}`
			.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
				float rnflRelief = 0.0;
				#ifdef USE_COLOR
					vec2 fundusXY = vTissuePos.xy;
					float rho = length(fundusXY);
					float posteriorCup = 1.0 - smoothstep(${cupCentreZ} - 3.5, ${cupCentreZ} + 1.0, vTissuePos.z);
					float isCut = step(0.5, vWallCoord.z);
					float isOuterRpe = (1.0 - isCut) * step(0.5, vWallCoord.x);

					float fwRetina = length(fwidth(vTissuePos));
					float aaHigh = 1.0 - smoothstep(0.12, 0.45, fwRetina);
					float mottleLow = tissueNoise(vTissuePos * 1.4);
					float mottleHigh = mix(0.5, tissueNoise(vTissuePos * 3.8), aaHigh);
					float mottleFbm = 0.65 * mottleLow + 0.35 * mottleHigh;

					// Inner vitreal fundus surface: macula, choroidal mottling, RNFL, capillary map.
					float maculaTint = 0.88 * exp(-pow(rho / ${maculaSigma}, 2.0)) * posteriorCup;
					vec3 innerRgb = mix(diffuseColor.rgb, vec3(0.0908, 0.0222, 0.0130), maculaTint);
					float mottleWeight = (1.0 - 0.55 * maculaTint) * posteriorCup;
					innerRgb *= mix(1.0, 0.88 + 0.24 * mottleFbm, mottleWeight);

					const float discX = ${discX};
					const float arcSpan = 13.0;
					const float pi = 3.14159265;
					float dxDisc = discX - fundusXY.x;
					float effDx = fundusXY.x >= discX
						? (fundusXY.x - discX)
						: -(arcSpan / pi) * sin(pi * clamp(dxDisc / arcSpan, 0.0, 0.96));
					vec2 rnflCoord = vec2(effDx, fundusXY.y);
					float rnflAngle = dot(rnflCoord, rnflCoord) > 1e-6 ? atan(rnflCoord.y, rnflCoord.x) : 0.0;
					float rnflPhase = rnflAngle * 42.0 + 0.45 * tissueNoise(vTissuePos * 1.9);
					float rnflFine = mix(0.0, sin(rnflPhase * 2.0 + 1.1), aaHigh);
					float rnflPattern = 0.7 * sin(rnflPhase) + 0.3 * rnflFine;
					float discDist = length(fundusXY - vec2(discX, 0.0));
					float rapheFade = fundusXY.x < 0.0 ? smoothstep(0.02, 0.35, abs(fundusXY.y)) : 1.0;
					float rnflMask = smoothstep(0.45, 1.5, rho)
						* smoothstep(1.05, 1.45, discDist)
						* (1.0 - smoothstep(5.5, 9.5, discDist))
						* rapheFade
						* (1.0 - smoothstep(${cupCentreZ} - 5.0, ${cupCentreZ} - 1.5, vTissuePos.z));
					rnflRelief = rnflPattern * rnflMask * (1.0 - isCut) * (1.0 - isOuterRpe);
					innerRgb *= 1.0 + 0.028 * rnflRelief;

					vec2 fundusUV = (fundusXY + 10.5) / 21.0;
					float inBounds = step(0.0, fundusUV.x) * step(fundusUV.x, 1.0)
						* step(0.0, fundusUV.y) * step(fundusUV.y, 1.0);
					vec4 vascSample = texture2D(uFundusMap, clamp(fundusUV, 0.0, 1.0));
					float oraScallop = 0.28 * sin(tissuePhi() * 26.0 + 1.2 * mottleLow);
					float oraBlend = smoothstep(${(ORA_Z - 0.85).toFixed(2)}, ${(ORA_Z - 0.4).toFixed(2)}, vTissuePos.z + oraScallop);
					float capMask = posteriorCup * inBounds * smoothstep(0.48, 0.54, rho) * (1.0 - oraBlend) * uShowCapillaries;
					innerRgb = mix(innerRgb, vascSample.rgb, vascSample.a * capMask);
					// Scalloped ora serrata transition into the dark pars plana ciliary epithelium (#6e4137).
					vec3 parsPlanaRgb = vec3(0.1559, 0.0529, 0.0382) * (0.90 + 0.20 * mottleFbm);
					innerRgb = mix(innerRgb, parsPlanaRgb, oraBlend);
					rnflRelief *= (1.0 - oraBlend);

					// Outer pigmented RPE coat (#2e1814).
					vec3 rpeRgb = vec3(0.0273, 0.0091, 0.0070) * (0.86 + 0.28 * mottleFbm);

					// Cutaway wall: subtle inner-to-outer warm ochre/rose stratification + thin RPE edge.
					float sideCoord = clamp(vWallCoord.x, 0.0, 1.0);
					vec3 layerNfl = vec3(0.6445, 0.3613, 0.2664);
					vec3 layerPlex = vec3(0.4508, 0.2159, 0.3140);
					vec3 layerOpl = vec3(0.5520, 0.3231, 0.2016);
					vec3 layerPhoto = vec3(0.6724, 0.4452, 0.1746);
					vec3 cutRgb = mix(layerNfl, layerPlex, smoothstep(0.10, 0.30, sideCoord));
					cutRgb = mix(cutRgb, layerOpl, smoothstep(0.38, 0.56, sideCoord));
					cutRgb = mix(cutRgb, layerPhoto, smoothstep(0.58, 0.78, sideCoord));
					cutRgb = mix(cutRgb, rpeRgb, smoothstep(0.86, 0.96, sideCoord));
					cutRgb *= 0.94 + 0.12 * mottleFbm;

					diffuseColor.rgb = mix(mix(innerRgb, rpeRgb, isOuterRpe), cutRgb, isCut);
				#endif`,
			)
			.replace(
				"#include <roughnessmap_fragment>",
				`#include <roughnessmap_fragment>
				#ifdef USE_COLOR
					float isCutRough = step(0.5, vWallCoord.z);
					float isOuterRough = (1.0 - isCutRough) * step(0.5, vWallCoord.x);
					float foveolaClivus = 1.0 - smoothstep(0.08, 0.45, length(vTissuePos.xy));
					float vitrealPole = 1.0 - smoothstep(${cupCentreZ} - 8.0, ${cupCentreZ} - 3.0, vTissuePos.z);
					roughnessFactor = mix(roughnessFactor, 0.36, foveolaClivus * vitrealPole * (1.0 - isCutRough) * (1.0 - isOuterRough));
					roughnessFactor = mix(roughnessFactor, 0.72, isOuterRough);
					roughnessFactor = mix(roughnessFactor, 0.70, isCutRough);
				#endif`,
			)
			.replace(
				"#include <normal_fragment_maps>",
				`#include <normal_fragment_maps>
				#ifdef USE_COLOR
					float rnflHeight = 0.0014 * rnflRelief;
					normal = perturbTissueNormal(-vViewPosition, normal, rnflHeight, faceDirection);
				#endif`,
			);
	};
	material.customProgramCacheKey = () => "retina-pigment-v4";
	return material;
}

function createOpticNerveMaterial() {
	const material = new THREE.MeshPhysicalMaterial({
		color: 0xffffff,
		roughness: 0.56,
		metalness: 0,
		clearcoat: 0.24,
		clearcoatRoughness: 0.35,
		envMapIntensity: 0.45,
		side: THREE.FrontSide,
	});
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = injectWallVaryings(shader.vertexShader);
		shader.fragmentShader = `
			${GLSL_TISSUE_COMMON}
			vec2 fascicleVoronoi(vec2 p) {
				vec2 cell = floor(p);
				float md1 = 8.0;
				float md2 = 8.0;
				for (int j = -1; j <= 1; j++) {
					for (int i = -1; i <= 1; i++) {
						vec2 g = cell + vec2(float(i), float(j));
						vec2 site = g + 0.16 + 0.68 * tissueHash2(g);
						vec2 diff = site - p;
						float d = dot(diff, diff);
						if (d < md1) {
							md2 = md1;
							md1 = d;
						} else if (d < md2) {
							md2 = d;
						}
					}
				}
				return vec2(sqrt(md1), sqrt(md2) - sqrt(md1));
			}
			${shader.fragmentShader}`
			.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
				float nerveSide = clamp(vWallCoord.x, 0.0, 1.0);
				float nerveU = clamp(vWallCoord.y, 0.0, 1.0);
				float isCut = step(0.5, vWallCoord.z);
				vec2 phiUnit = dot(vPhiDir, vPhiDir) > 1e-6 ? normalize(vPhiDir) : vec2(1.0, 0.0);
				vec2 crossPos = nerveSide * phiUnit;

				float fwNerve = length(fwidth(crossPos)) + fwidth(nerveU);
				float aaNerve = 1.0 - smoothstep(0.08, 0.36, fwNerve);

				vec2 bundleCoord = crossPos * 5.2 + 0.035 * vec2(sin(nerveU * 11.0), cos(nerveU * 9.0));
				vec2 vor = fascicleVoronoi(bundleCoord);
				float columnWave = 0.5 + 0.5 * cos(nerveSide * 26.0 + 1.1 * tissueNoise(vec3(crossPos * 4.0, nerveU * 3.0)));
				float bundleCore = mix(smoothstep(0.06, 0.28, vor.y), columnWave, 0.25);
				float septum = 1.0 - smoothstep(0.04, 0.21, vor.y);

				// Prelaminar unmyelinated axons (u <= 0.33).
				vec3 preWarm = vec3(0.6939, 0.2664, 0.1384);
				vec3 preDeep = vec3(0.5520, 0.1710, 0.0780);
				float preFiber = 0.5 + 0.5 * sin(nerveSide * 22.0 + 2.0 * tissueNoise(vec3(crossPos * 7.0, nerveU * 4.0)));
				vec3 preColor = mix(preDeep, preWarm, 0.4 + 0.6 * preFiber);

				// Retrobulbar myelinated fascicle bundles (#e7c682 to #d9ae62) and pial septa (#9c6449).
				vec3 myelinLight = vec3(0.7991, 0.5647, 0.2232);
				vec3 myelinRich = vec3(0.6939, 0.4233, 0.1221);
				vec3 pialSeptum = vec3(0.3325, 0.1274, 0.0666);
				float fascicleShade = 0.55 + 0.45 * tissueNoise(vec3(crossPos * 6.5, nerveU * 2.2));
				vec3 bundleColor = mix(myelinRich, myelinLight, bundleCore * fascicleShade);
				float septaStrength = mix(0.52, 0.94, isCut);
				vec3 retroColor = mix(bundleColor, pialSeptum, septum * septaStrength);
				float myelinMask = smoothstep(0.29, 0.37, nerveU);
				vec3 nerveCol = mix(preColor, retroColor, myelinMask);

				// Lamina cribrosa transverse collagen sieve band at u ~ 0.26-0.36.
				float laminaBand = exp(-pow((nerveU - 0.31) / 0.042, 2.0));
				float sieveBeams = 0.5 + 0.5 * sin(nerveU * 205.0 + 1.5 * tissueNoise(vec3(crossPos * 5.0, nerveU * 14.0)));
				float beamMask = mix(0.55, smoothstep(0.18, 0.78, sieveBeams), aaNerve);
				vec3 laminaIvory = vec3(0.8308, 0.7454, 0.5906);
				nerveCol = mix(nerveCol, mix(nerveCol * 0.78, laminaIvory, beamMask), 0.88 * laminaBand);

				// Outer pial veil softens surface fascicles subtly.
				nerveCol = mix(nerveCol * 0.96 + vec3(0.05, 0.02, 0.01), nerveCol, isCut);

				// Central retinal vessel groove along cutaway axis (side < 0.14).
				float groove = (1.0 - smoothstep(0.03, 0.14, nerveSide)) * isCut * smoothstep(0.01, 0.08, nerveU);
				vec3 vesselDark = vec3(0.1022, 0.0123, 0.0110);
				vec3 vesselSheen = vec3(0.2582, 0.0194, 0.0176);
				float grooveRidge = exp(-pow((nerveSide - 0.045) / 0.025, 2.0));
				nerveCol = mix(nerveCol, mix(vesselDark, vesselSheen, 0.45 * grooveRidge), groove);

				diffuseColor.rgb = nerveCol;`,
			)
			.replace(
				"#include <roughnessmap_fragment>",
				`#include <roughnessmap_fragment>
				roughnessFactor = mix(roughnessFactor, 0.66, laminaBand);
				roughnessFactor = mix(roughnessFactor, 0.48, myelinMask * (1.0 - laminaBand));
				roughnessFactor = mix(roughnessFactor, 0.28, groove);`,
			)
			.replace(
				"#include <normal_fragment_maps>",
				`#include <normal_fragment_maps>
				float nerveHeight = (0.0085 * bundleCore * myelinMask - 0.007 * laminaBand * sieveBeams - 0.012 * groove) * aaNerve;
				normal = perturbTissueNormal(-vViewPosition, normal, nerveHeight, faceDirection);`,
			);
	};
	material.customProgramCacheKey = () => "optic-nerve-v1";
	return material;
}

function createNerveSheathMaterial() {
	const material = new THREE.MeshPhysicalMaterial({
		color: 0xffffff,
		roughness: 0.54,
		metalness: 0,
		clearcoat: 0.32,
		clearcoatRoughness: 0.3,
		envMapIntensity: 0.5,
		side: THREE.FrontSide,
	});
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = injectWallVaryings(shader.vertexShader);
		shader.fragmentShader = `
			${GLSL_TISSUE_COMMON}
			${shader.fragmentShader}`
			.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
				float sheathSide = clamp(vWallCoord.x, 0.0, 1.0);
				float sheathU = clamp(vWallCoord.y, 0.0, 1.0);
				float isCut = step(0.5, vWallCoord.z);
				float sheathPhi = tissuePhi();
				float fwSheath = length(fwidth(vTissuePos));
				float aaWeave = 1.0 - smoothstep(0.10, 0.42, fwSheath);

				// Seam-free criss-crossing collagen weave around the dura mater.
				float warp = 1.8 * tissueNoise(vTissuePos * 2.1);
				float strandA = sin(14.0 * sheathPhi + 36.0 * sheathU + 16.0 * sheathSide + warp);
				float strandB = sin(14.0 * sheathPhi - 36.0 * sheathU + 16.0 * sheathSide + warp + 1.3);
				float fineA = sin(28.0 * sheathPhi + 72.0 * sheathU + 32.0 * sheathSide + warp * 1.4);
				float fineB = sin(28.0 * sheathPhi - 72.0 * sheathU + 32.0 * sheathSide + warp * 1.4 + 0.9);
				float weave = 0.55 * (0.5 + 0.5 * strandA * strandB)
					+ 0.45 * mix(0.5, 0.5 + 0.5 * max(fineA, fineB), aaWeave);

				vec3 scleralIvory = vec3(0.8070, 0.7379, 0.6445);
				vec3 duraTan = vec3(0.6240, 0.5457, 0.4233);
				vec3 duraCol = mix(scleralIvory, duraTan, smoothstep(0.03, 0.28, sheathU));
				duraCol *= 0.91 + 0.16 * weave;

				// Delicate branching surface dural capillaries on outer dura.
				float capA = abs(sin(3.0 * sheathPhi + 5.0 * sheathU + 1.4 * tissueNoise(vTissuePos * 1.4)));
				float capB = abs(sin(5.0 * sheathPhi - 9.0 * sheathU + 2.1 * tissueNoise(vTissuePos * 2.3 + 4.1)));
				float capLine = max(1.0 - smoothstep(0.015, 0.065, capA), 0.75 * (1.0 - smoothstep(0.012, 0.055, capB)));
				capLine *= (1.0 - isCut) * step(0.5, sheathSide) * smoothstep(0.08, 0.28, sheathU) * aaWeave;
				duraCol = mix(duraCol, vec3(0.2623, 0.0395, 0.0343), 0.52 * capLine);

				// Clean fibrous lamellar cutaway wall + darker inner arachnoid-pia lining.
				float lamellae = 0.5 + 0.5 * sin(sheathSide * 22.0 + 1.5 * tissueNoise(vTissuePos * 4.5));
				vec3 cutDura = duraCol * (0.92 + 0.14 * mix(0.5, lamellae, aaWeave));
				duraCol = mix(duraCol, cutDura, isCut);

				float innerLining = (1.0 - isCut) * (1.0 - step(0.5, sheathSide))
					+ isCut * (1.0 - smoothstep(0.02, 0.22, sheathSide));
				duraCol = mix(duraCol, vec3(0.1559, 0.1046, 0.0844), 0.78 * innerLining);

				diffuseColor.rgb = duraCol;`,
			)
			.replace(
				"#include <normal_fragment_maps>",
				`#include <normal_fragment_maps>
				float duraHeight = (0.0045 * weave + 0.002 * capLine) * aaWeave;
				normal = perturbTissueNormal(-vViewPosition, normal, duraHeight, faceDirection);`,
			);
	};
	material.customProgramCacheKey = () => "nerve-sheath-v1";
	return material;
}

function createChoroidMaterial() {
	const material = new THREE.MeshPhysicalMaterial({
		color: 0xffffff,
		roughness: 0.48,
		metalness: 0,
		clearcoat: 0.35,
		clearcoatRoughness: 0.28,
		envMapIntensity: 0.45,
		side: THREE.FrontSide,
	});
	material.onBeforeCompile = (shader) => {
		shader.vertexShader = injectWallVaryings(shader.vertexShader);
		shader.fragmentShader = `
			${GLSL_TISSUE_COMMON}
			${shader.fragmentShader}`
			.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
				float chSide = clamp(vWallCoord.x, 0.0, 1.0);
				float chU = clamp(vWallCoord.y, 0.0, 1.0);
				float isCut = step(0.5, vWallCoord.z);
				float chPhi = tissuePhi();
				float fwCh = length(fwidth(vTissuePos));
				float aaCh = 1.0 - smoothstep(0.10, 0.42, fwCh);

				float chWarp = 1.9 * tissueNoise(vTissuePos * 0.85);
				float haller = 1.0 - smoothstep(0.05, 0.42, abs(sin(12.0 * chPhi + 4.5 * chU + chWarp)));
				float sattler = mix(0.0, 1.0 - smoothstep(0.04, 0.36, abs(sin(26.0 * chPhi - 7.0 * chU + 2.4 * tissueNoise(vTissuePos * 1.9)))), aaCh);
				float stromaMottle = 0.65 * tissueNoise(vTissuePos * 1.1) + 0.35 * mix(0.5, tissueNoise(vTissuePos * 3.1), aaCh);
				float melanocyte = smoothstep(0.52, 0.82, stromaMottle);

				vec3 choroidDark = vec3(0.0685, 0.0116, 0.0123);
				vec3 choroidMid = vec3(0.1470, 0.0212, 0.0176);
				vec3 hallerRed = vec3(0.2232, 0.0262, 0.0212);
				vec3 melaninPatch = vec3(0.0284, 0.0065, 0.0070);

				vec3 surfCol = mix(choroidDark, choroidMid, 0.45 + 0.55 * stromaMottle);
				surfCol = mix(surfCol, melaninPatch, 0.58 * melanocyte);
				surfCol = mix(surfCol, hallerRed, clamp(0.62 * haller + 0.32 * sattler, 0.0, 0.85));
				float ciliaryJoin = smoothstep(${(ORA_Z - 1.6).toFixed(2)}, ${ORA_Z.toFixed(2)}, vTissuePos.z);
				surfCol = mix(surfCol, vec3(0.185, 0.068, 0.058), 0.72 * ciliaryJoin);

				// Blood-filled cutaway wall with cross-sectioned vascular lumina.
				float cutSpots = smoothstep(0.62, 0.82, tissueNoise(vTissuePos * 6.5)) * aaCh;
				vec3 cutBlood = mix(vec3(0.1095, 0.0097, 0.0110), choroidDark, 0.35 * chSide);
				cutBlood = mix(cutBlood, vec3(0.2582, 0.0194, 0.0176), 0.72 * cutSpots);

				diffuseColor.rgb = mix(surfCol, cutBlood, isCut);`,
			)
			.replace(
				"#include <roughnessmap_fragment>",
				`#include <roughnessmap_fragment>
				roughnessFactor = mix(roughnessFactor, 0.36, 0.5 * haller * (1.0 - isCut) + 0.55 * isCut);`,
			)
			.replace(
				"#include <normal_fragment_maps>",
				`#include <normal_fragment_maps>
				float chHeight = (0.005 * haller + 0.0025 * sattler) * (1.0 - isCut) * aaCh;
				normal = perturbTissueNormal(-vViewPosition, normal, chHeight, faceDirection);`,
			);
	};
	material.customProgramCacheKey = () => "choroid-coat-v1";
	return material;
}

function materialForPart(key: string, color: string): THREE.Material {
	if (key === "sclera") return scleralMaterial();
	if (key === "retina") return createRetinaMaterial();
	if (key === "optic-nerve") return createOpticNerveMaterial();
	if (key === "nerve-sheath") return createNerveSheathMaterial();
	if (key === "choroid") return createChoroidMaterial();
	return new THREE.MeshStandardMaterial({
		color,
		side: THREE.FrontSide,
		roughness: 0.9,
		metalness: 0,
		envMapIntensity: 0.3,
	});
}

export function createPosteriorEye({
	lesson = false,
}: {
	lesson?: boolean;
} = {}) {
	const group = new THREE.Group();
	group.name = "posterior-eye";
	const parts = new Map<
		string,
		{ group: THREE.Group; whole: THREE.Mesh; cut: THREE.Mesh }
	>();
	function part(key: string, surface: Surface, color: string, rows = 64) {
		const material = materialForPart(key, color);
		const whole = new THREE.Mesh(
			wallGeometry(
				surface,
				false,
				rows,
				key.includes("nerve"),
				key === "optic-nerve",
			),
			material,
		);
		const cut = lesson
			? whole
			: new THREE.Mesh(
					wallGeometry(
						surface,
						true,
						rows,
						key.includes("nerve"),
						key === "optic-nerve",
					),
					material,
				);
		if (key === "retina") {
			const background = new THREE.Color("#9f431b");
			for (const mesh of cut === whole ? [whole] : [whole, cut]) {
				const p = mesh.geometry.getAttribute("position");
				const colors: number[] = [];
				for (let i = 0; i < p.count; i++) {
					colors.push(background.r, background.g, background.b);
				}
				mesh.geometry.setAttribute(
					"color",
					new THREE.Float32BufferAttribute(colors, 3),
				);
			}
		}
		const node = new THREE.Group();
		node.name = key;
		node.add(whole);
		if (cut !== whole) node.add(cut);
		group.add(node);
		parts.set(key, { group: node, whole, cut });
	}
	for (const coat of eyeCoats.filter((c) => !lesson || c.key === "retina"))
		part(coat.key, coatSurface(coat, lesson), coat.color, 96);
	const discDistance = CUP_RADIUS * Math.cos(CANAL_ANGLE);
	const exitDistance = eyeCoats[2].outer * Math.cos(CANAL_ANGLE);
	const exitRadius = exitDistance * Math.tan(CANAL_ANGLE);
	function nerveSurface(sheath: boolean): Surface {
		return (side, u, phi) => {
			// Exact cone inside the canal. The external bend and post-laminar
			// myelination expansion begin only after the scleral exit.
			const distance = sheath
				? THREE.MathUtils.lerp(exitDistance, 21, u)
				: u <= 1 / 3
					? THREE.MathUtils.lerp(discDistance, exitDistance, u * 3)
					: THREE.MathUtils.lerp(exitDistance, 21, (u - 1 / 3) * 1.5);
			const t = Math.max(0, (distance - exitDistance) / (21 - exitDistance));
			const point = centre
				.clone()
				.addScaledVector(axis, distance)
				.addScaledVector(tangent, 2.4 * t * t);
			const direction = axis
				.clone()
				.addScaledVector(tangent, (4.8 * t) / (21 - exitDistance))
				.normalize();
			const across = new THREE.Vector3(-direction.z, 0, direction.x);
			const baseCoreRadius =
				distance <= exitDistance
					? distance * Math.tan(CANAL_ANGLE)
					: THREE.MathUtils.lerp(
							exitRadius,
							1.42,
							THREE.MathUtils.smoothstep(t, 0, 0.22),
						);
			const waviness =
				!sheath && distance > exitDistance
					? 0.018 *
						THREE.MathUtils.smoothstep(t, 0.04, 0.24) *
						(0.6 * Math.sin(phi * 5 + t * 14) + 0.4 * Math.sin(phi * 8 - t * 9))
					: 0;
			const coreRadius = baseCoreRadius + waviness;
			let r: number;
			if (sheath) {
				const innerSheath =
					baseCoreRadius + 0.08 * THREE.MathUtils.smoothstep(t, 0.02, 0.28);
				const outerSheath =
					baseCoreRadius + 0.42 + 0.34 * Math.exp(-((t / 0.14) ** 2));
				r = THREE.MathUtils.lerp(innerSheath, outerSheath, side);
				// Seat the scleral-dural fillet flare cleanly on the outer scleral sphere.
				const scleralSeat = Math.sqrt(
					Math.max(0, eyeCoats[2].outer ** 2 - r * r),
				);
				point.addScaledVector(
					axis,
					(scleralSeat - exitDistance) * Math.exp(-((t / 0.08) ** 2)),
				);
			} else {
				r = side * coreRadius;
			}
			// The cut face follows the disc depression; no flat cap occludes it.
			if (!sheath && u <= 1 / 3)
				point.addScaledVector(axis, opticDiscDepth(r) * (1 - 3 * u));
			return point
				.addScaledVector(across, r * Math.cos(phi))
				.add(new THREE.Vector3(0, r * Math.sin(phi), 0));
		};
	}
	part("optic-nerve", nerveSurface(false), "#e4bc79", 48);
	part("nerve-sheath", nerveSurface(true), "#c9bea6", 48);
	const surface = lesson ? null : createOcularSurface();
	if (surface) group.add(surface);
	const vessels = createRetinalVessels();
	group.add(vessels);
	const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e4);
	const cutPlanes = [cutPlane];
	const clippableMaterials = new Set<THREE.Material>();
	for (const overlay of [vessels, surface])
		overlay?.traverse((object) => {
			if (object instanceof THREE.Mesh) {
				if (Array.isArray(object.material)) {
					for (const m of object.material) clippableMaterials.add(m);
				} else if (object.material) {
					clippableMaterials.add(object.material);
				}
			}
		});
	for (const material of clippableMaterials)
		material.clippingPlanes = cutPlanes;
	const retinaMat = parts.get("retina")?.whole.material as
		| THREE.MeshPhysicalMaterial
		| undefined;
	const showCapillaries = retinaMat?.userData.showCapillaries as
		| { value: number }
		| undefined;
	return {
		group,
		update(
			section: boolean,
			visible = { choroid: true, sclera: true, nerve: true },
			landmarks = true,
		) {
			vessels.visible = landmarks;
			if (showCapillaries) showCapillaries.value = landmarks ? 1 : 0;
			if (surface) surface.visible = visible.sclera;
			cutPlane.constant = section ? 0 : 1e4;
			for (const [key, item] of parts) {
				item.whole.visible = item.cut === item.whole || !section;
				if (item.cut !== item.whole) item.cut.visible = section;
				item.group.visible =
					key === "choroid"
						? visible.choroid
						: key === "sclera"
							? visible.sclera
							: key === "nerve-sheath"
								? visible.nerve && visible.sclera
								: key.includes("nerve")
									? visible.nerve
									: true;
			}
		},
	};
}
