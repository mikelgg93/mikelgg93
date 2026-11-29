import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { anteriorCoatRadius, OUTER_LIMBUS_Z } from "./globeProfile";

const TWO_PI = Math.PI * 2;
const VASCULAR_MAP_WIDTH = 2048;
const VASCULAR_MAP_HEIGHT = 1024;

function createRng(seed: number) {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) | 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

interface VesselNode {
	phi: number;
	u: number;
	w: number;
	a: number;
}

function strokeWrappedVessel(
	ctx: CanvasRenderingContext2D,
	nodes: readonly VesselNode[],
	rgb: readonly [number, number, number],
	blur = 0,
) {
	if (nodes.length < 2) return;
	const points = nodes.map((n) => ({
		x: (n.phi / TWO_PI) * VASCULAR_MAP_WIDTH,
		y: (1 - THREE.MathUtils.clamp(n.u, 0, 1)) * VASCULAR_MAP_HEIGHT,
		w: n.w,
		a: n.a,
	}));
	let minX = Infinity;
	let maxX = -Infinity;
	let maxW = 1;
	for (const p of points) {
		if (p.x < minX) minX = p.x;
		if (p.x > maxX) maxX = p.x;
		if (p.w > maxW) maxW = p.w;
	}
	const pad = maxW + blur * 2 + 4;
	const offsets = [-VASCULAR_MAP_WIDTH, 0, VASCULAR_MAP_WIDTH].filter(
		(dx) => maxX + dx >= -pad && minX + dx <= VASCULAR_MAP_WIDTH + pad,
	);
	ctx.save();
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	if (blur > 0) ctx.filter = `blur(${blur}px)`;
	for (const dx of offsets) {
		for (let i = 0; i < points.length - 1; i++) {
			const p0 = points[i]!;
			const p1 = points[i + 1]!;
			const w = (p0.w + p1.w) * 0.5;
			const a = THREE.MathUtils.clamp((p0.a + p1.a) * 0.5, 0, 1);
			if (w <= 0.05 || a <= 0.004) continue;
			ctx.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a.toFixed(3)})`;
			ctx.lineWidth = w;
			ctx.beginPath();
			if (i > 0) {
				const prev = points[i - 1]!;
				ctx.moveTo((prev.x + p0.x) * 0.5 + dx, (prev.y + p0.y) * 0.5);
				ctx.quadraticCurveTo(
					p0.x + dx,
					p0.y,
					(p0.x + p1.x) * 0.5 + dx,
					(p0.y + p1.y) * 0.5,
				);
			} else {
				ctx.moveTo(p0.x + dx, p0.y);
				ctx.lineTo((p0.x + p1.x) * 0.5 + dx, (p0.y + p1.y) * 0.5);
			}
			ctx.stroke();
		}
		const last = points.at(-1)!;
		const prev = points.at(-2)!;
		ctx.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${last.a.toFixed(3)})`;
		ctx.lineWidth = last.w;
		ctx.beginPath();
		ctx.moveTo((prev.x + last.x) * 0.5 + dx, (prev.y + last.y) * 0.5);
		ctx.lineTo(last.x + dx, last.y);
		ctx.stroke();
	}
	ctx.restore();
}

function traceMeanderingVessel(
	rng: () => number,
	startPhi: number,
	startU: number,
	targetPhi: number,
	targetU: number,
	steps: number,
	w0: number,
	w1: number,
	a0: number,
	a1: number,
	tortuosity: number,
): VesselNode[] {
	const nodes: VesselNode[] = [];
	let phi = startPhi;
	let u = startU;
	let jitterPhi = 0;
	let jitterU = 0;
	const baseStepU = (targetU - startU) / steps;
	const baseStepPhi = (targetPhi - startPhi) / steps;
	for (let i = 0; i <= steps; i++) {
		const t = i / steps;
		const env = Math.sin(t * Math.PI);
		nodes.push({
			phi,
			u,
			w: THREE.MathUtils.lerp(w0, w1, t ** 0.8),
			a: THREE.MathUtils.lerp(a0, a1, t ** 1.25),
		});
		if (i === steps) break;
		const latScale =
			1 /
			Math.max(
				0.32,
				Math.sin(THREE.MathUtils.clamp(u, 0.03, 0.97) * Math.PI * 0.78 + 0.14),
			);
		jitterPhi = 0.68 * jitterPhi + 0.32 * (rng() - 0.5) * 2;
		jitterU = 0.68 * jitterU + 0.32 * (rng() - 0.5) * 2;
		const dPhi = baseStepPhi + env * tortuosity * jitterPhi * latScale;
		const dU = baseStepU + env * tortuosity * 0.28 * jitterU;
		phi += dPhi;
		u = THREE.MathUtils.clamp(u + dU, 0.008, 0.992);
	}
	return nodes;
}

