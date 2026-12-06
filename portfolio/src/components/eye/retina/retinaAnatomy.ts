import * as THREE from "three";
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
const _discX = CUP_RADIUS * Math.sin(DISC_ANGLE);
const _discAxis = new THREE.Vector3(
	Math.sin(DISC_ANGLE),
	0,
	-Math.cos(DISC_ANGLE),
);
const _discTangent = new THREE.Vector3(
	Math.cos(DISC_ANGLE),
	0,
	Math.sin(DISC_ANGLE),
);
const _discBaseDistance = CUP_RADIUS * Math.cos(CANAL_ANGLE);
const _discPlaneCentre = new THREE.Vector3(0, 0, CUP_CENTRE_Z).addScaledVector(
	_discAxis,
	_discBaseDistance,
);
const _discDelta = new THREE.Vector3();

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
			extraLift = 0.032 * bump;
		}
		let cupSink = 0;
		if (Math.hypot(p.x - _discX, p.y) < 1.2) {
			const base = retinalPoint(p.x, p.y, 0, target);
			_discDelta.copy(base).sub(_discPlaneCentre);
			const rDisc = Math.hypot(_discDelta.dot(_discTangent), _discDelta.y);
			if (rDisc < 1.05) {
				const chordOffset = CUP_RADIUS - Math.hypot(_discBaseDistance, rDisc);
				cupSink = opticDiscDepth(rDisc) - chordOffset;
			}
		}
		return retinalPoint(p.x, p.y, this.lift + extraLift - cupSink, target);
	}
}
export function vesselTaper(t: number) {
	const clamped = Number.isFinite(t) ? THREE.MathUtils.clamp(t, 0, 1) : 0;
	return 1 - 0.78 * clamped ** 0.82;
}
function createVesselMaterial(artery: boolean) {
	const material = new THREE.MeshPhysicalMaterial({
		color: artery ? "#b22622" : "#5d1828",
		roughness: artery ? 0.22 : 0.26,
		metalness: 0,
		clearcoat: artery ? 0.88 : 0.82,
		clearcoatRoughness: artery ? 0.1 : 0.14,
	});
	const edgeColor = artery
		? "vec3(0.1800, 0.0060, 0.0070)"
		: "vec3(0.0380, 0.0030, 0.0090)";
	const edgeWeight = artery ? "0.58" : "0.62";
	const reflexColor = artery
		? "vec3(0.9600, 0.6200, 0.5200)"
		: "vec3(0.5400, 0.2400, 0.3000)";
	const reflexPower = artery ? "10.0" : "4.5";
	const reflexMix = artery ? "0.55" : "0.22";
	const reflexGlow = artery ? "0.18" : "0.06";
	material.onBeforeCompile = (shader) => {
		shader.vertexShader =
			`varying vec2 vesselUv;\n${shader.vertexShader}`.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\n\t\t\tvesselUv = uv;",
			);
		shader.fragmentShader =
			`varying vec2 vesselUv;\n${shader.fragmentShader}`.replace(
				"#include <emissivemap_fragment>",
				`#include <emissivemap_fragment>
				vec3 vesselViewDir = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
				float vesselNV = clamp(dot(normal, vesselViewDir), 0.0, 1.0);
				float vesselFresnel = pow(1.0 - abs(dot(normal, vesselViewDir)), 2.2);
				float vesselReflex = pow(vesselNV, ${reflexPower});
				float vesselTip = smoothstep(0.85, 1.0, vesselUv.x);
				diffuseColor.rgb = mix(diffuseColor.rgb, ${edgeColor}, ${edgeWeight} * vesselFresnel);
				diffuseColor.rgb = mix(diffuseColor.rgb, ${reflexColor}, ${reflexMix} * vesselReflex * (1.0 - vesselTip));
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3467, 0.0561, 0.0110), vesselTip);
				roughnessFactor = mix(roughnessFactor, 0.08, 0.65 * vesselReflex * (1.0 - vesselTip));
				roughnessFactor = mix(roughnessFactor, 0.42, vesselTip);
				totalEmissiveRadiance += ${reflexColor} * (${reflexGlow} * vesselReflex * (1.0 - vesselTip));`,
			);
	};
	material.customProgramCacheKey = () =>
		artery ? "retinal-vessel-v1" : "retinal-vessel-vein-v1";
	return material;
}
function createCentralTrunks(
	artery: THREE.MeshPhysicalMaterial,
	vein: THREE.MeshPhysicalMaterial,
) {
	const cupFloor = _discPlaneCentre
		.clone()
		.addScaledVector(_discAxis, -0.002 + opticDiscDepth(0));
	const specs = [
		{ material: artery, radius: 0.04, sign: -1 },
		{ material: vein, radius: 0.054, sign: 1 },
	] as const;
	return specs.map(({ material, radius, sign }) => {
		const pts: THREE.Vector3[] = [];
		const depths = [0.035, -0.02, 0.25, 0.62, 1.02, 1.42, 1.8];
		for (let i = 0; i < depths.length; i++) {
			const s = i / (depths.length - 1);
			const phase = s * Math.PI * 1.4;
			const radial = 0.058 + 0.014 * (1 - s);
			pts.push(
				cupFloor
					.clone()
					.addScaledVector(_discAxis, depths[i]!)
					.addScaledVector(_discTangent, sign * radial * Math.cos(phase))
					.add(new THREE.Vector3(0, -sign * radial * Math.sin(phase), 0)),
			);
		}
		const curve = new THREE.CatmullRomCurve3(pts);
		const radialSegments = 8;
		const geometry = new THREE.TubeGeometry(
			curve,
			80,
			radius,
			radialSegments,
			false,
		);
		geometry.computeVertexNormals();
		geometry.computeBoundingSphere();
		const mesh = new THREE.Mesh(geometry, material);
		mesh.name = "central-retinal-trunk";
		mesh.userData.isCentralTrunk = true;
		mesh.userData.radialSegments = radialSegments;
		mesh.userData.parentFraction = 0;
		return mesh;
	});
}
export function createRetinalVessels() {
	const group = new THREE.Group();
	group.name = "retinal-vessels";
	const artery = createVesselMaterial(true);
	const vein = createVesselMaterial(false);
	const radialSegments = 12;
	const cupCentre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
	const inward = new THREE.Vector3();
	for (const path of vesselPaths()) {
		const liftRatio = 0.42;
		const curve = new RetinalVesselCurve(
			path.points,
			path.radius * liftRatio,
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
		// Taper along the route while keeping the vessel partially embedded in the RNFL.
		for (let ring = 0; ring <= 80; ring++) {
			const t = ring / 80,
				scale = vesselTaper(t);
			curve.getPointAt(t, centre);
			inward.copy(cupCentre).sub(centre).normalize();
			const shift = -path.radius * liftRatio * (1 - scale);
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
	}
	for (const trunk of createCentralTrunks(artery, vein)) group.add(trunk);
	group.add(createOpticDisc());
	return group;
}

// One nerve-head boundary, shared by the disc and cut nerve tissue.
export function opticDiscDepth(radius: number) {
	if (!Number.isFinite(radius)) return 0;
	const r = Math.abs(radius);
	if (r >= 1.05) return 0;
	const cup = 0.22 * Math.exp(-((r / 0.34) ** 2));
	const rim = 0.0285 * Math.exp(-(((r - 0.72) / 0.19) ** 2));
	const edge = 1 - THREE.MathUtils.smoothstep(r, 0.78, 1.05);
	return (cup - rim) * edge;
}
// A schematic nerve-head surface with physiological cup, neuroretinal rim, and lamina pores.
function createOpticDisc() {
	const axis = _discAxis;
	const tangent = _discTangent;
	const centre = _discPlaneCentre.clone().addScaledVector(axis, -0.002);
	const positions: number[] = [],
		indices: number[] = [];
	const at = (r: number, phi: number) =>
		centre
			.clone()
			.addScaledVector(tangent, r * Math.cos(phi))
			.add(new THREE.Vector3(0, r * Math.sin(phi), 0))
			.addScaledVector(axis, opticDiscDepth(r));
	const rings = 24;
	const sectors = 64;
	positions.push(...at(0, 0).toArray());
	for (let ring = 1; ring <= rings; ring++)
		for (let j = 0; j < sectors; j++)
			positions.push(
				...at((1.05 * ring) / rings, (j * Math.PI * 2) / sectors).toArray(),
			);
	for (let j = 0; j < sectors; j++) {
		indices.push(0, 1 + j, 1 + ((j + 1) % sectors));
		for (let r = 1; r < rings; r++) {
			const a = 1 + (r - 1) * sectors + j,
				b = 1 + (r - 1) * sectors + ((j + 1) % sectors);
			indices.push(a, a + sectors, b, a + sectors, b + sectors, b);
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
		roughness: 0.48,
		metalness: 0,
		clearcoat: 0.62,
		clearcoatRoughness: 0.18,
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
			vec2 discHash2(vec2 p) {
				vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
				p3 += dot(p3, p3.yzx + 33.33);
				return fract((p3.xx + p3.yz) * p3.zy);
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
			vec2 discVoronoi(vec2 p) {
				vec2 n = floor(p), f = fract(p);
				float d1 = 8.0;
				float cellId = 0.0;
				for (int j = -1; j <= 1; j++) {
					for (int i = -1; i <= 1; i++) {
						vec2 g = vec2(float(i), float(j));
						vec2 o = 0.15 + 0.70 * discHash2(n + g);
						vec2 r = g + o - f;
						float d = dot(r, r);
						if (d < d1) {
							d1 = d;
							cellId = discHash(n + g);
						}
					}
				}
				return vec2(sqrt(d1), cellId);
			}
			${shader.fragmentShader}`
			.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
				float discBumpHeight = 0.0;
				float discR = length(discLocal);
				float discAngle = discR > 1e-4 ? atan(discLocal.y, discLocal.x) : 0.0;
				float aaDisc = 1.0 - smoothstep(0.06, 0.22, length(fwidth(discLocal)));

				// Vertically elliptical, slightly offset physiological cup leaving a wider nasal rim.
				vec2 cupVec = vec2((discLocal.x + 0.06) * 1.15, discLocal.y * 0.90);
				float cupR = length(cupVec);

				// Zone 1: pale yellow-ivory central physiological cup + jittered Voronoi lamina cribrosa pores.
				vec3 cupColor = vec3(0.8550, 0.6724, 0.4621) * mix(0.90, 1.0, smoothstep(0.0, 0.36, cupR));
				vec2 poreUv = discLocal * vec2(12.5, 10.5)
					+ 0.32 * vec2(discNoise(discLocal * 5.5), discNoise(discLocal * 5.5 + 7.3));
				vec2 poreVor = discVoronoi(poreUv);
				float pore = 1.0 - smoothstep(0.14, 0.34, poreVor.x);
				float cupFloor = (1.0 - smoothstep(0.18, 0.44, cupR)) * (1.0 - smoothstep(0.32, 0.44, discR));
				float poreDepth = pore * cupFloor * aaDisc;
				vec3 poreTint = vec3(0.4100, 0.2800, 0.1850) * (0.85 + 0.30 * poreVor.y);
				cupColor = mix(cupColor, poreTint, 0.46 * poreDepth);

				// Zone 2: warm salmon-ochre neuroretinal rim (richer pink-salmon nasally, paler temporally).
				float nasalWeight = smoothstep(-0.65, 0.65, discLocal.x);
				vec3 temporalRim = vec3(0.7900, 0.4850, 0.3250);
				vec3 nasalRim = vec3(0.7100, 0.3100, 0.2050);
				vec3 rimBase = mix(temporalRim, nasalRim, nasalWeight);
				float fiberAngle = discAngle + 0.08 * sin(discR * 4.5 + discAngle * 2.0);
				float rnflLow = sin(fiberAngle * 34.0 + 1.4 * discNoise(vec2(discAngle * 4.0, discR * 6.0)));
				float rnflHigh = mix(0.0, sin(fiberAngle * 68.0 + 0.9), aaDisc);
				float discStriation = (0.72 * rnflLow + 0.28 * rnflHigh)
					* smoothstep(0.24, 0.52, cupR)
					* (1.0 - smoothstep(0.88, 1.04, discR));
				vec3 rimColor = rimBase * (1.0 + 0.055 * discStriation);
				vec3 discCol = mix(cupColor, rimColor, smoothstep(0.28, 0.56, cupR));

				// Zone 3: narrow temporal Elschnig scleral crescent blending organically into the fundus (#9f431b).
				float temporalSide = 1.0 - smoothstep(-0.75, 0.35, discLocal.x);
				float elschnig = exp(-pow((discR - 0.92) / 0.042, 2.0)) * (0.14 + 0.56 * temporalSide);
				discCol = mix(discCol, vec3(0.8400, 0.6500, 0.4950), 0.62 * elschnig);
				diffuseColor.rgb = mix(discCol, vec3(0.3467, 0.0561, 0.0110), smoothstep(0.92, 1.05, discR));
				discBumpHeight = 0.0018 * discStriation - 0.0040 * poreDepth;`,
			)
			.replace(
				"#include <normal_fragment_maps>",
				`#include <normal_fragment_maps>
				vec3 dSx = dFdx(-vViewPosition);
				vec3 dSy = dFdy(-vViewPosition);
				vec3 dTx = cross(dSy, normal);
				vec3 dTy = cross(normal, dSx);
				float dDet = dot(dSx, dTx);
				if (abs(dDet) > 1e-6) {
					vec3 dGrad = sign(dDet) * (dFdx(discBumpHeight) * dTx + dFdy(discBumpHeight) * dTy);
					normal = normalize(abs(dDet) * normal - dGrad);
				}`,
			);
	};
	material.customProgramCacheKey = () => "optic-disc-v2";
	const disc = new THREE.Mesh(geometry, material);
	disc.name = "optic-disc";
	return disc;
}
