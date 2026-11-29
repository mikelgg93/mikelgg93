import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { CORNEAL_APEX_Z, POSTERIOR_CORNEAL_APEX_Z } from "../eyeDimensions";
import { LENS_THICKNESS, lensSurfaceZ } from "../lens/lensConstruction";
import { CUP_CENTRE_Z, CUP_RADIUS } from "./retinaModel";

// Chosen geometry in mm. The RPE is represented by the outer retinal boundary.
export const RETINAL_WALL = 0.3;
export const CHOROID_WALL = 0.4;
export const SCLERAL_WALL = 0.7;
export const PIT_DEPTH = 0.1;
export const PIT_WIDTH = 0.65;
export const MACULA_RADIUS = 2.75;
export const DISC_ANGLE = 0.39; // ~4.2 mm surface distance from the fovea
export const CANAL_ANGLE = Math.asin(1.05 / CUP_RADIUS); // enlarged disc opening
export const biometry = {
	cct: CORNEAL_APEX_Z - POSTERIOR_CORNEAL_APEX_Z,
	acd: POSTERIOR_CORNEAL_APEX_Z - (LENS_THICKNESS * lensSurfaceZ(0)) / 2,
	lt: LENS_THICKNESS,
	axl: CORNEAL_APEX_Z - (CUP_CENTRE_Z - CUP_RADIUS - RETINAL_WALL),
};
export function innerRetinalRadius(direction: THREE.Vector3) {
	const z = Number.isFinite(direction.z)
		? THREE.MathUtils.clamp(-direction.z, -1, 1)
		: 1;
	const distance = CUP_RADIUS * Math.acos(z);
	return CUP_RADIUS + PIT_DEPTH * Math.exp(-((distance / PIT_WIDTH) ** 2));
}
const _retinalDir = new THREE.Vector3();
const _retinalInward = new THREE.Vector3();
const _cupCentre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
// A point on the SAME inner surface used by the coat mesh, then lifted into
// the vitreous for vessel tubes. Iteration accounts for the radial pit profile.
export function retinalPoint(
	x: number,
	y: number,
	lift = 0,
	target = new THREE.Vector3(),
) {
	const sx = Number.isFinite(x) ? x : 0;
	const sy = Number.isFinite(y) ? y : 0;
	const slift = Number.isFinite(lift) ? lift : 0;
	let radius = CUP_RADIUS;
	for (let i = 0; i < 8; i++) {
		const zSq = Math.max(0, radius * radius - sx * sx - sy * sy);
		_retinalDir.set(sx, sy, -Math.sqrt(zSq)).divideScalar(radius);
		radius = innerRetinalRadius(_retinalDir);
	}
	const zSq = Math.max(0, radius * radius - sx * sx - sy * sy);
	const base = target.set(sx, sy, CUP_CENTRE_Z - Math.sqrt(zSq));
	if (slift === 0) return base;
	_retinalInward.copy(_cupCentre).sub(base);
	if (_retinalInward.lengthSq() > 1e-12) _retinalInward.normalize();
	else _retinalInward.set(0, 0, 1);
	return base.addScaledVector(_retinalInward, slift);
}
export const retinalLandmarks = [
	{ en: "Foveal pit", es: "Fosita foveal", point: retinalPoint(0, 0) },
	{ en: "Macula", es: "Mácula", point: retinalPoint(-1.8, -0.8) },
	{
		en: "Optic disc · nasal",
		es: "Papila · nasal",
		point: new THREE.Vector3(
			CUP_RADIUS * Math.sin(DISC_ANGLE),
			0,
			CUP_CENTRE_Z - CUP_RADIUS * Math.cos(DISC_ANGLE),
		),
	},
] as const;

type VesselPath = {
	points: THREE.Vector2[];
	radius: number;
	artery: boolean;
	parent?: number;
	parentFraction?: number;
	crossings?: number[];
};

function seededNoise(seed: number) {
	const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
	return (s - Math.floor(s)) * 2 - 1;
}

