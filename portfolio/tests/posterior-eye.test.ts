import { expect, test } from "bun:test";
import * as THREE from "three";
import { disposeThree } from "../src/components/eye/disposeThree";
import {
	createAssemblyCornea,
	createAssemblySclera,
	createWallSection,
} from "../src/components/eye/lens/anteriorEyeGeometry";
import {
	ciliaryInnerRadius,
	ciliaryWallRadius,
	scleralWallRadius,
} from "../src/components/eye/lens/anteriorSegmentProfile";
import { createRoundedLensGeometry } from "../src/components/eye/lens/lensConstruction";
import { lensShape } from "../src/components/eye/lens/lensModel";
import {
	anteriorCoatRadius,
	innerScleralRadius,
	ORA_Z,
} from "../src/components/eye/retina/globeProfile";
import {
	createPosteriorEye,
	eyeCoats,
} from "../src/components/eye/retina/posteriorEye";
import {
	biometry,
	CANAL_ANGLE,
	DISC_ANGLE,
	innerRetinalRadius,
	opticDiscDepth,
	PIT_DEPTH,
	RetinalVesselCurve,
	retinalPoint,
	vesselPaths,
	vesselTaper,
} from "../src/components/eye/retina/retinaAnatomy";
import { CUP_CENTRE_Z } from "../src/components/eye/retina/retinaModel";

test("posterior coats enclose the retina in order while leaving a real scleral canal", () => {
	const eye = createPosteriorEye();
	eye.update(false);
	eye.group.updateMatrixWorld(true);
	const centre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
	const whole = (name: string) =>
		eye.group.getObjectByName(name)!.children[0] as THREE.Mesh;
	const axis = new THREE.Vector3(
		Math.sin(DISC_ANGLE),
		0,
		-Math.cos(DISC_ANGLE),
	);
	const canal = new THREE.Raycaster(centre, axis);
	for (const coat of eyeCoats)
		expect(canal.intersectObject(whole(coat.key))).toHaveLength(0);
	const disc = eye.group.getObjectByName("optic-disc") as THREE.Mesh;
	const hits = canal.intersectObjects([disc, whole("optic-nerve")], false);
	expect(hits.length).toBeGreaterThan(0);
	expect(hits[0]!.object).toBe(disc);
	const pole = new THREE.Raycaster(centre, new THREE.Vector3(0, 0, -1));
	let previous = 0;
	for (const coat of eyeCoats) {
		const mesh = whole(coat.key);
		(mesh.material as THREE.MeshPhongMaterial).side = THREE.DoubleSide;
		const hits = pole.intersectObject(mesh);
		expect(hits.length).toBeGreaterThanOrEqual(2);
		expect(hits[0]!.distance).toBeCloseTo(
			coat.inner + (coat.key === "retina" ? PIT_DEPTH : 0),
			1,
		);
		expect(hits.at(-1)!.distance).toBeCloseTo(coat.outer, 1);
		expect(hits[0]!.distance).toBeGreaterThanOrEqual(previous - 0.02);
		previous = hits.at(-1)!.distance;
	}
	disposeThree(eye.group);
});

