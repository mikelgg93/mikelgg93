import * as THREE from "three";
import {
	assemblyIrisMaterial,
	createAssemblyCornea,
	createAssemblyIris,
	updateAssemblyIris,
} from "../lens/anteriorEyeGeometry";
import { scleralWallRadius } from "../lens/anteriorSegmentProfile";
import { createPosteriorEye } from "../retina/posteriorEye";
import { CUP_CENTRE_Z } from "../retina/retinaModel";
import {
	highlightedMuscles,
	type MuscleId,
	type MuscleSelection,
	muscles,
} from "./motilityModel";
import { anatomy, musclePath } from "./orbitalMechanics";

const centre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);

export function createMotilityEye() {
	const group = new THREE.Group();
	const posterior = createPosteriorEye();
	// The orbital nerve segment would need its own deforming path; it is not
	// part of the rigid globe in this motility lesson.
	// Do not illuminate retinal vessels through the pupil in this exterior view.
	posterior.update(false, { choroid: true, sclera: true, nerve: false }, false);
	group.add(posterior.group);
	// External-view lighting approximation: the enclosed fundus is unilluminated.
	const retina = posterior.group.getObjectByName("retina")!;
	for (const mesh of retina.children as THREE.Mesh[])
		(mesh.material as THREE.MeshStandardMaterial).color.setRGB(
			0.015,
			0.015,
			0.015,
		);
	const iris = assemblyIrisMaterial();
	const irisGeometry = createAssemblyIris();
	group.add(new THREE.Mesh(irisGeometry, iris.material));
	let lastPupilMm = 4;
	group.userData.setPupil = (diameterMm: number) => {
		const clamped = THREE.MathUtils.clamp(diameterMm, 2, 8);
		if (Math.abs(clamped - lastPupilMm) < 0.02) return;
		lastPupilMm = clamped;
		updateAssemblyIris(irisGeometry, clamped);
		iris.pupil.value = clamped / 2;
	};
	group.add(
		new THREE.Mesh(
			createAssemblyCornea(),
			new THREE.MeshPhysicalMaterial({
				color: 0xd8eeea,
				transparent: true,
				opacity: 0.055,
				roughness: 0.06,
				clearcoat: 1,
				depthWrite: false,
				side: THREE.DoubleSide,
			}),
		),
	);
	// Rotate the shared anatomical eye about the chosen globe centre, not the lens.
	group.position.z = -CUP_CENTRE_Z;
	return group;
}

export const MUSCLE_SEGMENTS = 56;
export const MUSCLE_SECTORS = 32;
const rows = MUSCLE_SEGMENTS + 1,
	columns = MUSCLE_SECTORS + 1;
const capStart = rows * columns;
export const TROCHLEA = anatomy.SO.guide.clone().add(centre);
const inferiorOrigin = anatomy.IO.origin.clone().add(centre);

// Appearance dimensions in mm. These distinct profiles are not patient measurements.
const profiles: Record<
	MuscleId,
	{ width: number; thickness: number; fan: number }
> = {
	MR: { width: 3.7, thickness: 1.4, fan: 4.1 },
	LR: { width: 3.9, thickness: 1.3, fan: 4.3 },
	SR: { width: 3.6, thickness: 1.2, fan: 3.9 },
	IR: { width: 3.7, thickness: 1.35, fan: 4.1 },
	SO: { width: 2.0, thickness: 0.95, fan: 3.5 },
	IO: { width: 2.6, thickness: 1.0, fan: 2.8 },
};

const smooth = (x: number) => {
	const t = THREE.MathUtils.clamp(x, 0, 1);
	return t * t * (3 - 2 * t);
};