function organicSpline(
	rawPoints: readonly [number, number][],
	seed: number,
	amplitude: number,
	segments: number,
	minFovealRadius = 0,
) {
	const base = new THREE.SplineCurve(
		rawPoints.map(([x, y]) => new THREE.Vector2(x, y)),
	);
	const points: THREE.Vector2[] = [];
	for (let i = 0; i <= segments; i++) {
		const t = i / segments;
		const p = base.getPoint(t);
		if (i > 0 && i < segments && amplitude > 0) {
			const tangent = base.getTangent(t);
			const env = Math.sin(t * Math.PI);
			const offset =
				env *
				amplitude *
				(0.65 * seededNoise(seed + i * 3.7) + 0.35 * Math.sin(i * 2.1 + seed));
			p.x -= tangent.y * offset;
			p.y += tangent.x * offset;
		}
		if (minFovealRadius > 0) {
			const r = p.length();
			if (r < minFovealRadius && r > 1e-6)
				p.multiplyScalar(minFovealRadius / r);
		}
		points.push(p);
	}
	return points;
}

function detectCrossings(
	arteryPoints: THREE.Vector2[],
	veins: readonly VesselPath[],
	discX: number,
	minT = 0,
) {
	const samples = 120;
	const aPts = new THREE.SplineCurve(arteryPoints).getPoints(samples);
	const crossings: number[] = [];
	for (const vein of veins) {
		const vPts = new THREE.SplineCurve(vein.points).getPoints(samples);
		for (let i = 0; i < samples; i++) {
			const a0 = aPts[i]!,
				a1 = aPts[i + 1]!;
			const dax = a1.x - a0.x,
				day = a1.y - a0.y;
			for (let j = 0; j < samples; j++) {
				const v0 = vPts[j]!,
					v1 = vPts[j + 1]!;
				const dvx = v1.x - v0.x,
					dvy = v1.y - v0.y;
				const denom = dax * dvy - day * dvx;
				if (Math.abs(denom) < 1e-9) continue;
				const qpx = v0.x - a0.x,
					qpy = v0.y - a0.y;
				const s = (qpx * dvy - qpy * dvx) / denom;
				const u = (qpx * day - qpy * dax) / denom;
				if (s >= 0 && s <= 1 && u >= 0 && u <= 1) {
					const ix = a0.x + s * dax,
						iy = a0.y + s * day;
					if (Math.hypot(ix - discX, iy) < 0.75) continue;
					const t = (i + s) / samples;
					if (t < minT) continue;
					if (crossings.every((c) => Math.abs(c - t) > 0.05)) crossings.push(t);
				}
			}
		}
	}
	return crossings;
}

