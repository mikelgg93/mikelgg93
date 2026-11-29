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
		indices: number[] = [];
	const start = half ? Math.PI : 0,
		span = half ? Math.PI : 2 * Math.PI;
	function patch(
		point: (u: number, v: number) => THREE.Vector3,
		nu: number,
		nv: number,
		flip: boolean,
		wrapV = false,
	) {
		const offset = positions.length / 3;
		const cols = wrapV ? nv : nv + 1;
		for (let i = 0; i <= nu; i++)
			for (let j = 0; j < cols; j++)
				positions.push(...point(i / nu, j / nv).toArray());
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
			rows,
			sectors,
			side === 1,
			wrap,
		);
	for (const end of openStart ? [1] : [0, 1])
		patch(
			(s, v) => surface(s, end, start + span * v),
			1,
			sectors,
			end === 0,
			wrap,
		);
	if (half)
		for (const phi of [Math.PI, 2 * Math.PI])
			patch((s, u) => surface(s, u, phi), 1, rows, phi === 2 * Math.PI);
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute(positions, 3),
	);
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
		const material =
			key === "sclera"
				? scleralMaterial()
				: key === "retina"
					? new THREE.MeshPhysicalMaterial({
							color: 0xffffff,
							vertexColors: true,
							side: THREE.FrontSide,
							roughness: 0.42,
							metalness: 0,
							clearcoat: 0.78,
							clearcoatRoughness: 0.14,
							specularIntensity: 0.85,
							envMapIntensity: 0.65,
						})
					: new THREE.MeshStandardMaterial({
							color,
							side: THREE.FrontSide,
							roughness: 0.9,
							metalness: 0,
							envMapIntensity: 0.3,
						});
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
			const discX = (CUP_RADIUS * Math.sin(DISC_ANGLE)).toFixed(4);
			const maculaSigma = (MACULA_RADIUS * 0.65).toFixed(4);
			const cupCentreZ = CUP_CENTRE_Z.toFixed(2);
			// Wet fundus PBR shader: fragment-space macula darkening, foveal reflex,
			// Nyquist-antialiased choroidal mottling, and arcuate RNFL striations.
			material.onBeforeCompile = (shader) => {
				shader.vertexShader =
					`varying vec3 retinalPoint;\n${shader.vertexShader}`.replace(
						"#include <project_vertex>",
						"retinalPoint = transformed;\n#include <project_vertex>",
					);
				shader.fragmentShader = `
                    varying vec3 retinalPoint;
                    float pigmentHash(vec3 p) {
                        vec3 q = fract(p * 0.1031);
                        q += dot(q, q.yzx + 33.33);
                        return fract((q.x + q.y) * q.z);
                    }
                    float pigmentNoise(vec3 p) {
                        vec3 i = floor(p), f = fract(p);
                        f = f * f * (3.0 - 2.0 * f);
                        float n00 = mix(pigmentHash(i), pigmentHash(i + vec3(1.0, 0.0, 0.0)), f.x);
                        float n10 = mix(pigmentHash(i + vec3(0.0, 1.0, 0.0)), pigmentHash(i + vec3(1.0, 1.0, 0.0)), f.x);
                        float n01 = mix(pigmentHash(i + vec3(0.0, 0.0, 1.0)), pigmentHash(i + vec3(1.0, 0.0, 1.0)), f.x);
                        float n11 = mix(pigmentHash(i + vec3(0.0, 1.0, 1.0)), pigmentHash(i + vec3(1.0, 1.0, 1.0)), f.x);
                        return mix(mix(n00, n10, f.y), mix(n01, n11, f.y), f.z);
                    }
                    ${shader.fragmentShader}`
					.replace(
						"#include <color_fragment>",
						`#include <color_fragment>
                        float rnflRelief = 0.0;
                        #ifdef USE_COLOR
                            vec2 fundusXY = retinalPoint.xy;
                            float rho = length(fundusXY);
                            float posteriorCup = smoothstep(${cupCentreZ} + 1.0, ${cupCentreZ} - 3.5, retinalPoint.z);
                            float maculaTint = 0.88 * exp(-pow(rho / ${maculaSigma}, 2.0)) * posteriorCup;
                            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0908, 0.0222, 0.0130), maculaTint);

                            float fwRetina = length(fwidth(retinalPoint));
                            float aaHigh = 1.0 - smoothstep(0.12, 0.45, fwRetina);
                            float mottleLow = pigmentNoise(retinalPoint * 1.4);
                            float mottleHigh = mix(0.5, pigmentNoise(retinalPoint * 3.8), aaHigh);
                            float mottleFbm = 0.65 * mottleLow + 0.35 * mottleHigh;
                            float mottleWeight = (1.0 - 0.55 * maculaTint) * posteriorCup;
                            diffuseColor.rgb *= mix(1.0, 0.88 + 0.24 * mottleFbm, mottleWeight);

                            const float discX = ${discX};
                            const float arcSpan = 13.0;
                            const float pi = 3.14159265;
                            float dxDisc = discX - fundusXY.x;
                            float effDx = fundusXY.x >= discX
                                ? (fundusXY.x - discX)
                                : -(arcSpan / pi) * sin(pi * clamp(dxDisc / arcSpan, 0.0, 0.96));
                            vec2 rnflCoord = vec2(effDx, fundusXY.y);
                            float rnflAngle = dot(rnflCoord, rnflCoord) > 1e-6 ? atan(rnflCoord.y, rnflCoord.x) : 0.0;
                            float rnflPhase = rnflAngle * 42.0 + 0.45 * pigmentNoise(retinalPoint * 1.9);
                            float rnflFine = mix(0.0, sin(rnflPhase * 2.0 + 1.1), aaHigh);
                            float rnflPattern = 0.7 * sin(rnflPhase) + 0.3 * rnflFine;
                            float discDist = length(fundusXY - vec2(discX, 0.0));
                            float rapheFade = fundusXY.x < 0.0 ? smoothstep(0.02, 0.35, abs(fundusXY.y)) : 1.0;
                            float rnflMask = smoothstep(0.45, 1.5, rho)
                                * smoothstep(1.05, 1.45, discDist)
                                * (1.0 - smoothstep(5.5, 9.5, discDist))
                                * rapheFade
                                * smoothstep(${cupCentreZ} - 1.5, ${cupCentreZ} - 5.0, retinalPoint.z);
                            rnflRelief = rnflPattern * rnflMask;
                            diffuseColor.rgb *= 1.0 + 0.028 * rnflRelief;
                        #endif`,
					)
					.replace(
						"#include <roughnessmap_fragment>",
						`#include <roughnessmap_fragment>
                        #ifdef USE_COLOR
                            float foveolaClivus = 1.0 - smoothstep(0.08, 0.45, length(retinalPoint.xy));
                            float vitrealPole = smoothstep(${cupCentreZ} - 3.0, ${cupCentreZ} - 8.0, retinalPoint.z);
                            roughnessFactor = mix(roughnessFactor, 0.14, foveolaClivus * vitrealPole);
                        #endif`,
					)
					.replace(
						"#include <normal_fragment_maps>",
						`#include <normal_fragment_maps>
                        #ifdef USE_COLOR
                            float rnflHeight = 0.0014 * rnflRelief;
                            vec3 rSx = dFdx(-vViewPosition);
                            vec3 rSy = dFdy(-vViewPosition);
                            vec3 rTx = cross(rSy, normal);
                            vec3 rTy = cross(normal, rSx);
                            float rDet = dot(rSx, rTx);
                            if (abs(rDet) > 1e-6) {
                                vec3 rGrad = sign(rDet) * (dFdx(rnflHeight) * rTx + dFdy(rnflHeight) * rTy);
                                normal = normalize(abs(rDet) * normal - rGrad);
                            }
                        #endif`,
					);
			};
			material.customProgramCacheKey = () => "retina-pigment-v3";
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
	function nerveSurface(sheath: boolean): Surface {
		return (side, u, phi) => {
			// Exact cone inside the canal. The external bend begins only after
			// the scleral exit, with zero initial slope so the seam is continuous.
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
			const coreRadius =
				distance <= exitDistance
					? distance * Math.tan(CANAL_ANGLE)
					: THREE.MathUtils.lerp(
							exitDistance * Math.tan(CANAL_ANGLE),
							1.3,
							t * t * (3 - 2 * t),
						);
			const r = sheath
				? coreRadius + side * 0.4 * THREE.MathUtils.smoothstep(t, 0, 0.25)
				: side * coreRadius;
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
	return {
		group,
		update(
			section: boolean,
			visible = { choroid: true, sclera: true, nerve: true },
			landmarks = true,
		) {
			vessels.visible = landmarks;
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
							: key.includes("nerve")
								? visible.nerve
								: true;
			}
		},
	};
}
