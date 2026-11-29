import {
	INNER_LIMBUS_Z,
	ORA_Z,
	OUTER_LIMBUS_Z,
	scleralWallRadius,
} from "../lens/anteriorSegmentProfile";
import { CHOROID_WALL, RETINAL_WALL } from "./retinaAnatomy";
import { CUP_CENTRE_Z, CUP_RADIUS } from "./retinaModel";

// Chosen meridian, in mm. All adjoining tissues sample the SAME boundaries.
export { INNER_LIMBUS_Z, ORA_Z, OUTER_LIMBUS_Z };
export function innerScleralRadius(z: number) {
	if (z >= CUP_CENTRE_Z) return scleralWallRadius(z);
	const r = CUP_RADIUS + RETINAL_WALL + CHOROID_WALL;
	return Math.sqrt(Math.max(0, r * r - (z - CUP_CENTRE_Z) ** 2));
}
export function anteriorCoatRadius(
	key: "retina" | "choroid" | "sclera",
	side: number,
	z: number,
) {
	const sclera = innerScleralRadius(z);
	const t = Math.min(
		1,
		Math.max(0, (z - CUP_CENTRE_Z) / (ORA_Z - CUP_CENTRE_Z)),
	);
	// Quadratic taper stays C1-continuous at the equator while keeping both inner
	// choroidal and retinal radii strictly decreasing toward the ora serrata.
	const taper = t * t;
	const choroid = CHOROID_WALL + (0.15 - CHOROID_WALL) * taper;
	const retina = RETINAL_WALL + (0.02 - RETINAL_WALL) * taper;
	if (key === "retina") return sclera - choroid - retina * (1 - side);
	if (key === "choroid") return sclera - choroid * (1 - side);
	if (side === 0) return sclera;
	return scleralWallRadius(z, true);
}