function muscleProfile(
	id: MuscleId,
	t: number,
	length: number,
	out: { width: number; thickness: number; tendon: number },
) {
	const p = profiles[id];
	const tendonStart = 1 - anatomy[id].tendonLength / length;
	const f = smooth((t - tendonStart) / Math.max(0.01, 1 - tendonStart));
	const belly =
		Math.sin(Math.PI * THREE.MathUtils.clamp(t / (tendonStart + 0.14), 0, 1)) **
		0.72;
	let width = 0.72 + (p.width - 0.72) * belly;
	let thickness = 0.34 + (p.thickness - 0.34) * belly;
	if (id === "SO") {
		const taper = smooth((t - tendonStart + 0.1) / 0.12);
		width = THREE.MathUtils.lerp(width, 0.58, taper);
		thickness = THREE.MathUtils.lerp(thickness, 0.22, taper);
		const reflection = anatomy.SO.origin.distanceTo(anatomy.SO.guide) / length;
		if (t >= reflection) {
			const post = smooth((t - reflection) / Math.max(0.01, 1 - reflection));
			width = 0.58 + (p.fan - 0.58) * post;
			thickness = THREE.MathUtils.lerp(0.22, 0.11, post);
		}
	} else if (t >= tendonStart) {
		const startBelly =
			Math.sin((Math.PI * tendonStart) / (tendonStart + 0.14)) ** 0.72;
		width = THREE.MathUtils.lerp(
			0.72 + (p.width - 0.72) * startBelly,
			p.fan,
			f,
		);
		thickness = THREE.MathUtils.lerp(
			0.34 + (p.thickness - 0.34) * startBelly,
			0.11,
			f,
		);
	}
	out.width = width;
	out.thickness = thickness;
	out.tendon = smooth((t - tendonStart + 0.04) / 0.1);
}

export function insertion(id: MuscleId) {
	return anatomy[id].insertion.clone().add(centre);
}

function geometry() {
	const g = new THREE.BufferGeometry();
	g.setAttribute(
		"position",
		new THREE.BufferAttribute(new Float32Array((capStart + 2) * 3), 3),
	);
	g.setAttribute(
		"color",
		new THREE.BufferAttribute(new Float32Array((capStart + 2) * 3), 3),
	);
	g.setAttribute(
		"aTendon",
		new THREE.BufferAttribute(new Float32Array(capStart + 2), 1),
	);
	const uv = new Float32Array((capStart + 2) * 2);
	for (let i = 0; i < rows; i++)
		for (let j = 0; j < columns; j++) {
			const k = (i * columns + j) * 2;
			uv[k] = j / MUSCLE_SECTORS;
			uv[k + 1] = i / MUSCLE_SEGMENTS;
		}
	uv[capStart * 2] = 0.5;
	uv[capStart * 2 + 1] = 0;
	uv[(capStart + 1) * 2] = 0.5;
	uv[(capStart + 1) * 2 + 1] = 1;
	g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
	const index: number[] = [];
	for (let i = 0; i < MUSCLE_SEGMENTS; i++)
		for (let j = 0; j < MUSCLE_SECTORS; j++) {
			const a = i * columns + j,
				b = a + columns;
			index.push(a, a + 1, b, b, a + 1, b + 1);
		}
	for (let j = 0; j < MUSCLE_SECTORS; j++) {
		index.push(capStart, j + 1, j);
		const a = MUSCLE_SEGMENTS * columns + j;
		index.push(capStart + 1, a, a + 1);
	}
	g.setIndex(index);
	return g;
}

