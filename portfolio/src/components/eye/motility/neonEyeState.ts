import * as THREE from "three";
import { validPupil } from "../pupil/neonPupil";

export type Vec3Tuple = [number, number, number];

export interface EyeMeasurement {
	pupilDiameterMm: number | null;
	eyeballCenterMm: Vec3Tuple | null;
	opticalAxis: Vec3Tuple | null;
}

export interface NeonEyeStateSample {
	left: EyeMeasurement;
	right: EyeMeasurement;
}

function validVec3(x: number, y: number, z: number): boolean {
	return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z);
}

function validCenter(x: number, y: number, z: number): Vec3Tuple | null {
	if (!validVec3(x, y, z)) return null;
	const mag = Math.hypot(x, y, z);
	// Eyeball centres sit ~15–90 mm from Neon's scene camera; reject corrupted spikes.
	return mag >= 5 && mag <= 140 ? [x, y, z] : null;
}

function validOpticalAxis(x: number, y: number, z: number): Vec3Tuple | null {
	if (!validVec3(x, y, z)) return null;
	const mag = Math.hypot(x, y, z);
	if (mag < 0.5 || mag > 1.5) return null;
	const nx = x / mag;
	const ny = y / mag;
	const nz = z / mag;
	// Forward-looking optical axis in Neon's scene camera frame (+Z forward).
	return nz > 0.2 ? [nx, ny, nz] : null;
}

function readEye(view: DataView, base: number): EyeMeasurement {
	const rawPupil = view.getFloat32(base, false);
	const cx = view.getFloat32(base + 4, false);
	const cy = view.getFloat32(base + 8, false);
	const cz = view.getFloat32(base + 12, false);
	const ax = view.getFloat32(base + 16, false);
	const ay = view.getFloat32(base + 20, false);
	const az = view.getFloat32(base + 24, false);
	return {
		pupilDiameterMm: validPupil(rawPupil) ? rawPupil : null,
		eyeballCenterMm: validCenter(cx, cy, cz),
		opticalAxis: validOpticalAxis(ax, ay, az),
	};
}

function hasAnyData(eye: EyeMeasurement): boolean {
	return (
		eye.pupilDiameterMm !== null ||
		eye.eyeballCenterMm !== null ||
		eye.opticalAxis !== null
	);
}

/**
 * Parse a Pupil Labs Neon Eye-State RTP packet (65-, 89-, or 105-byte payload).
 * Layout after RTP header:
 *   0..8   base gaze (x, y float32, worn uint8)
 *   9..36  left eye:  pupil_diameter, eyeball_center (x,y,z), optical_axis (x,y,z)
 *   37..64 right eye: pupil_diameter, eyeball_center (x,y,z), optical_axis (x,y,z)
 * https://pupil-labs.github.io/pl-realtime-api/dev/guides/under-the-hood/
 */
export function parseEyeStateRtp(
	packet: Uint8Array,
): NeonEyeStateSample | null {
	if (packet.length < 12 || packet[0]! >>> 6 !== 2) return null;
	if (packet[1]! >= 192 && packet[1]! <= 223) return null;
	const view = new DataView(
		packet.buffer,
		packet.byteOffset,
		packet.byteLength,
	);
	let offset = 12 + 4 * (packet[0]! & 0x0f);
	if (offset > packet.length) return null;
	if (packet[0]! & 0x10) {
		if (offset + 4 > packet.length) return null;
		offset += 4 + 4 * view.getUint16(offset + 2, false);
		if (offset > packet.length) return null;
	}
	let end = packet.length;
	if (packet[0]! & 0x20) {
		const padding = packet[end - 1]!;
		if (padding === 0 || padding > end - offset) return null;
		end -= padding;
	}
	if (![65, 89, 105].includes(end - offset)) return null;
	const left = readEye(view, offset + 9);
	const right = readEye(view, offset + 37);
	return hasAnyData(left) || hasAnyData(right) ? { left, right } : null;
}