test("closed and sectioned anatomy reuse finite geometry and dispose hidden views", () => {
	const eye = createPosteriorEye();
	const geometries = new Set<THREE.BufferGeometry>();
	let disposals = 0;
	eye.group.traverse((o) => {
		if (!(o instanceof THREE.Mesh)) return;
		geometries.add(o.geometry);
		o.geometry.addEventListener("dispose", () => disposals++);
		for (const name of o.name === "vessel-stroke"
			? ["position", "instanceStart", "instanceEnd"]
			: ["position", "normal"]) {
			const attribute = o.geometry.getAttribute(name);
			const array =
				attribute instanceof THREE.InterleavedBufferAttribute
					? attribute.data.array
					: attribute.array;
			expect([...array].every(Number.isFinite)).toBe(true);
		}
		const p = o.geometry.getAttribute("position");
		expect(
			[...o.geometry.index!.array].every((i) => i >= 0 && i < p.count),
		).toBe(true);
	});
	for (const section of [true, false, true]) {
		eye.update(section, { choroid: false, sclera: false, nerve: false });
		expect(eye.group.getObjectByName("retina")!.visible).toBe(true);
		for (const name of ["choroid", "sclera", "optic-nerve", "nerve-sheath"])
			expect(eye.group.getObjectByName(name)!.visible).toBe(false);
		eye.update(section);
		for (const node of eye.group.children.filter(
			(node) =>
				!["retinal-vessels", "superficial-ocular-vessels"].includes(node.name),
		)) {
			expect(node.visible).toBe(true);
			expect(node.children[0]!.visible).toBe(!section);
			expect(node.children[1]!.visible).toBe(section);
			for (const mesh of node.children as THREE.Mesh[])
				expect(geometries.has(mesh.geometry)).toBe(true);
			const p = (node.children[1] as THREE.Mesh).geometry.getAttribute(
				"position",
			);
			for (let i = 0; i < p.count; i++)
				expect(p.getY(i)).toBeLessThanOrEqual(1e-6);
		}
	}
	disposeThree(eye.group);
	expect(disposals).toBe(geometries.size);
});

test("inner and outer walls have opposite outward normals and the cut faces face the removed half", () => {
	const eye = createPosteriorEye();
	const centre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
	for (const coat of eyeCoats) {
		const node = eye.group.getObjectByName(coat.key)!;
		for (const [half, mesh] of (node.children as THREE.Mesh[]).entries()) {
			const p = mesh.geometry.getAttribute("position"),
				n = mesh.geometry.getAttribute("normal");
			const rows = 96,
				sectors = half ? 64 : 128;
			const count = (rows + 1) * (half ? sectors + 1 : sectors);
			for (let side = 0; side < 2; side++) {
				let total = 0,
					countNormals = 0;
				for (let i = side * count; i < (side + 1) * count; i++) {
					const radial = new THREE.Vector3()
						.fromBufferAttribute(p, i)
						.sub(centre);
					if (radial.z > -0.1) continue; // exclude the anteriorly deformed join
					total += radial
						.normalize()
						.dot(new THREE.Vector3().fromBufferAttribute(n, i));
					countNormals++;
				}
				expect((total / countNormals) * (side ? 1 : -1)).toBeGreaterThan(0.99);
			}
			if (half)
				for (let i = p.count - 4 * (rows + 1); i < p.count; i++)
					expect(n.getY(i)).toBeGreaterThan(0.99);
		}
	}
	disposeThree(eye.group);
});

test("the optic nerve fits the shared canal, including the scleral exit ring", () => {
	const eye = createPosteriorEye();
	const axis = new THREE.Vector3(
		Math.sin(DISC_ANGLE),
		0,
		-Math.cos(DISC_ANGLE),
	);
	const centre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
	const exit = eyeCoats[2].outer * Math.cos(CANAL_ANGLE);
	let canalVertices = 0,
		exitVertices = 0;
	for (const child of eye.group.getObjectByName("optic-nerve")!
		.children as THREE.Mesh[]) {
		const p = child.geometry.getAttribute("position");
		for (let i = 0; i < p.count; i++) {
			const v = new THREE.Vector3().fromBufferAttribute(p, i).sub(centre),
				distance = v.dot(axis);
			if (distance > exit + 2e-6) continue;
			const radius = Math.sqrt(Math.max(0, v.lengthSq() - distance * distance));
			expect(radius - distance * Math.tan(CANAL_ANGLE)).toBeLessThan(2e-6);
			canalVertices++;
			if (Math.abs(distance - exit) < 2e-6) exitVertices++;
		}
	}
	expect(canalVertices).toBeGreaterThan(1000);
	expect(exitVertices).toBeGreaterThan(100);
	disposeThree(eye.group);
});