function tissueMaterial() {
	const m = new THREE.MeshStandardMaterial({
		vertexColors: true,
		roughness: 0.6,
		metalness: 0,
		envMapIntensity: 0.45,
	});
	m.onBeforeCompile = (shader) => {
		shader.vertexShader =
			`attribute float aTendon;\nvarying vec2 muscleUv;\nvarying float vTendon;\n${shader.vertexShader}`.replace(
				"#include <begin_vertex>",
				"muscleUv = uv;\nvTendon = aTendon;\n#include <begin_vertex>",
			);
		shader.fragmentShader =
			`varying vec2 muscleUv;\nvarying float vTendon;\n${shader.fragmentShader}`
				.replace(
					"#include <color_fragment>",
					`#include <color_fragment>
		float fw = max(fwidth(muscleUv.x), 1e-4);
		float aaMacro = 1.0 - smoothstep(0.012, 0.06, fw);
		float aaFine = 1.0 - smoothstep(0.004, 0.025, fw);
		float warp = 0.35 * sin(muscleUv.y * 14.0 + muscleUv.x * 12.566);
		float macroBundle = sin(muscleUv.x * 150.8 + warp) * aaMacro;
		float fineFibre = sin(muscleUv.x * 377.0 + warp * 1.4) * aaFine;
		float striation = mix(0.65 * macroBundle + 0.35 * fineFibre, 0.5 * fineFibre, vTendon);
		float aponeurosis = smoothstep(0.35, 0.85, vTendon) * 0.04 * (0.5 + 0.5 * macroBundle);
		diffuseColor.rgb *= 1.0 + mix(0.065, 0.028, vTendon) * striation + aponeurosis;
		// Subtle darker perimysium clefts along muscle belly.
		float cleft = smoothstep(0.65, 1.0, abs(sin(muscleUv.x * 50.26 + warp * 0.5))) * aaMacro * (1.0 - vTendon);
		diffuseColor.rgb *= 1.0 - 0.08 * cleft;`,
				)
				.replace(
					"#include <roughnessmap_fragment>",
					`#include <roughnessmap_fragment>
		// Moist epimysium on the fleshy belly; glossy fibrous collagen sheen on the tendon.
		float aaR = 1.0 - smoothstep(0.012, 0.06, max(fwidth(muscleUv.x), 1e-4));
		roughnessFactor = mix(0.58, 0.33, vTendon) - 0.04 * sin(muscleUv.x * 150.8) * aaR;
		roughnessFactor = clamp(roughnessFactor, 0.25, 0.85);`,
				)
				.replace(
					"#include <normal_fragment_maps>",
					`#include <normal_fragment_maps>
		float fwN = max(fwidth(muscleUv.x), 1e-4);
		float aaN = 1.0 - smoothstep(0.01, 0.05, fwN);
		float h = (0.7 * sin(muscleUv.x * 150.8) + 0.3 * sin(muscleUv.x * 377.0)) * mix(0.045, 0.018, vTendon) * aaN;
		vec3 dPosX = dFdx(vViewPosition);
		vec3 dPosY = dFdy(vViewPosition);
		vec3 r1 = cross(dPosY, normal);
		vec3 r2 = cross(normal, dPosX);
		float det = dot(dPosX, r1);
		if (abs(det) > 1e-8) {
			vec3 surfGrad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
			normal = normalize(abs(det) * normal - surfGrad);
		}`,
				)
				.replace(
					"#include <opaque_fragment>",
					`// Warm rim scatter on fleshy muscle belly (pre-tonemap linear space).
		vec3 viewDir = normalize(vViewPosition);
		float rim = pow(1.0 - clamp(abs(dot(normal, viewDir)), 0.0, 1.0), 2.4);
		outgoingLight += vec3(0.085, 0.024, 0.021) * rim * (1.0 - vTendon);
		#include <opaque_fragment>`,
				);
	};
	m.customProgramCacheKey = () => "extraocular-tissue-v4";
	return m;
}

function createAnnulusOfZinn() {
	// Tapered fibrous tendinous collar at the orbital apex (no colour attribute
	// so tests find exactly the 6 muscle bodies).
	const profile = [
		new THREE.Vector2(2.35, -1.3),
		new THREE.Vector2(2.65, -0.7),
		new THREE.Vector2(2.9, 0.2),
		new THREE.Vector2(2.72, 0.95),
		new THREE.Vector2(2.25, 1.15),
		new THREE.Vector2(2.05, 0.6),
		new THREE.Vector2(2.1, -0.8),
		new THREE.Vector2(2.35, -1.3),
	];
	const geom = new THREE.LatheGeometry(profile, 36);
	// Orient lathe Y axis along the orbital apex axis.
	geom.rotateX(Math.PI / 2);
	const mat = new THREE.MeshStandardMaterial({
		color: 0xd0c4ae,
		roughness: 0.72,
		metalness: 0,
		envMapIntensity: 0.35,
	});
	const mesh = new THREE.Mesh(geom, mat);
	mesh.name = "annulus-of-zinn";
	mesh.position.set(15.5, 0.6, -31.7).add(centre);
	mesh.quaternion.setFromUnitVectors(
		new THREE.Vector3(0, 0, 1),
		new THREE.Vector3(-15.5, -0.6, 31.7).normalize(),
	);
	return mesh;
}

