import { expect, test } from "bun:test";
import * as THREE from "three";
import {
	calibrateStraightAhead,
	createEyeStateReceiver,
	eyeballCentersToOrbits,
	opticalAxisToPose,
	parseEyeStateRtp,
	simulatedEyeState,
	vergenceDeg,
} from "../src/components/eye/motility/neonEyeState";

function buildEyeStatePacket(opts: {
	payloadLen?: 65 | 89 | 105;
	worn?: number;
	leftPupil: number;
	leftCenter: [number, number, number];
	leftAxis: [number, number, number];
	rightPupil: number;
	rightCenter: [number, number, number];
	rightAxis: [number, number, number];
}) {
	const payloadLen = opts.payloadLen ?? 65;
	const buf = new Uint8Array(12 + payloadLen);
	const view = new DataView(buf.buffer);
	buf[0] = 0x80; // RTP v2
	buf[1] = 96; // dynamic payload type
	buf[12 + 8] = opts.worn ?? 1;
	const writeEye = (
		base: number,
		pupil: number,
		center: [number, number, number],
		axis: [number, number, number],
	) => {
		view.setFloat32(base, pupil, false);
		view.setFloat32(base + 4, center[0], false);
		view.setFloat32(base + 8, center[1], false);
		view.setFloat32(base + 12, center[2], false);
		view.setFloat32(base + 16, axis[0], false);
		view.setFloat32(base + 20, axis[1], false);
		view.setFloat32(base + 24, axis[2], false);
	};
	writeEye(12 + 9, opts.leftPupil, opts.leftCenter, opts.leftAxis);
	writeEye(12 + 37, opts.rightPupil, opts.rightCenter, opts.rightAxis);
	return buf;
}

test("parseEyeStateRtp extracts worn flag, pupil diameter, eyeball centre and optical axis for 65/89/105-byte layouts", () => {
	for (const payloadLen of [65, 89, 105] as const) {
		const pkt = buildEyeStatePacket({
			payloadLen,
			worn: 1,
			leftPupil: 4.2,
			leftCenter: [-31.5, 18.0, -25.0],
			leftAxis: [0.1, -0.05, 0.99373],
			rightPupil: 4.1,
			rightCenter: [32.0, 17.5, -24.5],
			rightAxis: [-0.08, -0.05, 0.99554],
		});
		const sample = parseEyeStateRtp(pkt);
		expect(sample).not.toBeNull();
		expect(sample!.worn).toBe(true);
		expect(sample!.left.pupilDiameterMm!).toBeCloseTo(4.2, 4);
		expect(sample!.right.pupilDiameterMm!).toBeCloseTo(4.1, 4);
		expect(sample!.left.eyeballCenterMm![0]).toBeCloseTo(-31.5, 3);
		expect(sample!.right.eyeballCenterMm![0]).toBeCloseTo(32.0, 3);
		expect(sample!.left.opticalAxis![2]).toBeGreaterThan(0.98);
		expect(sample!.right.opticalAxis![2]).toBeGreaterThan(0.98);
	}
	const unworn = parseEyeStateRtp(
		buildEyeStatePacket({
			worn: 0,
			leftPupil: Number.NaN,
			leftCenter: [0, 0, 0],
			leftAxis: [0, 0, 0],
			rightPupil: 0,
			rightCenter: [0, 0, 0],
			rightAxis: [0, 0, 0],
		}),
	);
	expect(unworn).not.toBeNull();
	expect(unworn!.worn).toBe(false);
});