// Deterministic 2048x1024 anatomical scleral vascular & vortex-shadow texture
// mapped by azimuth phi across U (0..2pi) and meridian u across V (0 optic canal -> 1 limbus).
export function createScleralVascularMap(): THREE.Texture {
	if (typeof document === "undefined") {
		const fallback = new THREE.DataTexture(
			new Uint8Array(4 * 4 * 4),
			4,
			4,
			THREE.RGBAFormat,
		);
		fallback.colorSpace = THREE.SRGBColorSpace;
		fallback.wrapS = THREE.RepeatWrapping;
		fallback.wrapT = THREE.ClampToEdgeWrapping;
		fallback.needsUpdate = true;
		return fallback;
	}

	const canvas = document.createElement("canvas");
	canvas.width = VASCULAR_MAP_WIDTH;
	canvas.height = VASCULAR_MAP_HEIGHT;
	const ctx = canvas.getContext("2d");
	if (ctx) {
		ctx.clearRect(0, 0, VASCULAR_MAP_WIDTH, VASCULAR_MAP_HEIGHT);
		const rng = createRng(0x5c1e4a02);

		// 1. Deep equatorial vortex vein shadows (dusky bluish-violet ampullae & trunks)
		const vortexAngles = [0.76, 2.34, 3.89, 5.44, 1.56, 4.78];
		for (let i = 0; i < vortexAngles.length; i++) {
			const basePhi = vortexAngles[i]! + (rng() - 0.5) * 0.12;
			const exitU = 0.34 + rng() * 0.06;
			const ampU = 0.45 + rng() * 0.05;
			const isMajor = i < 4;
			const trunk = traceMeanderingVessel(
				rng,
				basePhi + (rng() - 0.5) * 0.06,
				ampU,
				basePhi,
				exitU,
				14,
				isMajor ? 10 : 7,
				isMajor ? 13 : 8.5,
				isMajor ? 0.22 : 0.14,
				isMajor ? 0.16 : 0.1,
				0.025,
			);
			strokeWrappedVessel(ctx, trunk, [72, 66, 114], 2.5);

			const tribCount = isMajor ? 5 : 3;
			for (let j = 0; j < tribCount; j++) {
				const spread = (j / (tribCount - 1) - 0.5) * (isMajor ? 0.54 : 0.34);
				const trib = traceMeanderingVessel(
					rng,
					basePhi + spread + (rng() - 0.5) * 0.06,
					ampU + 0.11 + rng() * 0.08,
					basePhi + spread * 0.12,
					ampU - 0.01,
					16,
					1.6 + rng() * 1.4,
					isMajor ? 4.8 : 3.4,
					0.06,
					isMajor ? 0.19 : 0.12,
					0.035,
				);
				strokeWrappedVessel(ctx, trib, [78, 71, 118], 1.8);
			}
		}

		// 2. Short & long posterior ciliary arteries around the optic nerve exit (u near 0)
		for (let i = 0; i < 18; i++) {
			const phi = (i * TWO_PI) / 18 + (rng() - 0.5) * 0.22;
			const horiz = Math.abs(Math.cos(phi));
			const endU = 0.12 + 0.12 * horiz + rng() * 0.08;
			const spca = traceMeanderingVessel(
				rng,
				phi,
				0.014,
				phi + (rng() - 0.5) * 0.18,
				endU,
				16,
				2.4 + rng() * 0.8,
				0.8,
				0.48,
				0.08,
				0.04,
			);
			strokeWrappedVessel(ctx, spca, [162, 50, 48]);
			const branchNode = spca[Math.floor(spca.length * 0.45)]!;
			const twig = traceMeanderingVessel(
				rng,
				branchNode.phi,
				branchNode.u,
				branchNode.phi + (i % 2 ? 0.16 : -0.16) + (rng() - 0.5) * 0.08,
				Math.min(0.32, endU + 0.05),
				10,
				1.3,
				0.55,
				0.34,
				0.05,
				0.04,
			);
			strokeWrappedVessel(ctx, twig, [172, 60, 56]);
		}
		for (const lpcaPhi of [0.05, Math.PI - 0.05]) {
			const lpca = traceMeanderingVessel(
				rng,
				lpcaPhi,
				0.02,
				lpcaPhi + (rng() - 0.5) * 0.06,
				0.64,
				28,
				2.8,
				1.4,
				0.26,
				0.18,
				0.02,
			);
			strokeWrappedVessel(ctx, lpca, [120, 62, 86], 1.2);
		}

		// 3. Anterior episcleral & conjunctival vascular plexuses (richer horizontally)
		const trunkCount = 46;
		for (let i = 0; i < trunkCount; i++) {
			let phi = (i * TWO_PI) / trunkCount + (rng() - 0.5) * 0.11;
			// Slightly pull candidate angles toward horizontal palpebral zones
			const horizBias = Math.cos(phi);
			phi -= 0.16 * Math.sin(2 * phi);
			const horizWeight = 0.2 + 0.8 * Math.abs(horizBias) ** 1.2;
			if (rng() > horizWeight + 0.18) continue;

			const startU = 0.58 + rng() * 0.18;
			const endU = 0.9 + rng() * 0.075;
			const isSuperficial = rng() > 0.36;
			const wStart = (isSuperficial ? 2.1 : 3.2) * (0.75 + 0.5 * horizWeight);
			const wEnd = isSuperficial ? 0.75 : 1.1;
			const trunkColor: [number, number, number] = isSuperficial
				? [186, 50, 44]
				: [142, 42, 46];
			const mainNodes = traceMeanderingVessel(
				rng,
				phi,
				startU,
				phi + (rng() - 0.5) * 0.24,
				endU,
				26,
				wStart,
				wEnd,
				isSuperficial ? 0.62 : 0.42,
				0.22,
				isSuperficial ? 0.048 : 0.028,
			);
			strokeWrappedVessel(ctx, mainNodes, trunkColor);

			const branches = 2 + (rng() < horizWeight ? 1 : 0);
			for (let b = 0; b < branches; b++) {
				const idx = Math.floor(
					mainNodes.length * (0.28 + 0.48 * (b / branches) + rng() * 0.12),
				);
				const root = mainNodes[Math.min(mainNodes.length - 2, idx)]!;
				const sign = (b + i) % 2 === 0 ? 1 : -1;
				const bEndU = THREE.MathUtils.clamp(
					root.u + 0.08 + rng() * 0.14,
					0.72,
					0.985,
				);
				const branchNodes = traceMeanderingVessel(
					rng,
					root.phi,
					root.u,
					root.phi + sign * (0.09 + rng() * 0.16),
					bEndU,
					16,
					root.w * 0.72,
					0.55,
					root.a * 0.85,
					0.12,
					0.056,
				);
				strokeWrappedVessel(
					ctx,
					branchNodes,
					isSuperficial ? [196, 62, 54] : [168, 48, 48],
				);

				if (rng() < 0.65) {
					const twigRoot =
						branchNodes[Math.floor(branchNodes.length * (0.4 + rng() * 0.3))]!;
					const twigNodes = traceMeanderingVessel(
						rng,
						twigRoot.phi,
						twigRoot.u,
						twigRoot.phi - sign * (0.06 + rng() * 0.11),
						THREE.MathUtils.clamp(
							twigRoot.u + 0.04 + rng() * 0.07,
							0.78,
							0.988,
						),
						10,
						Math.max(0.55, twigRoot.w * 0.68),
						0.4,
						twigRoot.a * 0.78,
						0.08,
						0.062,
					);
					strokeWrappedVessel(ctx, twigNodes, [202, 72, 62]);
				}
			}
		}

		// 4. Delicate perilimbal capillary arcades (u ~ 0.94..0.986)
		for (let i = 0; i < 64; i++) {
			const phi0 = (i * TWO_PI) / 64 + (rng() - 0.5) * 0.06;
			const horiz = 0.25 + 0.75 * Math.abs(Math.cos(phi0)) ** 1.2;
			if (rng() > horiz + 0.22) continue;
			const uBase = 0.945 + rng() * 0.025;
			const span = (0.04 + rng() * 0.06) * (i % 2 === 0 ? 1 : -1);
			const arcNodes: VesselNode[] = [];
			const segs = 8;
			for (let s = 0; s <= segs; s++) {
				const t = s / segs;
				const arch = Math.sin(t * Math.PI);
				arcNodes.push({
					phi: phi0 + span * t,
					u: THREE.MathUtils.clamp(
						uBase + arch * (0.014 + rng() * 0.008),
						0.93,
						0.987,
					),
					w: 0.55 + 0.45 * arch,
					a: (0.18 + 0.32 * horiz) * (0.4 + 0.6 * arch),
				});
			}
			strokeWrappedVessel(ctx, arcNodes, [192, 64, 58]);
		}
	}

	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.wrapS = THREE.RepeatWrapping;
	tex.wrapT = THREE.ClampToEdgeWrapping;
	tex.anisotropy = 4;
	tex.needsUpdate = true;
	return tex;
}