export function createEyeStateReceiver(
	onSample: (sample: NeonEyeStateSample) => void,
) {
	let pending = new Uint8Array(0);
	return (chunk: Uint8Array) => {
		const bytes = new Uint8Array(pending.length + chunk.length);
		bytes.set(pending);
		bytes.set(chunk, pending.length);
		let offset = 0;
		while (offset < bytes.length) {
			if (bytes[offset] !== 0x24) {
				pending = new Uint8Array(0);
				return;
			}
			if (bytes.length - offset < 4) break;
			const length = (bytes[offset + 2]! << 8) | bytes[offset + 3]!;
			if (bytes.length - offset < length + 4) break;
			if (bytes[offset + 1]! % 2 === 0) {
				const sample = parseEyeStateRtp(
					bytes.subarray(offset + 4, offset + 4 + length),
				);
				if (sample) onSample(sample);
			}
			offset += 4 + length;
		}
		pending = bytes.slice(offset);
	};
}

export function createEyeStateMessageReader(
	onSample: (sample: NeonEyeStateSample) => void,
	onError: () => void,
) {
	const receive = createEyeStateReceiver(onSample);
	const queue: (ArrayBuffer | Blob)[] = [];
	let queuedBytes = 0;
	let busy = false;
	let disposed = false;
	const dispose = () => {
		disposed = true;
		queue.length = 0;
		queuedBytes = 0;
	};
	const fail = () => {
		if (!disposed) {
			dispose();
			onError();
		}
	};
	const drain = () => {
		if (busy || disposed) return;
		while (queue.length) {
			const data = queue.shift()!;
			if (Object.prototype.toString.call(data) === "[object ArrayBuffer]") {
				queuedBytes -= (data as ArrayBuffer).byteLength;
				try {
					receive(new Uint8Array(data as ArrayBuffer));
				} catch {
					fail();
					return;
				}
			} else {
				busy = true;
				const blob = data as Blob;
				blob
					.arrayBuffer()
					.then((buffer) => {
						if (!disposed) receive(new Uint8Array(buffer));
					})
					.catch(fail)
					.finally(() => {
						if (disposed) return;
						queuedBytes -= blob.size;
						busy = false;
						drain();
					});
				return;
			}
		}
	};
	return {
		dispose,
		push(data: unknown) {
			if (disposed || typeof data === "string") return;
			const kind = Object.prototype.toString.call(data);
			if (kind !== "[object ArrayBuffer]" && kind !== "[object Blob]") return;
			const size =
				kind === "[object Blob]"
					? (data as Blob).size
					: (data as ArrayBuffer).byteLength;
			if (queue.length >= 64 || queuedBytes + size > 1024 * 1024) {
				fail();
				return;
			}
			queue.push(data as ArrayBuffer | Blob);
			queuedBytes += size;
			drain();
		},
	};
}

const FORWARD = new THREE.Vector3(0, 0, 1);
const MAX_GAZE_RAD = THREE.MathUtils.degToRad(26);

/**
 * Map a Neon scene-camera optical axis (+X wearer's right, +Y down, +Z forward)
 * into our Listing-compatible right-eye local frame (+x nasal, +y superior, +z anterior).
 * For the left eye (rendered inside a mirrored orbit group), local +x is left-eye nasal
 * (= wearer's right = +X in Neon).
 */
export function opticalAxisToPose(
	axis: Vec3Tuple,
	side: "right" | "left",
): THREE.Quaternion {
	const [nx, ny, nz] = axis;
	const localX = side === "right" ? -nx : nx;
	const localY = -ny;
	const localZ = nz;
	const dir = new THREE.Vector3(localX, localY, localZ).normalize();
	// Clamp excursion to our biomechanical solver's safe operating envelope.
	const angle = Math.acos(THREE.MathUtils.clamp(dir.z, -1, 1));
	if (angle > MAX_GAZE_RAD) {
		const xy = Math.hypot(dir.x, dir.y);
		if (xy > 1e-8) {
			const s = Math.sin(MAX_GAZE_RAD) / xy;
			dir.set(dir.x * s, dir.y * s, Math.cos(MAX_GAZE_RAD));
		}
	}
	return new THREE.Quaternion().setFromUnitVectors(FORWARD, dir);
}