function createTrochleaSling() {
	// Align the trochlea loop dynamically to the SO reflection plane so the SO
	// tendon threads cleanly through the fibrocartilage pulley lumen.
	const inDir = anatomy.SO.origin.clone().sub(anatomy.SO.guide).normalize();
	const outDir = anatomy.SO.insertion.clone().sub(anatomy.SO.guide).normalize();
	const bisector = inDir.clone().add(outDir).normalize();
	const planeNormal = new THREE.Vector3()
		.crossVectors(inDir, outDir)
		.normalize();
	const tangent = new THREE.Vector3()
		.crossVectors(planeNormal, bisector)
		.normalize();

	// Closed fibrocartilage loop encircling the SO reflection point.
	const loopPts: THREE.Vector3[] = [];
	const steps = 28;
	const rx = 0.9,
		ry = 1.15;
	for (let i = 0; i < steps; i++) {
		const a = (i / steps) * Math.PI * 2;
		const pt = TROCHLEA.clone()
			.addScaledVector(planeNormal, Math.cos(a) * rx)
			.addScaledVector(bisector, Math.sin(a) * ry + 0.25)
			.addScaledVector(tangent, Math.sin(a * 2) * 0.08);
		loopPts.push(pt);
	}
	const curve = new THREE.CatmullRomCurve3(loopPts, true);
	const geom = new THREE.TubeGeometry(curve, 36, 0.24, 12, true);
	const mat = new THREE.MeshStandardMaterial({
		color: 0xdccdb7,
		roughness: 0.58,
		metalness: 0,
		envMapIntensity: 0.4,
	});
	const mesh = new THREE.Mesh(geom, mat);
	mesh.name = "trochlea";
	return mesh;
}

function createOrbitalFloorAnchor() {
	// Contoured periosteal origin pad on the anterior medial orbital floor.
	const geom = new THREE.SphereGeometry(1.55, 24, 14);
	geom.scale(1.2, 0.34, 1.0);
	const mat = new THREE.MeshStandardMaterial({
		color: 0xc9bea9,
		roughness: 0.82,
		metalness: 0,
		envMapIntensity: 0.3,
	});
	const mesh = new THREE.Mesh(geom, mat);
	mesh.name = "inferior-oblique-origin";
	mesh.position.copy(inferiorOrigin).y -= 0.38;
	return mesh;
}

