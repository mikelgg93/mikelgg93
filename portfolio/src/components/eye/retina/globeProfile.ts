import {
	ANTERIOR_CHOROID_WALL,
	INNER_EQUATOR_RADIUS,
	INNER_LIMBUS_Z,
	ORA_Z,
	OUTER_EQUATOR_RADIUS,
	OUTER_LIMBUS_Z,
	scleralWallRadius,
} from "../lens/anteriorSegmentProfile";
import { CHOROID_WALL, RETINAL_WALL } from "./retinaAnatomy";
import { CUP_CENTRE_Z } from "./retinaModel";

// Chosen meridian, in mm. All adjoining tissues sample the SAME boundaries.
export { INNER_LIMBUS_Z, ORA_Z, OUTER_LIMBUS_Z };
export function innerScleralRadius(z: number) {
	if (!Number.isFinite(z)) return 0;
	if (z >= CUP_CENTRE_Z) return scleralWallRadius(z);
	return Math.sqrt(
		Math.max(0, INNER_EQUATOR_RADIUS ** 2 - (z - CUP_CENTRE_Z) ** 2),
	);
}
export function anteriorCoatRadius(
	key: "retina" | "choroid" | "sclera",
	side: number,
	z: number,
) {
	if (!Number.isFinite(z)) return 0;
	const s = Number.isFinite(side) ? Math.min(1, Math.max(0, side)) : 0;
	const sclera = innerScleralRadius(z);
	const t = Math.min(
		1,
		Math.max(0, (z - CUP_CENTRE_Z) / (ORA_Z - CUP_CENTRE_Z)),
	);
	// Quadratic taper stays C1-continuous at the equator while keeping both inner
	// choroidal and retinal radii strictly decreasing toward the ora serrata.
	const taper = t * t;
	const choroid = CHOROID_WALL + (ANTERIOR_CHOROID_WALL - CHOROID_WALL) * taper;
	const retina = RETINAL_WALL + (0.02 - RETINAL_WALL) * taper;
	if (key === "retina") return sclera - choroid - retina * (1 - s);
	if (key === "choroid") return sclera - choroid * (1 - s);
	const outer =
		z >= CUP_CENTRE_Z
			? scleralWallRadius(z, true)
			: Math.sqrt(
					Math.max(0, OUTER_EQUATOR_RADIUS ** 2 - (z - CUP_CENTRE_Z) ** 2),
				);
	return sclera + (outer - sclera) * s;
}