test("calibrateStraightAhead cancels Neon camera pitch and per-eye angle kappa", () => {
	// Realistic straight-ahead far fixation on Neon: ~12 deg camera pitch (+Y down)
	// plus ~4.5 deg nasal angle kappa (optical axes diverge ~9 deg in Neon frame).
	const norm = (x: number, y: number, z: number): [number, number, number] => {
		const m = Math.hypot(x, y, z);
		return [x / m, y / m, z / m];
	};
	const farLeft = norm(-0.078, -0.21, 0.975);
	const farRight = norm(0.078, -0.21, 0.975);

	// Uncalibrated optical axes diverge (~ -9 deg)
	expect(vergenceDeg(farLeft, farRight)!).toBeLessThan(-7);

	const cal = calibrateStraightAhead(farLeft, farRight);
	const qL = opticalAxisToPose(farLeft, "left", cal);
	const qR = opticalAxisToPose(farRight, "right", cal);
	const fwdL = new THREE.Vector3(0, 0, 1).applyQuaternion(qL);
	const fwdR = new THREE.Vector3(0, 0, 1).applyQuaternion(qR);
	expect(fwdL.z).toBeCloseTo(1, 5);
	expect(fwdR.z).toBeCloseTo(1, 5);
	expect(vergenceDeg(farLeft, farRight, cal)!).toBeCloseTo(0, 4);
});

test("opticalAxisToPose maps Neon scene camera coordinates into conjugate binocular poses and true 3D vergence", () => {
	// Wearer looks up and to their right: Neon +X > 0, +Y < 0 (up), +Z > 0
	const axis: [number, number, number] = [0.2, -0.15, 0.96825];
	const qR = opticalAxisToPose(axis, "right");
	const qL = opticalAxisToPose(axis, "left");
	const fwdR = new THREE.Vector3(0, 0, 1).applyQuaternion(qR);
	const fwdL = new THREE.Vector3(0, 0, 1).applyQuaternion(qL);
	expect(fwdR.x).toBeLessThan(0);
	expect(fwdR.y).toBeGreaterThan(0);
	expect(fwdL.x).toBeGreaterThan(0);
	expect(fwdL.y).toBeGreaterThan(0);
	expect(-fwdL.x).toBeCloseTo(fwdR.x, 5);
	expect(fwdL.y).toBeCloseTo(fwdR.y, 5);
	expect(fwdL.z).toBeCloseTo(fwdR.z, 5);

	// Convergence: left turns right (+X), right turns left (-X) -> positive 3D vergence
	const conv = vergenceDeg([0.1, 0, 0.995], [-0.1, 0, 0.995]);
	expect(conv!).toBeCloseTo(11.478, 1);
});

test("eyeballCentersToOrbits holds previous IOD during single-eye blink instead of snapping to 64 mm", () => {
	const { leftOffset, rightOffset, iodMm } = eyeballCentersToOrbits(
		[-29, 18, -25],
		[29, 18, -25],
	);
	expect(iodMm).toBeCloseTo(58, 5);
	expect(rightOffset.x).toBeCloseTo(-29, 5);
	expect(leftOffset.x).toBeCloseTo(29, 5);
	// Blink drops left eye -> holds 58 mm instead of jumping to 64 mm
	const blink = eyeballCentersToOrbits(null, [29, 18, -25], iodMm);
	expect(blink.iodMm).toBeCloseTo(58, 5);
	expect(blink.rightOffset.x).toBeCloseTo(-29, 5);
});

test("interleaved RTSP eye-state receiver resyncs past junk bytes and handles split packets", () => {
	const pkt = buildEyeStatePacket({
		leftPupil: 3.8,
		leftCenter: [-31, 17, -24],
		leftAxis: [0, 0, 1],
		rightPupil: 3.9,
		rightCenter: [31, 17, -24],
		rightAxis: [0, 0, 1],
	});
	const frame = new Uint8Array(6 + pkt.length);
	frame[0] = 0x00; // leading junk bytes
	frame[1] = 0xff;
	frame[2] = 0x24;
	frame[3] = 0;
	frame[4] = pkt.length >> 8;
	frame[5] = pkt.length & 0xff;
	frame.set(pkt, 6);

	let count = 0;
	const rx = createEyeStateReceiver(() => count++);
	rx(frame.subarray(0, 21));
	expect(count).toBe(0);
	rx(frame.subarray(21));
	expect(count).toBe(1);

	for (const t of [0, 1.5, 4.2, 9.7]) {
		const sim = simulatedEyeState(t);
		expect(sim.worn).toBe(true);
		expect(sim.left.pupilDiameterMm!).toBeGreaterThan(2);
		expect(sim.left.pupilDiameterMm!).toBeLessThan(7);
		expect(sim.right.opticalAxis![2]).toBeGreaterThan(0.8);
	}
});