/**
 * Convert Neon scene-camera eyeball centres (mm) into centred viewer orbit offsets
 * (screen-left = wearer's right eye at -x, screen-right = wearer's left eye at +x, +y up).
 */
export function eyeballCentersToOrbits(
	leftCenter: Vec3Tuple | null,
	rightCenter: Vec3Tuple | null,
) {
	if (!leftCenter || !rightCenter) {
		return {
			rightOffset: new THREE.Vector3(-32, 0, 0),
			leftOffset: new THREE.Vector3(32, 0, 0),
			ipdMm: 64,
		};
	}
	const ipdMm = Math.hypot(
		rightCenter[0] - leftCenter[0],
		rightCenter[1] - leftCenter[1],
		rightCenter[2] - leftCenter[2],
	);
	const clampedIpd = THREE.MathUtils.clamp(ipdMm, 48, 80);
	const scale = ipdMm > 1e-3 ? clampedIpd / ipdMm : 1;
	const midX = (rightCenter[0] + leftCenter[0]) * 0.5;
	const midY = (rightCenter[1] + leftCenter[1]) * 0.5;
	const midZ = (rightCenter[2] + leftCenter[2]) * 0.5;
	const mapPoint = (c: Vec3Tuple) =>
		new THREE.Vector3(
			-(c[0] - midX) * scale,
			-(c[1] - midY) * scale,
			(c[2] - midZ) * scale,
		);
	return {
		rightOffset: mapPoint(rightCenter),
		leftOffset: mapPoint(leftCenter),
		ipdMm: clampedIpd,
	};
}

/**
 * Horizontal vergence angle in degrees (positive = convergence / near fixation).
 */
export function vergenceDeg(
	leftAxis: Vec3Tuple | null,
	rightAxis: Vec3Tuple | null,
): number | null {
	if (!leftAxis || !rightAxis) return null;
	// In Neon (+X = wearer's right, +Z = forward):
	// Left eye turning inward (nasally) points toward +X; right eye turning inward points toward -X.
	const leftAngle = Math.atan2(leftAxis[0], leftAxis[2]);
	const rightAngle = Math.atan2(rightAxis[0], rightAxis[2]);
	return THREE.MathUtils.radToDeg(leftAngle - rightAngle);
}

/**
 * Synthetic binocular eye-state stream for readers without a Neon headset:
 * cycles smoothly through cardinal gaze shifts and a near-triad convergence + miosis dip.
 */
export function simulatedEyeState(timeSec: number): NeonEyeStateSample {
	const phase = timeSec * 0.55;
	const gazeX = 0.24 * Math.sin(phase) + 0.08 * Math.sin(phase * 2.1);
	const gazeY = 0.14 * Math.sin(phase * 0.72 + 0.8);
	// Periodic near fixation pulse (convergence + consensual miosis).
	const nearPulse = Math.max(0, Math.sin(phase * 0.45 - 0.5)) ** 2;
	const halfVergence = nearPulse * 0.11; // ~12.6 deg total convergence at peak
	const pupilMm = 4.6 - 1.65 * nearPulse + 0.15 * Math.sin(timeSec * 1.3);

	const norm = (x: number, y: number, z: number): Vec3Tuple => {
		const m = Math.hypot(x, y, z);
		return [x / m, y / m, z / m];
	};
	return {
		left: {
			pupilDiameterMm: pupilMm,
			eyeballCenterMm: [-31.5, 17.5, -24.0],
			opticalAxis: norm(gazeX + halfVergence, gazeY, 1),
		},
		right: {
			pupilDiameterMm: pupilMm - 0.04,
			eyeballCenterMm: [31.5, 17.5, -24.0],
			opticalAxis: norm(gazeX - halfVergence, gazeY, 1),
		},
	};
}