test("displayed biometry matches mesh endpoints, and the real pit leaves a positive retinal wall", () => {
	const cornea = createAssemblyCornea(),
		lens = createRoundedLensGeometry();
	lens.scale(1, 1, lensShape(0).thickness / 2);
	const p = cornea.getAttribute("position"),
		poles: number[] = [];
	for (let i = 0; i < p.count; i++)
		if (Math.hypot(p.getX(i), p.getY(i)) < 1e-5) poles.push(p.getZ(i));
	lens.computeBoundingBox();
	const front = Math.max(...poles),
		back = Math.min(...poles),
		box = lens.boundingBox!;
	expect(front - back).toBeCloseTo(biometry.cct, 5);
	expect(back - box.max.z).toBeCloseTo(biometry.acd, 5);
	expect(box.max.z - box.min.z).toBeCloseTo(biometry.lt, 5);
	const eye = createPosteriorEye();
	eye.update(false);
	eye.group.updateMatrixWorld(true);
	const retina = eye.group.getObjectByName("retina")!.children[0] as THREE.Mesh;
	(retina.material as THREE.MeshPhongMaterial).side = THREE.DoubleSide;
	const hits = new THREE.Raycaster(
		new THREE.Vector3(0, 0, CUP_CENTRE_Z),
		new THREE.Vector3(0, 0, -1),
	).intersectObject(retina);
	expect(front - hits.at(-1)!.point.z).toBeCloseTo(biometry.axl, 2);
	expect(Math.abs(hits[0]!.point.z - retinalPoint(0, 0).z)).toBeLessThan(0.015);
	expect(hits.at(-1)!.distance - hits[0]!.distance).toBeGreaterThan(0.19);
	cornea.dispose();
	lens.dispose();
	disposeThree(eye.group);
});

test("major vessel curves follow the pit-bearing surface and avoid the central avascular region", () => {
	const cupCentre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
	for (const path of vesselPaths()) {
		const curve = new RetinalVesselCurve(path.points, path.radius + 0.008);
		const surfaceCurve = new RetinalVesselCurve(path.points, 0);
		for (let i = 0; i <= 100; i++) {
			const p = curve.getPoint(i / 100),
				surface = surfaceCurve.getPoint(i / 100);
			expect(p.toArray().every(Number.isFinite)).toBe(true);
			expect(p.distanceTo(surface)).toBeCloseTo(path.radius + 0.008, 10);
			expect(p.distanceTo(cupCentre)).toBeLessThan(
				surface.distanceTo(cupCentre),
			);
			expect(Math.hypot(p.x, p.y) - path.radius).toBeGreaterThan(0.65);
		}
	}
});

test("the external globe envelope stays proportionate without changing axial biometry", () => {
	const eye = createPosteriorEye();
	eye.update(false);
	const box = new THREE.Box3().setFromObject(
		eye.group.getObjectByName("sclera")!,
	);
	const size = box.getSize(new THREE.Vector3());
	expect(size.x).toBeCloseTo(24.4, 1);
	expect(size.y).toBeCloseTo(24.4, 1);
	expect(5.6 - box.min.z).toBeCloseTo(25.4, 1);
	expect(biometry.axl).toBeCloseTo(24.3, 10);
	// Compare like endpoints: external width against external apex-to-sclera length.
	expect(size.x / (5.6 - box.min.z)).toBeGreaterThan(0.95);
	expect(size.x / (5.6 - box.min.z)).toBeLessThan(0.98);
	disposeThree(eye.group);
});