// Original, deterministic drawing of superficial anterior ocular vessels. These
// stand for conjunctival/episcleral vessels, not retinal or choroidal vasculature.
// No measured calibre, clinical redness score or conjunctival histology is implied.
export function surfacePoint(
	z: number,
	angle: number,
	target = new THREE.Vector3(),
) {
	const sz = Number.isFinite(z) ? z : 0;
	const sa = Number.isFinite(angle) ? angle : 0;
	const r = anteriorCoatRadius("sclera", 1, sz);
	const eps = 1e-4;
	const drdz =
		(anteriorCoatRadius("sclera", 1, sz + eps) -
			anteriorCoatRadius("sclera", 1, sz - eps)) /
		(2 * eps);
	// Offset along the outward surface normal (cos a, sin a, -dr/dz) / ||n||
	// so vessels remain parallel to the curved anterior scleral ellipsoid.
	const invLen = 1 / Math.hypot(1, drdz);
	const offset = 0.016;
	const rr = r + offset * invLen;
	return target.set(
		rr * Math.cos(sa),
		rr * Math.sin(sa),
		sz - offset * drdz * invLen,
	);
}

class OrganicSurfaceVessel extends THREE.Curve<THREE.Vector3> {
	private zSpline: THREE.SplineCurve;
	constructor(
		waypoints: readonly [number, number][],
		private seed: number,
		private tortuosity: number,
	) {
		super();
		this.zSpline = new THREE.SplineCurve(
			waypoints.map(([z, a]) => new THREE.Vector2(z, a)),
		);
	}
	override getPoint(t: number, target = new THREE.Vector3()) {
		const p = this.zSpline.getPoint(t);
		const env = Math.sin(t * Math.PI);
		const meander =
			env *
			this.tortuosity *
			(0.62 * Math.sin(t * Math.PI * 5.2 + this.seed) +
				0.38 * Math.cos(t * Math.PI * 9.4 + this.seed * 1.7));
		const z = THREE.MathUtils.clamp(p.x, -5.75, OUTER_LIMBUS_Z - 0.25);
		return surfacePoint(z, p.y + meander, target);
	}
}