export function createExtraocularMuscles() {
	const group = new THREE.Group();
	group.add(createAnnulusOfZinn());
	group.add(createOrbitalFloorAnchor());
	group.add(createTrochleaSling());

	const parts = muscles.map((m) => {
		const mesh = new THREE.Mesh(geometry(), tissueMaterial());
		mesh.name = `muscle-${m.id}`;
		mesh.frustumCulled = false;
		group.add(mesh);
		return { id: m.id, mesh };
	});

	const inverse = new THREE.Quaternion(),
		local = new THREE.Vector3(),
		out = new THREE.Vector3(),
		widthAxis = new THREE.Vector3(),
		tangent = new THREE.Vector3(),
		previousWidth = new THREE.Vector3(),
		vertex = new THREE.Vector3(),
		filletA = new THREE.Vector3(),
		filletB = new THREE.Vector3(),
		filletMid = new THREE.Vector3(),
		segIn = new THREE.Vector3(),
		segOut = new THREE.Vector3();

	const points = Array.from({ length: rows }, () => new THREE.Vector3());
	const rowProfiles = Array.from({ length: rows }, () => ({
		width: 0,
		thickness: 0,
		tendon: 0,
	}));
	// Preallocated polyline buffer (up to 40 smoothed control points).
	const smoothPts = Array.from({ length: 48 }, () => new THREE.Vector3());
	const cumLen = new Float64Array(48);

	const belly = new THREE.Color("#9e443f"),
		tendonColour = new THREE.Color("#e3d8c4"),
		highlightColour = new THREE.Color("#c25c4b"),
		colour = new THREE.Color();

	function wallRadius(z: number) {
		return z < CUP_CENTRE_Z
			? Math.sqrt(Math.max(0, 12.2 ** 2 - (z - CUP_CENTRE_Z) ** 2))
			: scleralWallRadius(z, true);
	}

	function clear(point: THREE.Vector3, q: THREE.Quaternion, margin: number) {
		local.copy(point).sub(centre).applyQuaternion(inverse).add(centre);
		if (local.z > -19.8 && local.z < 2) {
			const r = Math.hypot(local.x, local.y),
				wall = wallRadius(local.z);
			if (r > 1e-6 && r < wall + margin) {
				local.x *= (wall + margin) / r;
				local.y *= (wall + margin) / r;
				point.copy(local).sub(centre).applyQuaternion(q).add(centre);
			}
		}
	}

	function buildSmoothedPolyline(
		rawPts: THREE.Vector3[],
		id: MuscleId,
	): number {
		// Replace the sharp C0 corner at rawPts[1] (the pulley / trochlea) with a
		// smooth 5-point quadratic Bezier fillet so muscle tubes never kink.
		let count = 0;
		const push = (v: THREE.Vector3) => {
			if (count >= smoothPts.length) return;
			if (count === 0 || smoothPts[count - 1]!.distanceToSquared(v) > 1e-10) {
				smoothPts[count++]!.copy(v);
			}
		};
		push(rawPts[0]!);
		if (rawPts.length >= 3) {
			const p0 = rawPts[0]!,
				p1 = rawPts[1]!,
				p2 = rawPts[2]!;
			const dIn = p0.distanceTo(p1);
			const dOut = p1.distanceTo(p2);
			const maxR = id === "SO" ? 1.15 : 2.8;
			const r = Math.min(maxR, dIn * 0.35, dOut * 0.35);
			if (r > 0.05) {
				segIn.copy(p0).sub(p1).normalize();
				segOut.copy(p2).sub(p1).normalize();
				filletA.copy(p1).addScaledVector(segIn, r);
				filletB.copy(p1).addScaledVector(segOut, r);
				const filletSteps = 5;
				for (let s = 0; s <= filletSteps; s++) {
					const u = s / filletSteps;
					const om = 1 - u;
					filletMid
						.set(0, 0, 0)
						.addScaledVector(filletA, om * om)
						.addScaledVector(p1, 2 * om * u)
						.addScaledVector(filletB, u * u);
					push(filletMid);
				}
			} else {
				push(p1);
			}
			for (let k = 2; k < rawPts.length; k++) push(rawPts[k]!);
		} else {
			for (let k = 1; k < rawPts.length; k++) push(rawPts[k]!);
		}
		return count;
	}

	function update(q: THREE.Quaternion, selected: MuscleSelection) {
		inverse.copy(q).invert();
		const highlighted = new Set(highlightedMuscles(selected));
		for (const part of parts) {
			const id = part.id,
				end = insertion(id).sub(centre).applyQuaternion(q).add(centre);
			const mechanical = musclePath(id, q);
			for (const pt of mechanical.points) pt.add(centre);

			const nCtrl = buildSmoothedPolyline(mechanical.points, id);
			cumLen[0] = 0;
			for (let k = 1; k < nCtrl; k++) {
				cumLen[k] =
					cumLen[k - 1]! + smoothPts[k]!.distanceTo(smoothPts[k - 1]!);
			}
			const totalLen = Math.max(1e-6, cumLen[nCtrl - 1]!);

			let segIdx = 0;
			for (let i = 0; i < rows; i++) {
				const t = i / MUSCLE_SEGMENTS;
				const targetD = t * totalLen;
				while (segIdx < nCtrl - 2 && cumLen[segIdx + 1]! < targetD) segIdx++;
				const d0 = cumLen[segIdx]!,
					d1 = cumLen[segIdx + 1]!;
				const frac = d1 > d0 ? (targetD - d0) / (d1 - d0) : 0;
				points[i]!.lerpVectors(
					smoothPts[segIdx]!,
					smoothPts[segIdx + 1]!,
					frac,
				);

				muscleProfile(id, t, mechanical.length, rowProfiles[i]!);
				if (i > 0 && i < MUSCLE_SEGMENTS)
					clear(points[i]!, q, rowProfiles[i]!.thickness + 0.08);
			}

			const p = part.mesh.geometry.getAttribute("position"),
				c = part.mesh.geometry.getAttribute("color"),
				aTendon = part.mesh.geometry.getAttribute("aTendon");

			for (let i = 0; i < rows; i++) {
				const t = i / MUSCLE_SEGMENTS,
					shape = rowProfiles[i]!,
					point = points[i]!;
				tangent
					.copy(points[Math.min(i + 1, MUSCLE_SEGMENTS)]!)
					.sub(points[Math.max(i - 1, 0)]!)
					.normalize();
				out.copy(point).sub(centre);
				out.addScaledVector(tangent, -out.dot(tangent));
				if (out.lengthSq() < 1e-8) {
					out.set(1, 0, 0).addScaledVector(tangent, -out.dot(tangent));
				}
				out.normalize();
				widthAxis.crossVectors(out, tangent).normalize();
				if (i > 0 && widthAxis.dot(previousWidth) < 0) {
					widthAxis.negate();
					out.negate();
				}
				previousWidth.copy(widthAxis);
				colour
					.copy(
						selected !== "all" && highlighted.has(id) ? highlightColour : belly,
					)
					.lerp(tendonColour, shape.tendon);
				const outward = out.dot(vertex.copy(point).sub(centre)) >= 0 ? 1 : -1;
				// Smooth conformance blend over the distal tendon fan so there is no
				// abrupt step or scleral z-fighting at the lateral edges.
				const conformWeight = smooth((t - 0.8) / 0.16);
				for (let j = 0; j < columns; j++) {
					const a = (j / MUSCLE_SECTORS) * Math.PI * 2;
					vertex
						.copy(point)
						.addScaledVector(widthAxis, Math.cos(a) * shape.width)
						.addScaledVector(out, Math.sin(a) * shape.thickness);
					if (conformWeight > 1e-4) {
						local.copy(vertex).sub(centre).applyQuaternion(inverse).add(centre);
						if (local.z > -19.8 && local.z < 2) {
							const r = Math.hypot(local.x, local.y),
								wall = wallRadius(local.z);
							if (r > 1e-6) {
								const desiredR =
									wall +
									0.055 +
									Math.max(0, outward * Math.sin(a)) * shape.thickness * 1.4;
								const blendedR = THREE.MathUtils.lerp(
									r,
									desiredR,
									conformWeight,
								);
								local.x *= blendedR / r;
								local.y *= blendedR / r;
								vertex.copy(local).sub(centre).applyQuaternion(q).add(centre);
							}
						}
					}
					const k = i * columns + j;
					p.setXYZ(k, vertex.x, vertex.y, vertex.z);
					c.setXYZ(k, colour.r, colour.g, colour.b);
					aTendon.setX(k, shape.tendon);
				}
			}
			p.setXYZ(capStart, points[0]!.x, points[0]!.y, points[0]!.z);
			p.setXYZ(capStart + 1, end.x, end.y, end.z);
			c.setXYZ(capStart, belly.r, belly.g, belly.b);
			c.setXYZ(capStart + 1, tendonColour.r, tendonColour.g, tendonColour.b);
			aTendon.setX(capStart, 0);
			aTendon.setX(capStart + 1, 1);
			p.needsUpdate = true;
			c.needsUpdate = true;
			aTendon.needsUpdate = true;
			part.mesh.geometry.computeVertexNormals();
			const normals = part.mesh.geometry.getAttribute("normal");
			for (let i = 0; i < rows; i++) {
				const a = i * columns,
					b = a + MUSCLE_SECTORS;
				local.fromBufferAttribute(normals, a);
				vertex.fromBufferAttribute(normals, b);
				local.add(vertex).normalize();
				normals.setXYZ(a, local.x, local.y, local.z);
				normals.setXYZ(b, local.x, local.y, local.z);
			}
			normals.needsUpdate = true;
			const faded = !highlighted.has(id),
				material = part.mesh.material;
			if (material.transparent !== faded) {
				material.transparent = faded;
				material.needsUpdate = true;
			}
			material.depthWrite = !faded;
			material.opacity = faded ? 0.14 : 1;
		}
	}

	update(new THREE.Quaternion(), "all");
	return { group, update };
}