test("anterior sclera meets the shared ciliary attachment and coats remain contiguous", () => {
	const eye = createPosteriorEye();
	eye.update(false);
	const radialHits = (name: string, z: number) => {
		const mesh = eye.group.getObjectByName(name)!.children[0] as THREE.Mesh;
		(mesh.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
		return new THREE.Raycaster(
			new THREE.Vector3(0, 0, z),
			new THREE.Vector3(1, 0, 0),
		)
			.intersectObject(mesh)
			.map((h) => h.distance)
			.sort((a, b) => a - b);
	};
	for (const z of [-3.7, -3, -2, -1, 0, 1, 1.6]) {
		const hits = radialHits("sclera", z);
		expect(hits.length).toBeGreaterThan(0);
		expect(Math.abs(hits[0]! - ciliaryWallRadius(z))).toBeLessThan(0.025);
	}
	for (const z of [-7, -6, -5, -4]) {
		const retina = radialHits("retina", z),
			choroid = radialHits("choroid", z),
			sclera = radialHits("sclera", z);
		expect(Math.abs(retina.at(-1)! - choroid[0]!)).toBeLessThan(0.025);
		expect(Math.abs(choroid.at(-1)! - sclera[0]!)).toBeLessThan(0.025);
	}
	disposeThree(eye.group);
});

test("daughter vessel calibre derives from the local parent and branches meet its route", () => {
	const paths = vesselPaths();
	for (const branch of paths.filter((p) => p.parent !== undefined)) {
		const parent = paths[branch.parent!]!,
			curve = new RetinalVesselCurve(parent.points, 0);
		const joint = curve.getPointAt(branch.parentFraction!);
		expect(
			joint.distanceTo(retinalPoint(branch.points[0]!.x, branch.points[0]!.y)),
		).toBeLessThan(0.01);
		expect(branch.radius).toBeLessThan(
			parent.radius * vesselTaper(branch.parentFraction!),
		);
		expect(branch.radius).toBeGreaterThan(0);
	}
});

test("surface lesson omits hidden coat and cutaway allocations", () => {
	const eye = createPosteriorEye({ lesson: true });
	eye.update(false, { choroid: false, sclera: false, nerve: true });
	expect(eye.group.getObjectByName("sclera")).toBeUndefined();
	expect(eye.group.getObjectByName("retina")!.children.length).toBe(1);
	expect(eye.group.getObjectByName("optic-disc")).toBeDefined();
	disposeThree(eye.group);
});

test("outer globe has a smooth convex anterior silhouette without a pinched shoulder", () => {
	const eye = createPosteriorEye();
	const sclera = eye.group.getObjectByName("sclera")!.children[0] as THREE.Mesh;
	(sclera.material as THREE.Material).side = THREE.DoubleSide;
	const radii: number[] = [];
	for (let z = -7.4; z < 2.7; z += 1) {
		const samples = [0, Math.PI / 2, Math.PI].map((angle) => {
			const hits = new THREE.Raycaster(
				new THREE.Vector3(0, 0, z),
				new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0),
			).intersectObject(sclera);
			expect(hits.length).toBeGreaterThanOrEqual(2);
			return hits.at(-1)!.distance;
		});
		expect(Math.max(...samples) - Math.min(...samples)).toBeLessThan(0.03);
		radii.push(samples[0]!);
	}
	for (let i = 2; i < radii.length; i++) {
		const previousSlope = radii[i - 1]! - radii[i - 2]!;
		const slope = radii[i]! - radii[i - 1]!;
		expect(slope).toBeLessThan(previousSlope + 0.01);
	}
	disposeThree(eye.group);
});

test("the depressed disc stays visible across the nerve head instead of behind a flat cap", () => {
	const eye = createPosteriorEye();
	eye.update(false);
	eye.group.updateMatrixWorld(true);
	const disc = eye.group.getObjectByName("optic-disc") as THREE.Mesh;
	const nerve = eye.group.getObjectByName("optic-nerve")!
		.children[0] as THREE.Mesh;
	const axis = new THREE.Vector3(
		Math.sin(DISC_ANGLE),
		0,
		-Math.cos(DISC_ANGLE),
	);
	const across = new THREE.Vector3(
		Math.cos(DISC_ANGLE),
		0,
		Math.sin(DISC_ANGLE),
	);
	for (const r of [0, 0.2, 0.4, 0.7, 1]) {
		const origin = new THREE.Vector3(0, 0, CUP_CENTRE_Z).addScaledVector(
			across,
			r,
		);
		const hits = new THREE.Raycaster(origin, axis).intersectObjects(
			[disc, nerve],
			false,
		);
		expect(hits.length).toBeGreaterThan(0);
		expect(hits[0]!.object).toBe(disc);
	}
	disposeThree(eye.group);
});