function createTaperedVesselGeometry(
	curve: OrganicSurfaceVessel,
	tubularSegments: number,
	baseRadius: number,
	radialSegments = 8,
) {
	const geometry = new THREE.TubeGeometry(
		curve,
		tubularSegments,
		baseRadius,
		radialSegments,
		false,
	);
	const positions = geometry.getAttribute("position");
	const centre = new THREE.Vector3();
	const point = new THREE.Vector3();
	const normal = new THREE.Vector3();
	for (let ring = 0; ring <= tubularSegments; ring++) {
		const t = ring / tubularSegments;
		const scale = 1 - 0.72 * t ** 0.85;
		curve.getPointAt(t, centre);
		// Keep tapered capillary tips snug against the anterior sclera.
		normal.set(centre.x, centre.y, 0);
		if (normal.lengthSq() > 1e-12) normal.normalize();
		const shift = -0.008 * t;
		for (let j = 0; j <= radialSegments; j++) {
			const idx = ring * (radialSegments + 1) + j;
			point
				.fromBufferAttribute(positions, idx)
				.sub(centre)
				.multiplyScalar(scale)
				.add(centre)
				.addScaledVector(normal, shift);
			positions.setXYZ(idx, point.x, point.y, point.z);
		}
	}
	positions.needsUpdate = true;
	geometry.computeVertexNormals();
	return geometry;
}

