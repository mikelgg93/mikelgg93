import { RETINAL_WALL } from "./retinaAnatomy";
import { bounded, CUP_CENTRE_Z, CUP_RADIUS } from "./retinaModel";

/** Equivalent principal plane chosen for emmetropia at rest; not a surface ray tracer. */
export function retinalFocus(demand: number, response: number) {
	const clampedDemand = bounded(demand, 0, 8);
	const clampedResponse = bounded(response, 0, 8);
	// Illustrative receiving plane, 50 micrometres anterior to the RPE proxy.
	const retinalZ = CUP_CENTRE_Z - CUP_RADIUS - RETINAL_WALL + 0.05;
	const principalZ = retinalZ + (1000 * (4 / 3)) / 60;
	const defocusD = clampedResponse - clampedDemand;
	const focusZ = principalZ - (1000 * (4 / 3)) / (60 + defocusD);
	return {
		principalZ,
		focusZ,
		retinalZ,
		errorMm: focusZ - retinalZ,
		defocusD,
	};
}

export type RetinalFocusResult = ReturnType<typeof retinalFocus>;
export function rayHeight(
	height: number,
	z: number,
	model: RetinalFocusResult,
) {
	if (!Number.isFinite(height) || !Number.isFinite(z)) return 0;
	const span = model.principalZ - model.focusZ;
	if (!Number.isFinite(span) || Math.abs(span) < 1e-9) return 0;
	return (height * (z - model.focusZ)) / span;
}