// Asymmetric organic retinal vasculature: 4 primary arcades rooted in the optic
// disc cup, 4 nasal branches, second-order arterial & venous branches, macular
// twigs framing a ~0.5 mm FAZ, and AV crossings. Not a physiological vascular model.
export function vesselPaths(): VesselPath[] {
	const discX = CUP_RADIUS * Math.sin(DISC_ANGLE);
	const paths: VesselPath[] = [];
	const addPrimary = (
		radius: number,
		artery: boolean,
		raw: readonly [number, number][],
		seed: number,
		amplitude = 0.14,
	) => {
		const index = paths.length;
		paths.push({
			radius,
			artery,
			points: organicSpline(raw, seed, amplitude, 9),
		});
		return index;
	};
	const addBranch = (
		parentIndex: number,
		parentFraction: number,
		radiusScale: number,
		artery: boolean,
		tail: readonly [number, number][],
		seed: number,
		amplitude = 0.08,
		minFovealRadius = 0,
	) => {
		const parent = paths[parentIndex]!;
		const joint = new RetinalVesselCurve(parent.points, 0).getPointAt(
			parentFraction,
		);
		const raw: [number, number][] = [[joint.x, joint.y], ...tail];
		paths.push({
			radius: parent.radius * vesselTaper(parentFraction) * radiusScale,
			artery,
			parent: parentIndex,
			parentFraction,
			points: organicSpline(raw, seed, amplitude, 6, minFovealRadius),
		});
	};

	// 4 primary temporal arcades rooted in the optic disc cup (broken mirror symmetry).
	const supTempArt = addPrimary(
		0.036,
		true,
		[
			[discX - 0.08, 0.14],
			[3.25, 1.35],
			[1.45, 2.75],
			[-1.25, 3.25],
			[-4.05, 2.65],
			[-6.25, 1.75],
		],
		11,
		0.13,
	);
	const supTempVein = addPrimary(
		0.052,
		false,
		[
			[discX + 0.09, 0.24],
			[3.55, 1.1],
			[1.95, 2.3],
			[-0.85, 3.45],
			[-3.85, 2.95],
			[-6.55, 2.15],
		],
		23,
		0.14,
	);
	const infTempArt = addPrimary(
		0.034,
		true,
		[
			[discX + 0.05, -0.15],
			[3.15, -1.05],
			[1.65, -3.0],
			[-1.45, -3.1],
			[-4.45, -2.35],
			[-6.35, -1.55],
		],
		37,
		0.13,
	);
	const infTempVein = addPrimary(
		0.048,
		false,
		[
			[discX - 0.05, -0.25],
			[3.5, -1.45],
			[1.75, -2.55],
			[-1.15, -3.4],
			[-4.1, -2.85],
			[-6.65, -2.1],
		],
		49,
		0.14,
	);

	// Asymmetric nasal branches rooted in the optic disc cup.
	addPrimary(
		0.025,
		true,
		[
			[discX + 0.08, 0.14],
			[5.35, 1.45],
			[6.45, 3.15],
			[6.15, 5.05],
		],
		61,
		0.1,
	);
	addPrimary(
		0.036,
		false,
		[
			[discX + 0.14, 0.25],
			[5.7, 1.25],
			[6.75, 2.85],
			[6.85, 4.85],
		],
		73,
		0.11,
	);
	addPrimary(
		0.024,
		true,
		[
			[discX + 0.06, -0.14],
			[5.55, -1.3],
			[6.75, -2.85],
			[7.05, -4.6],
		],
		89,
		0.1,
	);
	addPrimary(
		0.034,
		false,
		[
			[discX + 0.12, -0.24],
			[5.25, -1.55],
			[6.35, -3.3],
			[6.45, -5.25],
		],
		97,
		0.11,
	);

	// Second-order arterial branches (superior & inferior, distinct routes).
	addBranch(
		supTempArt,
		0.29,
		0.64,
		true,
		[
			[1.75, 4.25],
			[1.05, 5.7],
		],
		103,
	);
	addBranch(
		supTempArt,
		0.56,
		0.62,
		true,
		[
			[-1.85, 4.85],
			[-2.55, 6.25],
		],
		117,
	);
	addBranch(
		supTempArt,
		0.78,
		0.58,
		true,
		[
			[-5.15, 3.85],
			[-6.35, 4.95],
		],
		131,
	);

	addBranch(
		infTempArt,
		0.31,
		0.65,
		true,
		[
			[1.45, -4.25],
			[0.95, -5.6],
		],
		149,
	);
	addBranch(
		infTempArt,
		0.54,
		0.61,
		true,
		[
			[-1.95, -4.65],
			[-2.75, -6.05],
		],
		163,
	);
	addBranch(
		infTempArt,
		0.76,
		0.57,
		true,
		[
			[-5.25, -3.7],
			[-6.15, -4.85],
		],
		179,
	);

	// Second-order venous branches (superior & inferior, asymmetric tributaries).
	addBranch(
		supTempVein,
		0.38,
		0.65,
		false,
		[
			[0.85, 4.35],
			[0.15, 5.55],
		],
		191,
	);
	addBranch(
		supTempVein,
		0.61,
		0.62,
		false,
		[
			[-2.35, 4.75],
			[-3.15, 5.9],
		],
		211,
	);
	addBranch(
		supTempVein,
		0.8,
		0.58,
		false,
		[
			[-5.45, 3.55],
			[-6.65, 4.45],
		],
		227,
	);

	addBranch(
		infTempVein,
		0.35,
		0.64,
		false,
		[
			[1.05, -4.35],
			[0.35, -5.5],
		],
		241,
	);
	addBranch(
		infTempVein,
		0.58,
		0.61,
		false,
		[
			[-1.45, -4.75],
			[-1.85, -6.1],
		],
		257,
	);
	addBranch(
		infTempVein,
		0.79,
		0.57,
		false,
		[
			[-5.1, -4.3],
			[-6.2, -5.5],
		],
		271,
	);

	// Fine macular twigs framing the central ~0.5 mm FAZ without encroaching on it.
	addBranch(
		supTempArt,
		0.25,
		0.44,
		true,
		[
			[1.25, 1.2],
			[0.62, 0.62],
		],
		283,
		0.025,
		0.76,
	);
	addBranch(
		supTempVein,
		0.45,
		0.42,
		false,
		[
			[0.18, 1.75],
			[-0.14, 0.84],
		],
		293,
		0.025,
		0.76,
	);
	addBranch(
		supTempArt,
		0.59,
		0.44,
		true,
		[
			[-1.25, 1.68],
			[-0.82, 0.72],
			[-0.7, 0.44],
		],
		307,
		0.025,
		0.76,
	);
	addBranch(
		infTempVein,
		0.27,
		0.42,
		false,
		[
			[1.15, -1.15],
			[0.64, -0.54],
		],
		317,
		0.025,
		0.76,
	);
	addBranch(
		infTempArt,
		0.37,
		0.44,
		true,
		[
			[0.55, -1.65],
			[0.14, -0.84],
		],
		331,
		0.025,
		0.76,
	);
	addBranch(
		infTempVein,
		0.6,
		0.42,
		false,
		[
			[-1.2, -1.65],
			[-0.78, -0.62],
			[-0.66, -0.48],
		],
		347,
		0.025,
		0.76,
	);

	const veins = paths.filter((p) => !p.artery);
	for (const p of paths) {
		if (!p.artery) continue;
		const crossings = detectCrossings(
			p.points,
			veins,
			discX,
			p.parent !== undefined ? 0.05 : 0,
		);
		if (crossings.length > 0) p.crossings = crossings;
	}
	return paths;
}
export class RetinalVesselCurve extends THREE.Curve<THREE.Vector3> {
	private route: THREE.SplineCurve;
	private splinePoint = new THREE.Vector2();
	constructor(
		points: THREE.Vector2[],
		private lift: number,
		private crossings?: readonly number[],
	) {
		super();
		this.route = new THREE.SplineCurve(points);
	}
	override getPoint(t: number, target = new THREE.Vector3()) {
		const p = this.route.getPoint(t, this.splinePoint);
		let extraLift = 0;
		if (this.crossings && this.crossings.length > 0) {
			let bump = 0;
			for (const tc of this.crossings) {
				const d = (t - tc) / 0.04;
				bump = Math.max(bump, Math.exp(-d * d));
			}
			extraLift = 0.035 * bump;
		}
		return retinalPoint(p.x, p.y, this.lift + extraLift, target);
	}
}
export function vesselTaper(t: number) {
	const clamped = Number.isFinite(t) ? THREE.MathUtils.clamp(t, 0, 1) : 0;
	return 1 - 0.65 * clamped ** 0.8;
}
export function createRetinalVessels() {
	const group = new THREE.Group();
	group.name = "retinal-vessels";
	const artery = new THREE.MeshPhysicalMaterial({
		color: "#b82e28",
		roughness: 0.24,
		metalness: 0,
		clearcoat: 0.9,
		clearcoatRoughness: 0.08,
	});
	const vein = new THREE.MeshPhysicalMaterial({
		color: "#5e1d2b",
		roughness: 0.24,
		metalness: 0,
		clearcoat: 0.9,
		clearcoatRoughness: 0.08,
	});
	const strokeMaterials = ["#b82e28", "#5e1d2b"].map(
		(color) =>
			new LineMaterial({
				color,
				linewidth: 1.2,
				depthWrite: false,
				clipping: true,
			}),
	);
	const radialSegments = 12;
	const cupCentre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
	const inward = new THREE.Vector3();
	for (const path of vesselPaths()) {
		const curve = new RetinalVesselCurve(
			path.points,
			path.radius + 0.008,
			path.crossings,
		);
		const geometry = new THREE.TubeGeometry(
			curve,
			80,
			path.radius,
			radialSegments,
			false,
		);
		const positions = geometry.getAttribute("position"),
			centre = new THREE.Vector3(),
			point = new THREE.Vector3();
		// Taper along the route, shifting the centreline along the surface normal
		// so peripheral tubes stay against the retinal wall.
		for (let ring = 0; ring <= 80; ring++) {
			const t = ring / 80,
				scale = vesselTaper(t);
			curve.getPointAt(t, centre);
			inward.copy(cupCentre).sub(centre).normalize();
			const shift = -path.radius * (1 - scale);
			for (let j = 0; j <= radialSegments; j++) {
				const i = ring * (radialSegments + 1) + j;
				point
					.fromBufferAttribute(positions, i)
					.sub(centre)
					.multiplyScalar(scale)
					.add(centre)
					.addScaledVector(inward, shift);
				positions.setXYZ(i, point.x, point.y, point.z);
			}
		}
		positions.needsUpdate = true;
		geometry.computeVertexNormals();
		geometry.computeBoundingSphere();
		const mesh = new THREE.Mesh(geometry, path.artery ? artery : vein);
		mesh.userData.parentFraction = path.parentFraction ?? 0;
		mesh.userData.radialSegments = radialSegments;
		group.add(mesh);
		// A small screen-space stroke preserves the route when the physical tube
		// becomes subpixel. It is a drawing aid, not another vessel diameter.
		const route = Array.from({ length: 81 }, (_, i) => {
			const t = i / 80;
			const p = curve.getPointAt(t);
			inward.copy(cupCentre).sub(p).normalize();
			p.addScaledVector(inward, -path.radius * (1 - vesselTaper(t)));
			return p;
		});
		const stroke = new Line2(
			new LineGeometry().setPositions(route.flatMap((p) => p.toArray())),
			strokeMaterials[path.artery ? 0 : 1],
		);
		stroke.name = "vessel-stroke";
		stroke.userData.parentFraction = path.parentFraction ?? 0;
		group.add(stroke);
	}
	group.add(createOpticDisc());
	return group;
}