export function createOcularSurface() {
	const group = new THREE.Group();
	group.name = "superficial-ocular-vessels";
	const material = new THREE.MeshPhysicalMaterial({
		color: "#a83834",
		roughness: 0.28,
		metalness: 0,
		clearcoat: 0.85,
		clearcoatRoughness: 0.14,
		transparent: true,
		opacity: 0.72,
		depthWrite: false,
	});
	const trunks: {
		angle: number;
		z0: number;
		z1: number;
		radius: number;
		bend: number;
		tortuosity: number;
		seed: number;
		branches: {
			t: number;
			dAngle: number;
			zEnd: number;
			radiusScale: number;
		}[];
	}[] = [
		// Nasal horizontal plexus cluster (phi near 0)
		{
			angle: -0.42,
			z0: -5.4,
			z1: OUTER_LIMBUS_Z - 0.52,
			radius: 0.028,
			bend: -0.09,
			tortuosity: 0.024,
			seed: 1.3,
			branches: [
				{
					t: 0.36,
					dAngle: -0.16,
					zEnd: OUTER_LIMBUS_Z - 0.75,
					radiusScale: 0.62,
				},
				{
					t: 0.64,
					dAngle: 0.12,
					zEnd: OUTER_LIMBUS_Z - 0.45,
					radiusScale: 0.52,
				},
			],
		},
		{
			angle: 0.06,
			z0: -5.55,
			z1: OUTER_LIMBUS_Z - 0.38,
			radius: 0.032,
			bend: 0.08,
			tortuosity: 0.028,
			seed: 2.7,
			branches: [
				{
					t: 0.32,
					dAngle: -0.14,
					zEnd: OUTER_LIMBUS_Z - 0.6,
					radiusScale: 0.6,
				},
				{
					t: 0.58,
					dAngle: 0.15,
					zEnd: OUTER_LIMBUS_Z - 0.42,
					radiusScale: 0.54,
				},
			],
		},
		{
			angle: 0.46,
			z0: -5.2,
			z1: OUTER_LIMBUS_Z - 0.65,
			radius: 0.027,
			bend: 0.11,
			tortuosity: 0.025,
			seed: 4.1,
			branches: [
				{
					t: 0.42,
					dAngle: 0.18,
					zEnd: OUTER_LIMBUS_Z - 0.8,
					radiusScale: 0.58,
				},
			],
		},
		// Temporal horizontal plexus cluster (phi near pi)
		{
			angle: Math.PI - 0.44,
			z0: -5.3,
			z1: OUTER_LIMBUS_Z - 0.58,
			radius: 0.029,
			bend: -0.1,
			tortuosity: 0.026,
			seed: 5.9,
			branches: [
				{
					t: 0.38,
					dAngle: -0.15,
					zEnd: OUTER_LIMBUS_Z - 0.72,
					radiusScale: 0.6,
				},
			],
		},
		{
			angle: Math.PI - 0.05,
			z0: -5.5,
			z1: OUTER_LIMBUS_Z - 0.36,
			radius: 0.033,
			bend: 0.09,
			tortuosity: 0.03,
			seed: 7.4,
			branches: [
				{
					t: 0.3,
					dAngle: 0.16,
					zEnd: OUTER_LIMBUS_Z - 0.55,
					radiusScale: 0.62,
				},
				{
					t: 0.62,
					dAngle: -0.14,
					zEnd: OUTER_LIMBUS_Z - 0.4,
					radiusScale: 0.52,
				},
			],
		},
		{
			angle: Math.PI + 0.41,
			z0: -5.25,
			z1: OUTER_LIMBUS_Z - 0.62,
			radius: 0.028,
			bend: 0.12,
			tortuosity: 0.024,
			seed: 9.2,
			branches: [
				{
					t: 0.44,
					dAngle: 0.15,
					zEnd: OUTER_LIMBUS_Z - 0.78,
					radiusScale: 0.58,
				},
			],
		},
		// Sparse superior & inferior oblique trunks
		{
			angle: 1.42,
			z0: -5.0,
			z1: OUTER_LIMBUS_Z - 0.95,
			radius: 0.024,
			bend: -0.11,
			tortuosity: 0.022,
			seed: 11.1,
			branches: [
				{
					t: 0.45,
					dAngle: 0.16,
					zEnd: OUTER_LIMBUS_Z - 1.15,
					radiusScale: 0.58,
				},
			],
		},
		{
			angle: 4.84,
			z0: -5.1,
			z1: OUTER_LIMBUS_Z - 0.9,
			radius: 0.025,
			bend: 0.1,
			tortuosity: 0.022,
			seed: 13.6,
			branches: [
				{
					t: 0.4,
					dAngle: -0.17,
					zEnd: OUTER_LIMBUS_Z - 1.1,
					radiusScale: 0.58,
				},
			],
		},
	];

	const geometries: THREE.BufferGeometry[] = [];
	for (const trunk of trunks) {
		const midZ = THREE.MathUtils.lerp(trunk.z0, trunk.z1, 0.5);
		const trunkCurve = new OrganicSurfaceVessel(
			[
				[trunk.z0, trunk.angle],
				[
					THREE.MathUtils.lerp(trunk.z0, trunk.z1, 0.25),
					trunk.angle + trunk.bend * 0.22,
				],
				[midZ, trunk.angle + trunk.bend * 0.55],
				[
					THREE.MathUtils.lerp(trunk.z0, trunk.z1, 0.78),
					trunk.angle + trunk.bend * 0.88,
				],
				[trunk.z1, trunk.angle + trunk.bend],
			],
			trunk.seed,
			trunk.tortuosity,
		);
		geometries.push(
			createTaperedVesselGeometry(trunkCurve, 36, trunk.radius, 8),
		);

		for (let bIdx = 0; bIdx < trunk.branches.length; bIdx++) {
			const branch = trunk.branches[bIdx]!;
			const joint = trunkCurve.getPoint(branch.t);
			const jAngle = Math.atan2(joint.y, joint.x);
			const localParentRadius = trunk.radius * (1 - 0.72 * branch.t ** 0.85);
			const branchCurve = new OrganicSurfaceVessel(
				[
					[joint.z, jAngle],
					[
						THREE.MathUtils.lerp(joint.z, branch.zEnd, 0.48),
						jAngle + branch.dAngle * 0.55,
					],
					[branch.zEnd, jAngle + branch.dAngle],
				],
				trunk.seed + 3.1 * (bIdx + 1),
				trunk.tortuosity * 1.15,
			);
			geometries.push(
				createTaperedVesselGeometry(
					branchCurve,
					22,
					localParentRadius * branch.radiusScale,
					8,
				),
			);
		}
	}

	const merged = mergeGeometries(geometries, false);
	for (const g of geometries) g.dispose();
	if (merged) {
		merged.computeBoundingSphere();
		group.add(new THREE.Mesh(merged, material));
	} else {
		material.dispose();
	}
	return group;
}

