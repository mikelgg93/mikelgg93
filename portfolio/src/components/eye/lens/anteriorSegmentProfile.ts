import { conicSag } from "../cornea/conic";
import { CORNEAL_APEX_Z, POSTERIOR_CORNEAL_APEX_Z } from "../eyeDimensions";
import { CUP_CENTRE_Z } from "../retina/retinaModel";

// Shared drawing landmarks (mm), not fitted ocular biometry. Positive z is anterior.
// The corneoscleral wall, iris root and ciliary attachment use the same points.
export const LIMBUS_RADIUS = 5.8;
export const IRIS_ROOT_RADIUS = 6;
export const IRIS_ROOT_Z = 1.3;
export const ORA_Z = -3.8;
export const INNER_EQUATOR_RADIUS = 11.5;
export const OUTER_EQUATOR_RADIUS = 12.2;
export const ANTERIOR_CHOROID_WALL = 0.15;
export const INNER_LIMBUS_Z =
	POSTERIOR_CORNEAL_APEX_Z - conicSag(LIMBUS_RADIUS, 0, 6.5, 6.5, -0.4);
export const OUTER_LIMBUS_Z =
	CORNEAL_APEX_Z - conicSag(LIMBUS_RADIUS, 0, 7.8, 7.8, -0.26);
const INNER_AXIAL =
	(INNER_LIMBUS_Z - CUP_CENTRE_Z) /
	Math.sqrt(1 - (LIMBUS_RADIUS / INNER_EQUATOR_RADIUS) ** 2);
const OUTER_AXIAL =
	(OUTER_LIMBUS_Z - CUP_CENTRE_Z) /
	Math.sqrt(1 - (LIMBUS_RADIUS / OUTER_EQUATOR_RADIUS) ** 2);
// Smooth anterior globe meridians, fitted to the chosen equator and limbal
// endpoints. The ciliary attachment follows the wall, not the other way round.
export function scleralWallRadius(z: number, outer = false) {
	if (!Number.isFinite(z)) return 0;
	const radius = outer ? OUTER_EQUATOR_RADIUS : INNER_EQUATOR_RADIUS;
	const axial = outer ? OUTER_AXIAL : INNER_AXIAL;
	return radius * Math.sqrt(Math.max(0, 1 - ((z - CUP_CENTRE_Z) / axial) ** 2));
}
export const ciliaryWallRadius = (z: number) => scleralWallRadius(z);
export const CILIARY_OUTER_PROFILE = Array.from({ length: 33 }, (_, i) => {
	const z = 1.65 - ((1.65 - ORA_Z) * i) / 32;
	return [ciliaryWallRadius(z), z] as const;
});
export const CILIARY_INNER_POSTERIOR_RADIUS = ciliaryWallRadius(-2) - 0.5;
export function ciliaryInnerRadius(z: number) {
	if (!Number.isFinite(z)) return 6.5;
	return z < -0.4
		? 6.5 + ((-0.4 - z) * (CILIARY_INNER_POSTERIOR_RADIUS - 6.5)) / 1.6
		: 6.5 - ((z + 0.4) * 0.65) / 0.95;
}
export const CILIARY_BODY_PROFILE = [
	...CILIARY_OUTER_PROFILE,
	[ciliaryWallRadius(ORA_Z) - ANTERIOR_CHOROID_WALL, ORA_Z],
	[CILIARY_INNER_POSTERIOR_RADIUS, -2],
	[6.5, -0.4],
	[5.85, 0.55],
	[5.85, 1.05],
	[IRIS_ROOT_RADIUS, IRIS_ROOT_Z],
	CILIARY_OUTER_PROFILE[0]!,
] as const;
