import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { anteriorCoatRadius, OUTER_LIMBUS_Z } from "./globeProfile";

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
class SurfaceVessel extends THREE.Curve<THREE.Vector3> {
	constructor(
		private z0: number,
		private z1: number,
		private angle: number,
		private bend: number,
	) {
		super();
	}
	override getPoint(t: number, target = new THREE.Vector3()) {
		return surfacePoint(
			THREE.MathUtils.lerp(this.z0, this.z1, t),
			this.angle + this.bend * t + 0.018 * Math.sin(t * Math.PI * 3),
			target,
		);
	}
}
export function createOcularSurface() {
	const group = new THREE.Group();
	group.name = "superficial-ocular-vessels";
	const material = new THREE.MeshStandardMaterial({
		color: "#a96c68",
		transparent: true,
		opacity: 0.42,
		roughness: 0.7,
		depthWrite: false,
	});
	const geometries: THREE.BufferGeometry[] = [];
	for (let i = 0; i < 18; i++) {
		const angle = (i * Math.PI * 2) / 18 + 0.07 * Math.sin(i * 3.7),
			end = OUTER_LIMBUS_Z - 0.3 - (0.5 + 0.5 * Math.sin(i * 2.3)) * 2.2;
		const trunk = new SurfaceVessel(
			-4.8 + 0.4 * Math.sin(i),
			end,
			angle,
			0.06 * Math.sin(i * 1.7),
		);
		geometries.push(
			new THREE.TubeGeometry(
				trunk,
				32,
				0.018 + 0.007 * (0.5 + 0.5 * Math.sin(i * 4)),
				5,
				false,
			),
		);
		// Daughter begins on the parent, so branches never float apart from it.
		const t = 0.45,
			z = THREE.MathUtils.lerp(-4.8 + 0.4 * Math.sin(i), end, t),
			p = trunk.getPoint(t),
			a = Math.atan2(p.y, p.x);
		geometries.push(
			new THREE.TubeGeometry(
				new SurfaceVessel(z, end - 0.35, a, i % 2 ? 0.08 : -0.08),
				20,
				0.011,
				5,
				false,
			),
		);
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
	const m = new THREE.MeshPhysicalMaterial({
		color: "#eee8df",
		roughness: 0.62,
		clearcoat: 0.12,
		clearcoatRoughness: 0.3,
		envMapIntensity: 0.2,
	});
	m.onBeforeCompile = (shader) => {
		shader.vertexShader =
			`varying vec3 coatPoint;\n${shader.vertexShader}`.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\ncoatPoint=transformed;",
			);
		shader.fragmentShader =
			`varying vec3 coatPoint;\n${shader.fragmentShader}`.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
 float grain=sin(coatPoint.x*15.0+sin(coatPoint.y*9.0))*sin(coatPoint.z*12.0);
 diffuseColor.rgb*=.993+.007*grain;`,
			);
	};
	m.customProgramCacheKey = () => "scleral-ivory-v1";
	return m;
}