test("posterior coat interfaces stay coincident around the cup, not only at its pole", () => {
	const eye = createPosteriorEye();
	eye.update(false);
	eye.group.updateMatrixWorld(true);
	const centre = new THREE.Vector3(0, 0, CUP_CENTRE_Z);
	const axis = new THREE.Vector3(
		Math.sin(DISC_ANGLE),
		0,
		-Math.cos(DISC_ANGLE),
	);
	for (const theta of [0, 0.2, 0.5, 0.8, 1.1]) {
		for (const phi of [0, 0.7, 1.8, 3.4, 4.7]) {
			const direction = new THREE.Vector3(
				Math.sin(theta) * Math.cos(phi),
				Math.sin(theta) * Math.sin(phi),
				-Math.cos(theta),
			);
			if (direction.dot(axis) >= Math.cos(CANAL_ANGLE + 0.02)) continue;
			let outer: number | undefined;
			for (const coat of eyeCoats) {
				const mesh = eye.group.getObjectByName(coat.key)!
					.children[0] as THREE.Mesh;
				(mesh.material as THREE.Material).side = THREE.DoubleSide;
				const hits = new THREE.Raycaster(centre, direction).intersectObject(
					mesh,
				);
				expect(hits.length).toBeGreaterThanOrEqual(2);
				const inner = hits[0]!.distance;
				const end = hits.at(-1)!.distance;
				expect(end - inner).toBeGreaterThan(0.18);
				if (outer !== undefined)
					expect(Math.abs(inner - outer)).toBeLessThan(0.015);
				outer = end;
			}
		}
	}
	disposeThree(eye.group);
});

test("the anterior choroidal rim matches both edges of the schematic ciliary attachment", () => {
	const eye = createPosteriorEye();
	const mesh = eye.group.getObjectByName("choroid")!.children[0] as THREE.Mesh;
	const points = mesh.geometry.getAttribute("position");
	const rim: number[] = [];
	for (let i = 0; i < points.count; i++) {
		if (Math.abs(points.getZ(i) + 3.8) < 1e-5)
			rim.push(Math.hypot(points.getX(i), points.getY(i)));
	}
	expect(rim.length).toBeGreaterThan(100);
	const outer = ciliaryWallRadius(-3.8);
	expect(Math.min(...rim)).toBeCloseTo(outer - 0.15, 4);
	expect(Math.max(...rim)).toBeCloseTo(outer, 4);
	disposeThree(eye.group);
});

test("anterior inner retina decreases monotonically toward the ora serrata and retinalPoint guards out-of-disc inputs", () => {
	let prev = anteriorCoatRadius("retina", 0, CUP_CENTRE_Z);
	for (let i = 1; i <= 40; i++) {
		const z = CUP_CENTRE_Z + ((ORA_Z - CUP_CENTRE_Z) * i) / 40;
		const rRetinaInner = anteriorCoatRadius("retina", 0, z);
		const rRetinaOuter = anteriorCoatRadius("retina", 1, z);
		const rChoroidInner = anteriorCoatRadius("choroid", 0, z);
		const rChoroidOuter = anteriorCoatRadius("choroid", 1, z);
		const rScleraInner = anteriorCoatRadius("sclera", 0, z);
		expect(rRetinaInner).toBeLessThan(prev);
		expect(rRetinaInner).toBeLessThan(rRetinaOuter);
		expect(rRetinaOuter).toBeCloseTo(rChoroidInner, 10);
		expect(rChoroidOuter).toBeCloseTo(rScleraInner, 10);
		prev = rRetinaInner;
	}
	for (const p of [retinalPoint(50, 50, 0.1), retinalPoint(NaN, Infinity, 0)])
		expect(p.toArray().every(Number.isFinite)).toBe(true);
});

test("profile and anatomy helpers guard non-finite inputs and sclera interpolates smoothly by side", () => {
	for (const bad of [NaN, Infinity, -Infinity]) {
		expect(
			Number.isFinite(innerRetinalRadius(new THREE.Vector3(0, 0, bad))),
		).toBe(true);
		expect(Number.isFinite(vesselTaper(bad))).toBe(true);
		expect(Number.isFinite(opticDiscDepth(bad))).toBe(true);
		expect(Number.isFinite(scleralWallRadius(bad))).toBe(true);
		expect(Number.isFinite(scleralWallRadius(bad, true))).toBe(true);
		expect(Number.isFinite(ciliaryInnerRadius(bad))).toBe(true);
		expect(Number.isFinite(innerScleralRadius(bad))).toBe(true);
		expect(Number.isFinite(anteriorCoatRadius("retina", bad, bad))).toBe(true);
		expect(Number.isFinite(anteriorCoatRadius("sclera", bad, -5))).toBe(true);
	}
	for (const z of [-10, -7.6, -5, 0]) {
		const inner = anteriorCoatRadius("sclera", 0, z);
		const mid = anteriorCoatRadius("sclera", 0.5, z);
		const outer = anteriorCoatRadius("sclera", 1, z);
		expect(mid).toBeCloseTo((inner + outer) / 2, 10);
		expect(outer).toBeGreaterThan(inner);
	}
});

