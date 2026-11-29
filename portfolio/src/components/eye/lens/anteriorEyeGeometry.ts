import * as THREE from "three";
import { conicSag } from "../cornea/conic";
import { CORNEAL_APEX_Z, POSTERIOR_CORNEAL_APEX_Z } from "../eyeDimensions";
import {
	CILIARY_OUTER_PROFILE,
	INNER_LIMBUS_Z,
	IRIS_ROOT_RADIUS,
	IRIS_ROOT_Z,
	LIMBUS_RADIUS,
	ORA_Z,
	OUTER_LIMBUS_Z,
	scleralWallRadius,
} from "./anteriorSegmentProfile";
import { lensSurfaceZ } from "./lensConstruction";
import { lensShape } from "./lensModel";
import { finiteClamp } from "./lensOptics";

// Reuse Part I's conic surface in an illustrative anterior-eye assembly (mm).
export function createAssemblyCornea() {
	const profile: THREE.Vector2[] = [];
	for (let i = 0; i <= 64; i++) {
		const r = (LIMBUS_RADIUS * i) / 64;
		profile.push(
			new THREE.Vector2(r, CORNEAL_APEX_Z - conicSag(r, 0, 7.8, 7.8, -0.26)),
		);
	}
	for (let i = 64; i >= 0; i--) {
		const r = (LIMBUS_RADIUS * i) / 64;
		profile.push(
			new THREE.Vector2(
				r,
				POSTERIOR_CORNEAL_APEX_Z - conicSag(r, 0, 6.5, 6.5, -0.4),
			),
		);
	}
	const geometry = new THREE.LatheGeometry(profile, 96);
	geometry.rotateX(Math.PI / 2);
	return geometry;
}

// A real opening, rather than a black disc: the lens can be seen through it.
export function updateAssemblyIris(
	geometry: THREE.BufferGeometry,
	diameter: number,
	accommodation = 0,
) {
	const inner = finiteClamp(diameter, 2, 8) / 2;
	const lens = lensShape(accommodation);
	const rimZ =
		(lens.thickness / 2) * lensSurfaceZ(inner / lens.lensRadius) + 0.04;
	const p = geometry.getAttribute("position");
	let k = 0;
	for (let ring = 0; ring <= 16; ring++)
		for (let j = 0; j <= 96; j++) {
			const t = ring / 16,
				r = inner + (IRIS_ROOT_RADIUS - inner) * t,
				a = (j * Math.PI) / 48;
			p.setXYZ(
				k++,
				r * Math.cos(a),
				r * Math.sin(a),
				rimZ * (1 - t) + IRIS_ROOT_Z * t + 0.1 * Math.sin(Math.PI * t),
			);
		}
	p.needsUpdate = true;
	geometry.computeVertexNormals();
	geometry.computeBoundingSphere();
}
export function createAssemblyIris() {
	const geometry = new THREE.PlaneGeometry(1, 1, 96, 16);
	updateAssemblyIris(geometry, 4);
	return geometry;
}
export function assemblyIrisMaterial() {
	const pupil = { value: 2 };
	const material = new THREE.MeshPhongMaterial({
		color: 0x6e7145,
		side: THREE.DoubleSide,
		shininess: 12,
	});
	material.onBeforeCompile = (shader) => {
		shader.uniforms.irisPupil = pupil;
		shader.vertexShader =
			`varying vec3 irisPoint;\n${shader.vertexShader}`.replace(
				"#include <begin_vertex>",
				"#include <begin_vertex>\nirisPoint=position;",
			);
		shader.fragmentShader =
			`varying vec3 irisPoint; uniform float irisPupil;\n${shader.fragmentShader}`.replace(
				"#include <color_fragment>",
				`#include <color_fragment>
   float a=atan(irisPoint.y,irisPoint.x),r=length(irisPoint.xy);
   float t=clamp((r-irisPupil)/(6.0-irisPupil),0.0,1.0);
   float irregular=sin(a*17.0+sin(a*31.0))*0.05;
   float fibres=0.5+0.5*sin(a*173.0+sin(a*37.0)*2.0+t*5.0);
   float crypt=0.5+0.5*sin(a*41.0+sin(a*19.0));
   vec3 pigment=mix(vec3(0.24,0.13,0.055),vec3(0.20,0.25,0.14),smoothstep(0.05,0.85,t));
   float collarette=1.0-smoothstep(0.012,0.08,abs(t-0.3-irregular));
   diffuseColor.rgb=pigment*(0.7+0.5*fibres)+vec3(0.13,0.085,0.035)*collarette*crypt;
  `,
			);
	};
	material.customProgramCacheKey = () => "assembly-iris-v1";
	return { material, pupil };
}

// Closed annular wall joins both corneal surfaces at the limbus and continues
// around the ciliary body. Its posterior edge is a truncation of this segment.
export function createAssemblySclera() {
	const r = LIMBUS_RADIUS;
	const front = OUTER_LIMBUS_Z;
	const back = INNER_LIMBUS_Z;
	const profile = [
		...Array.from({ length: 49 }, (_, i) => {
			const z = front + ((ORA_Z - front) * i) / 48;
			return [scleralWallRadius(z, true), z];
		}),
		...CILIARY_OUTER_PROFILE.toReversed(),
		...Array.from({ length: 9 }, (_, i) => {
			const z = 1.65 + ((back - 1.65) * (i + 1)) / 9;
			return [scleralWallRadius(z), z];
		}),
		[r, front],
	].map(([radius, z]) => new THREE.Vector2(radius, z));
	const geometry = new THREE.LatheGeometry(profile, 96);
	geometry.rotateX(Math.PI / 2);
	return geometry;
}

// Fill the exposed wall thickness on the same y=0 section as the other parts.
export function createWallSection(
	geometry: THREE.LatheGeometry,
	material: THREE.Material,
) {
	const group = new THREE.Group();
	for (const side of [-1, 1]) {
		const section = new THREE.ShapeGeometry(
			new THREE.Shape(geometry.parameters.points),
		);
		const positions = section.getAttribute("position");
		for (let i = 0; i < positions.count; i++) {
			positions.setXYZ(i, side * positions.getX(i), 0, positions.getY(i));
		}
		// (x, y, 0) -> (side * x, 0, y) has det = -side, so side === 1 flips the
		// +z shape normal to -y. Reversing side === 1 makes both caps face +y.
		const index = section.getIndex();
		if (side === 1 && index) {
			for (let i = 0; i < index.count; i += 3) {
				const b = index.getX(i + 1);
				index.setX(i + 1, index.getX(i + 2));
				index.setX(i + 2, b);
			}
			index.needsUpdate = true;
		}
		section.computeVertexNormals();
		group.add(new THREE.Mesh(section, material));
	}
	return group;
}
