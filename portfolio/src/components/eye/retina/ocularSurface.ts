import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { anteriorCoatRadius, OUTER_LIMBUS_Z } from "./globeProfile";

const TWO_PI = Math.PI * 2;
const VASCULAR_MAP_WIDTH = 1024;
const VASCULAR_MAP_HEIGHT = 512;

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
	const passes =
		blur > 0
			? [
					{ padW: blur * 2.2, alphaMul: 0.26 },
					{ padW: 0, alphaMul: 0.85 },
				]
			: [{ padW: 0, alphaMul: 1 }];
	for (const pass of passes) {
		for (const dx of offsets) {
			for (let i = 0; i < points.length - 1; i++) {
				const p0 = points[i]!;
				const p1 = points[i + 1]!;
				const w = (p0.w + p1.w) * 0.5 + pass.padW;
				const a = THREE.MathUtils.clamp(
					(p0.a + p1.a) * 0.5 * pass.alphaMul,
					0,
					1,
				);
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
			const lastA = THREE.MathUtils.clamp(last.a * pass.alphaMul, 0, 1);
			ctx.strokeStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${lastA.toFixed(3)})`;
			ctx.lineWidth = last.w + pass.padW;
			ctx.beginPath();
			ctx.moveTo((prev.x + last.x) * 0.5 + dx, (prev.y + last.y) * 0.5);
			ctx.lineTo(last.x + dx, last.y);
			ctx.stroke();
		}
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

// Deterministic 1024x512 opaque porcelain-white scleral albedo + multi-depth
// vascular texture mapped by azimuth phi across U (0..2pi) and meridian u across V
// (0 optic canal -> 1 limbus). Painting over an opaque scleral base eliminates
// premultiplied-alpha dark halos during mipmapping.
export function createScleralVascularMap(): THREE.Texture {
	if (typeof document === "undefined") {
		const data = new Uint8Array(4 * 4 * 4);
		for (let i = 0; i < 16; i++) {
			data[i * 4] = 245;
			data[i * 4 + 1] = 240;
			data[i * 4 + 2] = 234;
			data[i * 4 + 3] = 255;
		}
		const fallback = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat);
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
		// Opaque luminous porcelain-white scleral base gradient:
		// top (y=0, u=1) = anterior limbus; bottom (y=H, u=0) = posterior optic canal.
		const baseGrad = ctx.createLinearGradient(0, 0, 0, VASCULAR_MAP_HEIGHT);
		baseGrad.addColorStop(0.0, "#e2e8ee"); // delicate translucent blue-pearl limbal edge
		baseGrad.addColorStop(0.045, "#f4f2ef"); // crisp anterior limbal transition
		baseGrad.addColorStop(0.18, "#faf7f3"); // luminous exposed bulbar sclera
		baseGrad.addColorStop(0.45, "#f5f1eb"); // subtle mid-equatorial transition
		baseGrad.addColorStop(0.72, "#f2ece3"); // warmer retro-equatorial sclera
		baseGrad.addColorStop(1.0, "#ebe3d6"); // warm fibrous posterior pole
		ctx.fillStyle = baseGrad;
		ctx.fillRect(0, 0, VASCULAR_MAP_WIDTH, VASCULAR_MAP_HEIGHT);

		// Very subtle faint equatorial bluish uveal translucency band (u ~ 0.45..0.68)
		const uvealGrad = ctx.createLinearGradient(
			0,
			VASCULAR_MAP_HEIGHT * 0.25,
			0,
			VASCULAR_MAP_HEIGHT * 0.65,
		);
		uvealGrad.addColorStop(0.0, "rgba(128, 146, 176, 0.0)");
		uvealGrad.addColorStop(0.45, "rgba(128, 146, 176, 0.065)");
		uvealGrad.addColorStop(1.0, "rgba(128, 146, 176, 0.0)");
		ctx.fillStyle = uvealGrad;
		ctx.fillRect(
			0,
			VASCULAR_MAP_HEIGHT * 0.25,
			VASCULAR_MAP_WIDTH,
			VASCULAR_MAP_HEIGHT * 0.4,
		);

		const rng = createRng(0x5c1e4a02);

		// 1. Faint deep equatorial vortex vein shadows (soft bluish-violet, scaled for 1024x512)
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
				12,
				isMajor ? 4.2 : 2.8,
				isMajor ? 5.2 : 3.4,
				isMajor ? 0.095 : 0.06,
				isMajor ? 0.07 : 0.045,
				0.025,
			);
			strokeWrappedVessel(ctx, trunk, [96, 104, 142], 1.6);

			const tribCount = isMajor ? 4 : 3;
			for (let j = 0; j < tribCount; j++) {
				const spread = (j / (tribCount - 1) - 0.5) * (isMajor ? 0.52 : 0.32);
				const trib = traceMeanderingVessel(
					rng,
					basePhi + spread + (rng() - 0.5) * 0.06,
					ampU + 0.11 + rng() * 0.08,
					basePhi + spread * 0.12,
					ampU - 0.01,
					12,
					0.9 + rng() * 0.6,
					isMajor ? 2.2 : 1.6,
					0.03,
					isMajor ? 0.08 : 0.055,
					0.032,
				);
				strokeWrappedVessel(ctx, trib, [104, 110, 148], 1.1);
			}
		}

		// 2. Short & long posterior ciliary arteries around the optic nerve exit (u near 0)
		for (let i = 0; i < 16; i++) {
			const phi = (i * TWO_PI) / 16 + (rng() - 0.5) * 0.22;
			const horiz = Math.abs(Math.cos(phi));
			const endU = 0.12 + 0.11 * horiz + rng() * 0.07;
			const spca = traceMeanderingVessel(
				rng,
				phi,
				0.014,
				phi + (rng() - 0.5) * 0.18,
				endU,
				14,
				1.2 + rng() * 0.4,
				0.42,
				0.34,
				0.06,
				0.038,
			);
			strokeWrappedVessel(ctx, spca, [176, 66, 62]);
			const branchNode = spca[Math.floor(spca.length * 0.45)]!;
			const twig = traceMeanderingVessel(
				rng,
				branchNode.phi,
				branchNode.u,
				branchNode.phi + (i % 2 ? 0.15 : -0.15) + (rng() - 0.5) * 0.08,
				Math.min(0.3, endU + 0.05),
				8,
				0.7,
				0.32,
				0.24,
				0.04,
				0.038,
			);
			strokeWrappedVessel(ctx, twig, [184, 74, 70]);
		}
		for (const lpcaPhi of [0.05, Math.PI - 0.05]) {
			const lpca = traceMeanderingVessel(
				rng,
				lpcaPhi,
				0.02,
				lpcaPhi + (rng() - 0.5) * 0.06,
				0.64,
				24,
				1.3,
				0.7,
				0.14,
				0.1,
				0.018,
			);
			strokeWrappedVessel(ctx, lpca, [132, 82, 102], 0.8);
		}

		// 3. Delicate two-depth anterior episcleral & conjunctival micro-vessels
		// (richer along nasal & temporal horizontal palpebral zones, sparser above/below)
		const trunkCount = 44;
		for (let i = 0; i < trunkCount; i++) {
			let phi = (i * TWO_PI) / trunkCount + (rng() - 0.5) * 0.11;
			const horizBias = Math.cos(phi);
			phi -= 0.16 * Math.sin(2 * phi);
			const horizWeight = 0.18 + 0.82 * Math.abs(horizBias) ** 1.3;
			if (rng() > horizWeight + 0.16) continue;

			const startU = 0.56 + rng() * 0.18;
			const endU = 0.9 + rng() * 0.072;
			const isSuperficial = rng() > 0.38;
			const wStart =
				(isSuperficial ? 1.05 : 1.55) * (0.72 + 0.48 * horizWeight);
			const wEnd = isSuperficial ? 0.36 : 0.52;
			const trunkColor: [number, number, number] = isSuperficial
				? [196, 52, 48]
				: [158, 72, 82];
			const mainNodes = traceMeanderingVessel(
				rng,
				phi,
				startU,
				phi + (rng() - 0.5) * 0.24,
				endU,
				22,
				wStart,
				wEnd,
				isSuperficial ? 0.48 : 0.24,
				isSuperficial ? 0.16 : 0.09,
				isSuperficial ? 0.052 : 0.028,
			);
			strokeWrappedVessel(ctx, mainNodes, trunkColor, isSuperficial ? 0 : 0.6);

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
					0.982,
				);
				const branchNodes = traceMeanderingVessel(
					rng,
					root.phi,
					root.u,
					root.phi + sign * (0.09 + rng() * 0.16),
					bEndU,
					14,
					Math.max(0.45, root.w * 0.72),
					0.3,
					root.a * 0.82,
					0.08,
					0.058,
				);
				strokeWrappedVessel(
					ctx,
					branchNodes,
					isSuperficial ? [204, 66, 60] : [174, 78, 84],
				);

				if (rng() < 0.6) {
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
							0.985,
						),
						8,
						Math.max(0.32, twigRoot.w * 0.68),
						0.24,
						twigRoot.a * 0.75,
						0.05,
						0.064,
					);
					strokeWrappedVessel(ctx, twigNodes, [208, 78, 70]);
				}
			}
		}

		// 4. Ultra-fine perilimbal capillary arcades (u ~ 0.94..0.984)
		for (let i = 0; i < 64; i++) {
			const phi0 = (i * TWO_PI) / 64 + (rng() - 0.5) * 0.06;
			const horiz = 0.22 + 0.78 * Math.abs(Math.cos(phi0)) ** 1.2;
			if (rng() > horiz + 0.2) continue;
			const uBase = 0.942 + rng() * 0.024;
			const span = (0.04 + rng() * 0.06) * (i % 2 === 0 ? 1 : -1);
			const arcNodes: VesselNode[] = [];
			const segs = 7;
			for (let s = 0; s <= segs; s++) {
				const t = s / segs;
				const arch = Math.sin(t * Math.PI);
				arcNodes.push({
					phi: phi0 + span * t,
					u: THREE.MathUtils.clamp(
						uBase + arch * (0.014 + rng() * 0.008),
						0.93,
						0.984,
					),
					w: 0.32 + 0.24 * arch,
					a: (0.14 + 0.22 * horiz) * (0.4 + 0.6 * arch),
				});
			}
			strokeWrappedVessel(ctx, arcNodes, [198, 66, 62]);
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
	const offset = 0.006;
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
		color: "#b83a36",
		roughness: 0.24,
		metalness: 0,
		clearcoat: 0.9,
		clearcoatRoughness: 0.1,
		transparent: true,
		opacity: 0.36,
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
			createTaperedVesselGeometry(trunkCurve, 36, trunk.radius * 0.44, 8),
		);

		for (let bIdx = 0; bIdx < trunk.branches.length; bIdx++) {
			const branch = trunk.branches[bIdx]!;
			const joint = trunkCurve.getPoint(branch.t);
			const jAngle = Math.atan2(joint.y, joint.x);
			const localParentRadius =
				trunk.radius * 0.44 * (1 - 0.72 * branch.t ** 0.85);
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
		roughness: 0.34,
		metalness: 0,
		clearcoat: 0.94,
		clearcoatRoughness: 0.08,
		specularIntensity: 0.75,
		envMapIntensity: 0.72,
		sheen: 0.18,
		sheenRoughness: 0.55,
		sheenColor: new THREE.Color("#fff0e8"),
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
float coarseNoise = scleraNoise(vCoatPos * 0.75);
float fineNoise = mix(0.5, scleraNoise(vCoatPos * 2.8), aaFiber);
float microGrain = (fineNoise - 0.5) * 2.0;

float phiSafe = atan(vPhiDir.y, vPhiDir.x);
float phiU = fract(phiSafe / 6.28318530718);
float invTwoPiLen2 = 1.0 / (6.28318530718 * max(dot(vPhiDir, vPhiDir), 1e-6));
vec2 dDirDx = dFdx(vPhiDir);
vec2 dDirDy = dFdy(vPhiDir);
vec2 vesselUvDx = vec2((vPhiDir.x * dDirDx.y - vPhiDir.y * dDirDx.x) * invTwoPiLen2, dFdx(uWall));
vec2 vesselUvDy = vec2((vPhiDir.x * dDirDy.y - vPhiDir.y * dDirDy.x) * invTwoPiLen2, dFdy(uWall));
vec4 scleraTex = textureGrad(uScleraVessels, vec2(phiU, uWall), vesselUvDx, vesselUvDy);

float scleraHeight = 0.0;
if (isCutFace) {
	float lamella = sin(vWallCoord.x * 34.0 + 1.5 * fineNoise);
	vec3 cutIvory = vec3(0.8469, 0.7991, 0.7231);
	diffuseColor.rgb = cutIvory * (0.96 + 0.03 * lamella + 0.015 * microGrain);
	scleraHeight = 0.0012 * lamella * aaFiber;
} else if (isOuterSclera) {
	// Luminous porcelain-white sclera directly from opaque halo-free albedo map
	vec3 baseSclera = scleraTex.rgb * (0.975 + 0.045 * coarseNoise);
	// Subtle organic fibrous micro-variation posteriorly; optically smooth anteriorly
	float postFibrous = 1.0 - smoothstep(0.35, 0.65, uWall);
	baseSclera *= 1.0 + 0.014 * microGrain * postFibrous;
	diffuseColor.rgb = baseSclera;
	scleraHeight = mix(0.0003, 0.0012, postFibrous) * microGrain * aaFiber;
} else {
	float melMottle = 0.65 * coarseNoise + 0.35 * fineNoise;
	vec3 laminaBase = vec3(0.1022, 0.0685, 0.0545);
	vec3 laminaDark = vec3(0.0513, 0.0369, 0.0331);
	diffuseColor.rgb = mix(laminaDark, laminaBase * 1.15, melMottle);
	scleraHeight = 0.0014 * (melMottle - 0.5);
}`,
			)
			.replace(
				"#include <roughnessmap_fragment>",
				`#include <roughnessmap_fragment>
float wetFront = smoothstep(0.42, 0.70, uWall);
if (isCutFace) {
	roughnessFactor = 0.72;
} else if (isOuterSclera) {
	roughnessFactor = mix(0.48, 0.22, wetFront);
	roughnessFactor = clamp(roughnessFactor + 0.015 * microGrain, 0.16, 0.62);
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
		material.clearcoat = 0.08;
		material.clearcoatRoughness = 0.45;
	} else if (isOuterSclera) {
		material.clearcoat = mix(0.28, 0.94, wetFront);
		material.clearcoatRoughness = mix(0.26, 0.07, wetFront);
	} else {
		material.clearcoat = 0.20;
		material.clearcoatRoughness = 0.36;
	}
#endif`,
			)
			.replace(
				"#include <lights_fragment_end>",
				`#include <lights_fragment_end>
if (isOuterSclera) {
	float sssDotNV = saturate(dot(geometryNormal, geometryViewDir));
	float sssRim = pow(1.0 - sssDotNV, 2.0);
	vec3 sssTint = vec3(0.88, 0.42, 0.30);
	float shadowFactor = 1.0 - saturate(dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114)) * 1.25);
	reflectedLight.directDiffuse += material.diffuseColor * sssTint * (0.11 * shadowFactor + 0.08 * sssRim);
}`,
			);
	};
	m.customProgramCacheKey = () => "scleral-collagen-v2";
	return m;
}
