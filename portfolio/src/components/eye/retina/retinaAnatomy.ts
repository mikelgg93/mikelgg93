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
	const distance =
		CUP_RADIUS * Math.acos(THREE.MathUtils.clamp(-direction.z, -1, 1));
	return CUP_RADIUS + PIT_DEPTH * Math.exp(-((distance / PIT_WIDTH) ** 2));
}
// A point on the SAME inner surface used by the coat mesh, then lifted into
// the vitreous for vessel tubes. Iteration accounts for the radial pit profile.
export function retinalPoint(x: number, y: number, lift = 0) {
	const sx = Number.isFinite(x) ? x : 0;
	const sy = Number.isFinite(y) ? y : 0;
	const slift = Number.isFinite(lift) ? lift : 0;
	let radius = CUP_RADIUS;
	for (let i = 0; i < 8; i++) {
		const zSq = Math.max(0, radius * radius - sx * sx - sy * sy);
		const direction = new THREE.Vector3(sx, sy, -Math.sqrt(zSq)).divideScalar(
			radius,
		);
		radius = innerRetinalRadius(direction);
	}
	const zSq = Math.max(0, radius * radius - sx * sx - sy * sy);
	const base = new THREE.Vector3(sx, sy, CUP_CENTRE_Z - Math.sqrt(zSq));
	if (slift === 0) return base;
	const inward = new THREE.Vector3(0, 0, CUP_CENTRE_Z).sub(base).normalize();
	return base.addScaledVector(inward, slift);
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

// Original stylised major vessels: superior/inferior arcades leave the disc
// and curve around the central avascular region. No capillary/density model.
export function vesselPaths() {
	const discX = CUP_RADIUS * Math.sin(DISC_ANGLE);
	const paths: {
		points: THREE.Vector2[];
		radius: number;
		artery: boolean;
		parent?: number;
		parentFraction?: number;
	}[] = [];
	for (const sign of [-1, 1]) {
		for (const artery of [true, false]) {
			const shift = artery ? 0 : 0.22;
			paths.push({
				radius: artery ? 0.035 : 0.05,
				artery,
				points: [
					[discX, sign * (0.12 + shift)],
					[3.4, sign * (1.2 + shift)],
					[artery ? 1.6 : 1.85, sign * (2.6 + shift * 1.7)],
					[artery ? -1.2 : -1.55, sign * (3.2 + shift * 0.5)],
					[artery ? -4.2 : -4.5, sign * (2.7 + shift * 2)],
					[-6.4, sign * (2 + shift)],
				].map(([x, y]) => new THREE.Vector2(x, y)),
			});
			paths.push({
				radius: artery ? 0.025 : 0.035,
				artery,
				points: [
					[discX, sign * (0.12 + shift)],
					[5.6, sign * (1.4 + shift)],
					[6.6, sign * (3 + shift)],
					[6.5, sign * (5 + shift)],
				].map(([x, y]) => new THREE.Vector2(x, y)),
			});
		}
		const parent = paths.findLastIndex(
			(p) => p.artery && p.points.length === 6,
		);
		const main = paths[parent]!,
			curve = new RetinalVesselCurve(main.points, 0),
			lengths = curve.getLengths(1000);
		for (const [index, dx, dy] of [
			[2, 0.7, 5.7],
			[3, -2.3, 6.2],
			[4, -6.2, 4.8],
		] as const) {
			const source = main.points[index]!,
				t = index / (main.points.length - 1),
				arcFraction = lengths[Math.round(t * 1000)]! / lengths.at(-1)!;
			paths.push({
				radius: main.radius * vesselTaper(arcFraction) * 0.65,
				artery: true,
				parent,
				parentFraction: arcFraction,
				points: [
					source.clone(),
					new THREE.Vector2((source.x + dx) / 2, (source.y + sign * dy) / 2),
					new THREE.Vector2(dx, sign * dy),
				],
			});
		}
	}
	return paths;
}
export class RetinalVesselCurve extends THREE.Curve<THREE.Vector3> {
	private route: THREE.SplineCurve;
	constructor(
		points: THREE.Vector2[],
		private lift: number,
	) {
		super();
		this.route = new THREE.SplineCurve(points);
	}
	override getPoint(t: number, target = new THREE.Vector3()) {
		const p = this.route.getPoint(t);
		return target.copy(retinalPoint(p.x, p.y, this.lift));
	}
}
export function vesselTaper(t: number) {
	return 1 - 0.65 * THREE.MathUtils.clamp(t, 0, 1) ** 0.8;
}
export function createRetinalVessels() {
	const group = new THREE.Group();
	group.name = "retinal-vessels";
	const artery = new THREE.MeshPhongMaterial({
		color: "#a9332d",
		shininess: 30,
	});
	const vein = new THREE.MeshPhongMaterial({ color: "#682b36", shininess: 24 });
	const strokeMaterials = ["#a9332d", "#682b36"].map(
		(color) =>
			new LineMaterial({
				color,
				linewidth: 1.2,
				depthWrite: false,
				clipping: true,
			}),
	);
	const cupCentre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
	const inward = new THREE.Vector3();
	for (const path of vesselPaths()) {
		const curve = new RetinalVesselCurve(path.points, path.radius + 0.008);
		const geometry = new THREE.TubeGeometry(curve, 80, path.radius, 6, false);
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
			for (let j = 0; j <= 6; j++) {
				const i = ring * 7 + j;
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
		group.add(new THREE.Mesh(geometry, path.artery ? artery : vein));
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
		group.add(stroke);
	}
	group.add(createOpticDisc());
	return group;
}

// One nerve-head boundary, shared by the disc and cut nerve tissue.
export function opticDiscDepth(radius: number) {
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
	const disc = new THREE.Mesh(
		geometry,
		new THREE.MeshStandardMaterial({
			color: 0xd9bba2,
			roughness: 0.9,
			side: THREE.DoubleSide,
		}),
	);
	disc.name = "optic-disc";
	return disc;
}