export function scleralMaterial() {
	const vascularTexture = createScleralVascularMap();
	const m = new THREE.MeshPhysicalMaterial({
		color: 0xffffff,
		roughness: 0.44,
		metalness: 0,
		clearcoat: 0.86,
		clearcoatRoughness: 0.14,
		envMapIntensity: 0.65,
		sheen: 0.25,
		sheenRoughness: 0.65,
		sheenColor: new THREE.Color("#f5e3d8"),
	});
	m.userData.scleraTexture = vascularTexture;
	m.addEventListener("dispose", () => vascularTexture.dispose());
	m.onBeforeCompile = (shader) => {
		shader.uniforms.uScleraVessels = { value: vascularTexture };
		shader.vertexShader = `attribute vec3 aWallCoord;
attribute float aPhi;
varying vec3 vCoatPos;
varying vec3 vWallCoord;
varying vec2 vPhiDir;
varying float vPhi;
${shader.vertexShader}`.replace(
			"#include <begin_vertex>",
			`#include <begin_vertex>
vCoatPos = transformed;
vWallCoord = aWallCoord;
vPhi = aPhi;
vPhiDir = vec2(cos(aPhi), sin(aPhi));`,
		);
		shader.fragmentShader = `uniform sampler2D uScleraVessels;
varying vec3 vCoatPos;
varying vec3 vWallCoord;
varying vec2 vPhiDir;
varying float vPhi;
float scleraHash(vec3 p) {
	vec3 q = fract(p * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float scleraNoise(vec3 p) {
	vec3 i = floor(p);
	vec3 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float n000 = scleraHash(i);
	float n100 = scleraHash(i + vec3(1.0, 0.0, 0.0));
	float n010 = scleraHash(i + vec3(0.0, 1.0, 0.0));
	float n110 = scleraHash(i + vec3(1.0, 1.0, 0.0));
	float n001 = scleraHash(i + vec3(0.0, 0.0, 1.0));
	float n101 = scleraHash(i + vec3(1.0, 0.0, 1.0));
	float n011 = scleraHash(i + vec3(0.0, 1.0, 1.0));
	float n111 = scleraHash(i + vec3(1.0, 1.0, 1.0));
	float nx00 = mix(n000, n100, f.x);
	float nx10 = mix(n010, n110, f.x);
	float nx01 = mix(n001, n101, f.x);
	float nx11 = mix(n011, n111, f.x);
	return mix(mix(nx00, nx10, f.y), mix(nx01, nx11, f.y), f.z);
}
${shader.fragmentShader}`
			.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
bool isCutFace = vWallCoord.z >= 0.5;
bool isOuterSclera = !isCutFace && vWallCoord.x > 0.5;
float uWall = clamp(vWallCoord.y, 0.0, 1.0);
float fwCoat = length(fwidth(vCoatPos));
float aaFiber = 1.0 - smoothstep(0.03, 0.16, fwCoat);
vec3 fiberWarp = vec3(
	scleraNoise(vCoatPos * 1.15),
	scleraNoise(vCoatPos * 1.15 + 13.7),
	scleraNoise(vCoatPos * 1.15 + 29.3)
);
vec3 fp = vCoatPos * 5.8 + 0.72 * (fiberWarp - 0.5);
float f1 = sin(fp.x * 3.1 + fp.y * 2.1 + fp.z * 1.4);
float f2 = sin(fp.y * 2.9 - fp.z * 2.3 + fp.x * 1.2);
float f3 = sin(fp.z * 3.0 + fp.x * 1.8 - fp.y * 2.2);
float collagenFine = (f1 + f2 + f3) * 0.3333;
float collagenCoarse = scleraNoise(vCoatPos * 2.1) * 2.0 - 1.0;
float collagenRelief = 0.65 * collagenFine * aaFiber + 0.35 * collagenCoarse;

float phiSafe = atan(vPhiDir.y, vPhiDir.x);
float phiU = fract(phiSafe / 6.28318530718);
float invTwoPiLen2 = 1.0 / (6.28318530718 * max(dot(vPhiDir, vPhiDir), 1e-6));
vec2 dDirDx = dFdx(vPhiDir);
vec2 dDirDy = dFdy(vPhiDir);
vec2 vesselUvDx = vec2((vPhiDir.x * dDirDx.y - vPhiDir.y * dDirDx.x) * invTwoPiLen2, dFdx(uWall));
vec2 vesselUvDy = vec2((vPhiDir.x * dDirDy.y - vPhiDir.y * dDirDy.x) * invTwoPiLen2, dFdy(uWall));
vec4 vesselsSample = textureGrad(uScleraVessels, vec2(phiU, uWall), vesselUvDx, vesselUvDy);

float scleraHeight = 0.0;
if (isCutFace) {
	float lamella = sin(vWallCoord.x * 34.0 + 1.5 * scleraNoise(vCoatPos * 4.2));
	float cutGrain = scleraNoise(vCoatPos * 5.0) * 2.0 - 1.0;
	vec3 cutIvory = vec3(0.7913, 0.7379, 0.6445);
	diffuseColor.rgb = cutIvory * (0.955 + 0.035 * lamella + 0.015 * cutGrain);
	scleraHeight = 0.0014 * lamella * aaFiber;
} else if (isOuterSclera) {
	vec3 postIvory = vec3(0.7835, 0.7157, 0.5972);
	vec3 antIvory = vec3(0.8469, 0.7835, 0.6867);
	vec3 baseSclera = mix(postIvory, antIvory, smoothstep(0.2, 0.85, uWall));
	baseSclera *= 0.965 + 0.07 * scleraNoise(vCoatPos * 0.45);

	float uvealBand = smoothstep(0.38, 0.52, uWall) * (1.0 - smoothstep(0.66, 0.80, uWall));
	float uvealMottle = 0.65 + 0.35 * scleraNoise(vCoatPos * 0.7 + 4.2);
	vec3 uvealTint = vec3(0.3968, 0.4342, 0.5210);
	baseSclera = mix(baseSclera, baseSclera * 0.72 + uvealTint * 0.24, 0.28 * uvealBand * uvealMottle);

	float limbusBevel = smoothstep(0.88, 0.995, uWall);
	vec3 limbusSlate = vec3(0.3231, 0.3916, 0.4793);
	baseSclera = mix(baseSclera, limbusSlate, 0.32 * limbusBevel);

	baseSclera *= 1.0 + 0.022 * collagenRelief;
	baseSclera = mix(baseSclera, vesselsSample.rgb, clamp(vesselsSample.a * 0.9, 0.0, 1.0));
	diffuseColor.rgb = baseSclera;
	scleraHeight = 0.0024 * collagenRelief + 0.0011 * vesselsSample.a * aaFiber;
} else {
	float melCoarse = scleraNoise(vCoatPos * 1.9);
	float melFine = mix(0.5, scleraNoise(vCoatPos * 6.2), aaFiber);
	float melMottle = 0.65 * melCoarse + 0.35 * melFine;
	vec3 laminaBase = vec3(0.1022, 0.0685, 0.0545);
	vec3 laminaDark = vec3(0.0513, 0.0369, 0.0331);
	diffuseColor.rgb = mix(laminaDark, laminaBase * 1.15, melMottle);
	scleraHeight = 0.0016 * (melMottle - 0.5);
}`,
			)
			.replace(
				"#include <roughnessmap_fragment>",
				`#include <roughnessmap_fragment>
float wetFront = smoothstep(0.45, 0.72, uWall);
if (isCutFace) {
	roughnessFactor = 0.72;
} else if (isOuterSclera) {
	roughnessFactor = mix(0.58, 0.22, wetFront) - 0.03 * vesselsSample.a;
	roughnessFactor = clamp(roughnessFactor + 0.025 * collagenRelief, 0.14, 0.75);
} else {
	roughnessFactor = 0.65;
}`,
			)
			.replace(
				"#include <normal_fragment_maps>",
				`#include <normal_fragment_maps>
vec3 sSx = dFdx(-vViewPosition);
vec3 sSy = dFdy(-vViewPosition);
vec3 sTx = cross(sSy, normal);
vec3 sTy = cross(normal, sSx);
float sDet = dot(sSx, sTx);
if (abs(sDet) > 1e-6) {
	vec3 sGrad = sign(sDet) * (dFdx(scleraHeight) * sTx + dFdy(scleraHeight) * sTy);
	normal = normalize(abs(sDet) * normal - sGrad);
}`,
			)
			.replace(
				"#include <lights_physical_fragment>",
				`#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
	if (isCutFace) {
		material.clearcoat = 0.1;
		material.clearcoatRoughness = 0.42;
	} else if (isOuterSclera) {
		material.clearcoat = mix(0.25, 0.88, wetFront);
		material.clearcoatRoughness = mix(0.30, 0.12, wetFront);
	} else {
		material.clearcoat = 0.22;
		material.clearcoatRoughness = 0.34;
	}
#endif`,
			)
			.replace(
				"#include <lights_fragment_end>",
				`#include <lights_fragment_end>
if (isOuterSclera) {
	float sssDotNV = saturate(dot(geometryNormal, geometryViewDir));
	float sssRim = pow(1.0 - sssDotNV, 2.2);
	vec3 sssTint = vec3(0.76, 0.26, 0.15);
	float sssWrap = 0.0;
	#if ( NUM_DIR_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
			vec3 lDir = directionalLights[ i ].direction;
			float ndl = dot(geometryNormal, lDir);
			float wrapZone = saturate((ndl + 0.48) / 1.48) - saturate(ndl);
			float backRim = saturate(0.5 - 0.5 * ndl) * sssRim;
			float luma = dot(directionalLights[ i ].color, vec3(0.2126, 0.7152, 0.0722));
			sssWrap += (0.58 * wrapZone + 0.42 * backRim) * luma;
		}
		#pragma unroll_loop_end
	#endif
	reflectedLight.directDiffuse += material.diffuseColor * sssTint * (min(sssWrap, 0.7) * 0.26 + 0.025 * sssRim);
}`,
			);
	};
	m.customProgramCacheKey = () => "scleral-collagen-v2";
	return m;
}