test("cutaway wall section caps share consistent outward +y normals", () => {
	for (const lathe of [createAssemblySclera(), createAssemblyCornea()]) {
		const section = createWallSection(lathe, new THREE.MeshBasicMaterial());
		expect(section.children).toHaveLength(2);
		for (const child of section.children as THREE.Mesh[]) {
			const n = child.geometry.getAttribute("normal");
			let positive = 0;
			for (let i = 0; i < n.count; i++) {
				if (n.getY(i) > 0.99) positive++;
				expect(n.getY(i)).toBeGreaterThanOrEqual(-1e-6);
			}
			expect(positive).toBeGreaterThan(n.count - 3);
		}
		disposeThree(section);
		lathe.dispose();
	}
});

test("fundus, optic disc, and asymmetric vasculature use PBR materials and 12-segment tubes", () => {
	const eye = createPosteriorEye();
	const retina = eye.group.getObjectByName("retina")!.children[0] as THREE.Mesh<
		THREE.BufferGeometry,
		THREE.MeshPhysicalMaterial
	>;
	expect(retina.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
	expect(retina.material.customProgramCacheKey()).toBe("retina-pigment-v4");

	for (const [name, key] of [
		["choroid", "choroid-coat-v1"],
		["sclera", "scleral-collagen-v2"],
		["optic-nerve", "optic-nerve-v1"],
		["nerve-sheath", "nerve-sheath-v1"],
	] as const) {
		const mesh = eye.group.getObjectByName(name)!.children[0] as THREE.Mesh<
			THREE.BufferGeometry,
			THREE.MeshPhysicalMaterial
		>;
		expect(mesh.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
		expect(mesh.material.customProgramCacheKey()).toBe(key);
	}

	const disc = eye.group.getObjectByName("optic-disc") as THREE.Mesh<
		THREE.BufferGeometry,
		THREE.MeshPhysicalMaterial
	>;
	expect(disc.geometry.boundingSphere).not.toBeNull();
	expect(disc.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
	expect(disc.material.customProgramCacheKey()).toBe("optic-disc-v2");

	const vessels = eye.group.getObjectByName("retinal-vessels")!;
	let tubeCount = 0;
	let centralTrunkCount = 0;
	let strokeCount = 0;
	vessels.traverse((o) => {
		if (!(o instanceof THREE.Mesh)) return;
		if (o.geometry instanceof THREE.TubeGeometry) {
			expect(o.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
			const mat = o.material as THREE.MeshPhysicalMaterial;
			expect(mat.customProgramCacheKey()).toMatch(/^retinal-vessel-/);
			expect(typeof o.userData.parentFraction).toBe("number");
			if (o.userData?.isCentralTrunk) {
				centralTrunkCount++;
				expect(o.name).toBe("central-retinal-trunk");
				expect(o.userData.radialSegments).toBe(8);
			} else {
				tubeCount++;
				expect(o.userData.radialSegments).toBe(12);
			}
		} else if (o.name === "vessel-stroke") {
			strokeCount++;
		}
	});
	const paths = vesselPaths();
	expect(tubeCount).toBe(paths.length);
	expect(centralTrunkCount).toBe(2);
	expect(strokeCount).toBe(0);

	// Superior and inferior arcades are not mirror images.
	const supArt = paths[0]!;
	const infArt = paths[2]!;
	const mirrorDiff = supArt.points.reduce(
		(max, p, idx) =>
			Math.max(
				max,
				Math.hypot(p.x - infArt.points[idx]!.x, p.y + infArt.points[idx]!.y),
			),
		0,
	);
	expect(mirrorDiff).toBeGreaterThan(0.1);
	disposeThree(eye.group);
});
