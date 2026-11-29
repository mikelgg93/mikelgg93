import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CHOROID_WALL, RETINAL_WALL } from "./retinaAnatomy";
import { CUP_CENTRE_Z, CUP_RADIUS } from "./retinaModel";

class ChoroidVesselCurve extends THREE.Curve<THREE.Vector3> {
	private xy: THREE.CatmullRomCurve3;
	constructor(
		points: [number, number][],
		private depthAt: (t: number) => number,
		private atPoint: (x: number, y: number, depth: number) => THREE.Vector3,
	) {
		super();
		this.xy = new THREE.CatmullRomCurve3(
			points.map(([x, y]) => new THREE.Vector3(x, y, 0)),
		);
	}
	override getPoint(t: number, target = new THREE.Vector3()) {
		const p = this.xy.getPoint(t);
		return target.copy(this.atPoint(p.x, p.y, this.depthAt(t)));
	}
}

// A magnified posterior patch: procedural vessel routes and calibres, not a scan.
// Haller trunks, tapered Sattler branches, and a Worley choriocapillaris sinus sheet are shown.
export function createChoroidPatch() {
	const group = new THREE.Group();
	const wallRadius = CUP_RADIUS + RETINAL_WALL;
	const point = (x: number, y: number, depth: number, base = wallRadius) =>
		new THREE.Vector3(
			x,
			y,
			CUP_CENTRE_Z -
				Math.sqrt(Math.max(0, (base + depth) ** 2 - x * x - y * y)),
		);
	function sheet(
		baseRadius: number,
		depth: number,
		widthSegments = 40,
		heightSegments = 32,
	) {
		const geometry = new THREE.PlaneGeometry(
			10,
			8,
			widthSegments,
			heightSegments,
		);
		const p = geometry.getAttribute("position");
		for (let i = 0; i < p.count; i++)
			p.setXYZ(i, ...point(p.getX(i), p.getY(i), depth, baseRadius).toArray());
		geometry.computeVertexNormals();
		geometry.computeBoundingSphere();
		return geometry;
	}
	const backWall = new THREE.Mesh(
		sheet(wallRadius, CHOROID_WALL),
		new THREE.MeshStandardMaterial({
			color: 0x492c28,
			roughness: 0.95,
			side: THREE.DoubleSide,
		}),
	);
	group.add(backWall);
	const large = new THREE.MeshPhysicalMaterial({
		color: 0x8b3030,
		roughness: 0.32,
		clearcoat: 0.75,
	});
	const small = new THREE.MeshPhysicalMaterial({
		color: 0xbe5549,
		roughness: 0.32,
		clearcoat: 0.75,
	});
	const largeGeometries: THREE.BufferGeometry[] = [];
	const smallGeometries: THREE.BufferGeometry[] = [];
	const tubularSegments = 32;
	const radialSegments = 12;
	function vessel(
		points: [number, number][],
		depthAt: (t: number) => number,
		calibre: number,
		taperAt: (t: number) => number,
		target: THREE.BufferGeometry[],
	) {
		const route = new ChoroidVesselCurve(points, depthAt, point);
		const geometry = new THREE.TubeGeometry(
			route,
			tubularSegments,
			calibre,
			radialSegments,
			false,
		);
		const positions = geometry.getAttribute("position"),
			centre = new THREE.Vector3(),
			vertex = new THREE.Vector3();
		for (let ring = 0; ring <= tubularSegments; ring++) {
			const t = ring / tubularSegments;
			const scale = taperAt(t);
			route.getPointAt(t, centre);
			for (let j = 0; j <= radialSegments; j++) {
				const idx = ring * (radialSegments + 1) + j;
				vertex
					.fromBufferAttribute(positions, idx)
					.sub(centre)
					.multiplyScalar(scale)
					.add(centre);
				positions.setXYZ(idx, vertex.x, vertex.y, vertex.z);
			}
		}
		positions.needsUpdate = true;
		geometry.computeVertexNormals();
		target.push(geometry);
	}
	const routes: [number, number][][] = [
		[
			[-4.8, -2.7],
			[-3, -2],
			[-1.2, -1.4],
			[1, -1],
			[4.8, -0.5],
		],
		[
			[-1.2, -1.4],
			[-0.5, -2.5],
			[1, -3.3],
			[3.8, -3.7],
		],
		[
			[1, -1],
			[2, 0.2],
			[3.6, 0.8],
			[4.8, 2.2],
		],
		[
			[-4.8, 2.7],
			[-3.1, 2.3],
			[-1.5, 1.2],
			[0.6, 0.9],
			[4.8, 3.3],
		],
		[
			[-1.5, 1.2],
			[-0.4, -0.1],
			[1.5, -0.1],
			[3.2, 0],
		],
	];
	for (const [index, route] of routes.entries()) {
		vessel(
			route,
			() => 0.28,
			0.105 - index * 0.006,
			(t) => 1 - 0.25 * t * t,
			largeGeometries,
		);
		const path = new THREE.CatmullRomCurve3(
			route.map(([x, y]) => new THREE.Vector3(x, y, 0)),
		);
		for (let i = 1; i <= 4; i++) {
			const start = path.getPoint(i / 5),
				sign = (i + index) % 2 ? 1 : -1;
			const endX = THREE.MathUtils.clamp(
				start.x + 0.8 + 0.3 * Math.sin(index + i),
				-4.6,
				4.6,
			);
			const endY = THREE.MathUtils.clamp(
				start.y + sign * (0.7 + 0.4 * Math.cos(i * 2)),
				-3.7,
				3.7,
			);
			vessel(
				[
					[start.x, start.y],
					[start.x + 0.15, start.y + sign * 0.4],
					[endX, endY],
				],
				(t) =>
					THREE.MathUtils.lerp(
						0.28,
						0.14,
						THREE.MathUtils.smoothstep(t, 0, 0.35),
					),
				0.038 + 0.004 * (i % 2),
				(t) => 1 - 0.45 * t,
				smallGeometries,
			);
		}
	}
	for (const [geometries, material] of [
		[largeGeometries, large],
		[smallGeometries, small],
	] as const) {
		const merged = mergeGeometries(geometries, false);
		for (const g of geometries) g.dispose();
		if (merged) {
			merged.computeBoundingSphere();
			group.add(new THREE.Mesh(merged, material));
		} else {
			material.dispose();
		}
	}
	// Anastomosing choriocapillaris sinuses around dark intercapillary pillars.
	const capillaryMaterial = new THREE.MeshStandardMaterial({
		color: 0xffffff,
		roughness: 0.72,
		side: THREE.DoubleSide,
		transparent: true,
		opacity: 0.88,
		depthWrite: false,
	});
	capillaryMaterial.onBeforeCompile = (shader) => {
		shader.vertexShader =
			`varying vec2 vChorioPos;\n${shader.vertexShader}`.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\nvChorioPos = position.xy;",
			);
		shader.fragmentShader = `
			varying vec2 vChorioPos;
			vec2 chorioHash2(vec2 p) {
				vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
				q += dot(q, q.yzx + 33.33);
				return fract((q.xx + q.yz) * q.zy);
			}
			${shader.fragmentShader}`.replace(
			"#include <color_fragment>",
			`#include <color_fragment>
			vec2 qp = vChorioPos * 3.1;
			qp += 0.18 * vec2(sin(qp.y * 1.3 + 0.7), cos(qp.x * 1.2 - 0.4));
			vec2 cell = floor(qp);
			float md1 = 8.0;
			float md2 = 8.0;
			for (int j = -1; j <= 1; j++) {
				for (int i = -1; i <= 1; i++) {
					vec2 g = cell + vec2(float(i), float(j));
					vec2 site = g + 0.15 + 0.70 * chorioHash2(g);
					vec2 diff = site - qp;
					float d = dot(diff, diff);
					if (d < md1) {
						md2 = md1;
						md1 = d;
					} else if (d < md2) {
						md2 = d;
					}
				}
			}
			float f1 = sqrt(md1);
			float f2 = sqrt(md2);
			float pillarGap = smoothstep(0.18, 0.34, f1);
			float ridge = 1.0 - smoothstep(0.0, 0.38, f2 - f1);
			float lobule = 0.88 + 0.12 * sin(vChorioPos.x * 2.1 + sin(vChorioPos.y * 1.9));
			vec3 sinusCore = vec3(0.76, 0.18, 0.14);
			vec3 sinusWall = vec3(0.32, 0.035, 0.026);
			vec3 pillarColor = vec3(0.025, 0.006, 0.005);
			vec3 sinus = mix(sinusWall, sinusCore, ridge) * lobule;
			diffuseColor.rgb = mix(pillarColor, sinus, pillarGap);
			diffuseColor.a *= mix(0.14, 0.92, pillarGap);`,
		);
	};
	capillaryMaterial.customProgramCacheKey = () => "choriocapillaris-v1";
	const network = new THREE.Mesh(
		sheet(wallRadius, 0.02, 24, 20),
		capillaryMaterial,
	);
	network.renderOrder = 3;
	group.add(network);
	// Translucent melanin-mottled RPE veil for tessellated fundus viewing.
	const coverMaterial = new THREE.MeshStandardMaterial({
		color: 0xffffff,
		roughness: 0.9,
		side: THREE.DoubleSide,
		transparent: true,
		opacity: 0.72,
		depthWrite: false,
	});
	coverMaterial.onBeforeCompile = (shader) => {
		shader.vertexShader =
			`varying vec2 vVeilPos;\n${shader.vertexShader}`.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\nvVeilPos = position.xy;",
			);
		shader.fragmentShader = `
			varying vec2 vVeilPos;
			float veilHash(vec2 p) {
				vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
				q += dot(q, q.yzx + 33.33);
				return fract((q.x + q.y) * q.z);
			}
			float veilNoise(vec2 p) {
				vec2 i = floor(p), f = fract(p);
				f = f * f * (3.0 - 2.0 * f);
				return mix(
					mix(veilHash(i), veilHash(i + vec2(1.0, 0.0)), f.x),
					mix(veilHash(i + vec2(0.0, 1.0)), veilHash(i + vec2(1.0, 1.0)), f.x),
					f.y
				);
			}
			${shader.fragmentShader}`.replace(
			"#include <color_fragment>",
			`#include <color_fragment>
			float mottle = 0.65 * veilNoise(vVeilPos * 1.6) + 0.35 * veilNoise(vVeilPos * 5.2);
			vec3 lightRpe = vec3(0.38, 0.085, 0.026);
			vec3 darkRpe = vec3(0.11, 0.024, 0.011);
			diffuseColor.rgb = mix(lightRpe, darkRpe, mottle);
			diffuseColor.a *= mix(0.56, 0.84, mottle);`,
		);
	};
	coverMaterial.customProgramCacheKey = () => "rpe-veil-v1";
	const cover = new THREE.Mesh(sheet(wallRadius, -0.015), coverMaterial);
	cover.renderOrder = 5;
	group.add(cover);
	return {
		group,
		update(tessellated: boolean) {
			cover.visible = tessellated;
			network.visible = true;
			capillaryMaterial.opacity = tessellated ? 0.24 : 0.88;
		},
	};
}