// One nerve-head boundary, shared by the disc and cut nerve tissue.
export function opticDiscDepth(radius: number) {
	if (!Number.isFinite(radius)) return 0;
	return (
		0.1 *
		Math.max(
			0,
			Math.exp(-((radius / 0.4) ** 2)) - Math.exp(-((1.05 / 0.4) ** 2)),
		)
	);
}
// A restrained schematic nerve-head surface; not a clinical cup/disc model.
function createOpticDisc() {
	const axis = new THREE.Vector3(
			Math.sin(DISC_ANGLE),
			0,
			-Math.cos(DISC_ANGLE),
		),
		tangent = new THREE.Vector3(Math.cos(DISC_ANGLE), 0, Math.sin(DISC_ANGLE));
	const centre = new THREE.Vector3(0, 0, CUP_CENTRE_Z).addScaledVector(
		axis,
		CUP_RADIUS * Math.cos(CANAL_ANGLE),
	);
	const positions: number[] = [],
		indices: number[] = [];
	const at = (r: number, phi: number) =>
		centre
			.clone()
			.addScaledVector(tangent, r * Math.cos(phi))
			.add(new THREE.Vector3(0, r * Math.sin(phi), 0))
			.addScaledVector(axis, opticDiscDepth(r));
	positions.push(...at(0, 0).toArray());
	for (let ring = 1; ring <= 12; ring++)
		for (let j = 0; j < 64; j++)
			positions.push(...at((1.05 * ring) / 12, (j * Math.PI) / 32).toArray());
	for (let j = 0; j < 64; j++) {
		indices.push(0, 1 + j, 1 + ((j + 1) % 64));
		for (let r = 1; r < 12; r++) {
			const a = 1 + (r - 1) * 64 + j,
				b = 1 + (r - 1) * 64 + ((j + 1) % 64);
			indices.push(a, a + 64, b, a + 64, b + 64, b);
		}
	}
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(positions, 3),
	);
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	geometry.computeBoundingSphere();
	const material = new THREE.MeshPhysicalMaterial({
		color: 0xffffff,
		roughness: 0.58,
		metalness: 0,
		clearcoat: 0.48,
		clearcoatRoughness: 0.22,
		side: THREE.DoubleSide,
	});
	material.onBeforeCompile = (shader) => {
		shader.vertexShader =
			`varying vec2 discLocal;\n${shader.vertexShader}`.replace(
				"#include <begin_vertex>",
				`#include <begin_vertex>
				vec3 discDelta = transformed - vec3(${centre.x.toFixed(5)}, ${centre.y.toFixed(5)}, ${centre.z.toFixed(5)});
				discLocal = vec2(dot(discDelta, vec3(${tangent.x.toFixed(5)}, ${tangent.y.toFixed(5)}, ${tangent.z.toFixed(5)})), discDelta.y);`,
			);
		shader.fragmentShader = `
			varying vec2 discLocal;
			float discHash(vec2 p) {
				vec3 p3 = fract(vec3(p.xyx) * 0.1031);
				p3 += dot(p3, p3.yzx + 33.33);
				return fract((p3.x + p3.y) * p3.z);
			}
			float discNoise(vec2 p) {
				vec2 i = floor(p), f = fract(p);
				f = f * f * (3.0 - 2.0 * f);
				return mix(
					mix(discHash(i), discHash(i + vec2(1.0, 0.0)), f.x),
					mix(discHash(i + vec2(0.0, 1.0)), discHash(i + vec2(1.0, 1.0)), f.x),
					f.y
				);
			}
			${shader.fragmentShader}`.replace(
			"#include <color_fragment>",
			`#include <color_fragment>
			float discR = length(discLocal);
			float discAngle = discR > 1e-4 ? atan(discLocal.y, discLocal.x) : 0.0;
			// Zone 1: pale yellow-ivory central physiological cup (#eed6b5) + lamina cribrosa pores.
			vec3 cupColor = vec3(0.8550, 0.6724, 0.4621);
			vec2 poreUv = discLocal * vec2(14.0, 11.5)
				+ 0.35 * vec2(discNoise(discLocal * 6.0), discNoise(discLocal * 6.0 + 7.3));
			vec2 poreCell = fract(poreUv) - 0.5;
			float pore = 1.0 - smoothstep(0.14, 0.34, length(poreCell));
			float aaDisc = 1.0 - smoothstep(0.06, 0.22, length(fwidth(discLocal)));
			float cupFloor = 1.0 - smoothstep(0.16, 0.42, discR);
			cupColor = mix(cupColor, vec3(0.4793, 0.3325, 0.2159), 0.38 * pore * cupFloor * aaDisc);

			// Zone 2: warm salmon neuroretinal rim (#dfa486) with subtle radial nerve-fibre blush.
			vec3 rimColor = vec3(0.7379, 0.3712, 0.2384)
				* (0.96 + 0.04 * discNoise(vec2(discAngle * 6.0, discR * 8.0)));
			vec3 discCol = mix(cupColor, rimColor, smoothstep(0.28, 0.56, discR));

			// Zone 3: peripapillary Elschnig rim blending smoothly into the fundus (#9f431b).
			float elschnig = exp(-pow((discR - 0.91) / 0.055, 2.0));
			discCol = mix(discCol, vec3(0.8070, 0.6038, 0.4564), 0.45 * elschnig);
			diffuseColor.rgb = mix(discCol, vec3(0.3467, 0.0561, 0.0110), smoothstep(0.91, 1.05, discR));`,
		);
	};
	material.customProgramCacheKey = () => "optic-disc-v1";
	const disc = new THREE.Mesh(geometry, material);
	disc.name = "optic-disc";
	return disc;
}
