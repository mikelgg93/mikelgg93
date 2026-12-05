import * as THREE from "three";
export const muscles = [
	{
		id: "MR",
		en: "Medial rectus",
		es: "Recto medial",
		action: "Adduction",
		actionEs: "Aducción",
		nerve: "III",
	},
	{
		id: "LR",
		en: "Lateral rectus",
		es: "Recto lateral",
		action: "Abduction",
		actionEs: "Abducción",
		nerve: "VI",
	},
	{
		id: "SR",
		en: "Superior rectus",
		es: "Recto superior",
		action: "Elevation · incyclotorsion · adduction",
		actionEs: "Elevación · inciclotorsión · aducción",
		nerve: "III",
	},
	{
		id: "IR",
		en: "Inferior rectus",
		es: "Recto inferior",
		action: "Depression · excyclotorsion · adduction",
		actionEs: "Depresión · exciclotorsión · aducción",
		nerve: "III",
	},
	{
		id: "SO",
		en: "Superior oblique",
		es: "Oblicuo superior",
		action: "Incyclotorsion · depression · abduction",
		actionEs: "Inciclotorsión · depresión · abducción",
		nerve: "IV",
	},
	{
		id: "IO",
		en: "Inferior oblique",
		es: "Oblicuo inferior",
		action: "Excyclotorsion · elevation · abduction",
		actionEs: "Exciclotorsión · elevación · abducción",
		nerve: "III",
	},
] as const;
export type MuscleId = (typeof muscles)[number]["id"];
// Binocular conjugate gaze targets (from the viewer's subject perspective: +h turns
// the right eye nasally = left gaze; -h turns the right eye temporally = right gaze).
export const gazeTargets = [
	{ en: "Primary gaze", es: "Mirada primaria", short: "•", h: 0, v: 0 },
	{
		en: "Left gaze (R adduction)",
		es: "Mirada izquierda (aducción OD)",
		short: "→",
		h: 15,
		v: 0,
	},
	{
		en: "Up-left gaze",
		es: "Mirada arriba-izquierda",
		short: "↗",
		h: 15,
		v: 15,
	},
	{ en: "Up gaze", es: "Mirada arriba", short: "↑", h: 0, v: 15 },
	{
		en: "Up-right gaze",
		es: "Mirada arriba-derecha",
		short: "↖",
		h: -15,
		v: 15,
	},
	{
		en: "Right gaze (R abduction)",
		es: "Mirada derecha (abducción OD)",
		short: "←",
		h: -15,
		v: 0,
	},
	{
		en: "Down-right gaze",
		es: "Mirada abajo-derecha",
		short: "↙",
		h: -15,
		v: -15,
	},
	{ en: "Down gaze", es: "Mirada abajo", short: "↓", h: 0, v: -15 },
	{
		en: "Down-left gaze",
		es: "Mirada abajo-izquierda",
		short: "↘",
		h: 15,
		v: -15,
	},
] as const;
// Row-major 3×3 diagnostic gaze grid indices matching the front-facing viewer
// (screen-left = patient's right gaze h=-15, screen-right = patient's left gaze h=+15).
export const gazeGridIndices = [4, 3, 2, 5, 0, 1, 6, 7, 8] as const;
const forward = new THREE.Vector3(0, 0, 1);
// A head-fixed right-eye convention: +x nasal, +y superior, +z anterior.
// The rotation vector lies in the primary x-y plane (Listing-compatible poses).
export function gazePose(horizontal: number, vertical: number) {
	const bounded = (x: number) =>
		THREE.MathUtils.degToRad(
			Number.isFinite(x) ? THREE.MathUtils.clamp(x, -20, 20) : 0,
		);
	const h = bounded(horizontal),
		v = bounded(vertical);
	const direction = new THREE.Vector3(
		Math.sin(h) * Math.cos(v),
		Math.sin(v),
		Math.cos(h) * Math.cos(v),
	);
	return new THREE.Quaternion().setFromUnitVectors(forward, direction);
}

export type MuscleSelection =
	| MuscleId
	| "all"
	| "horizontal"
	| "vertical"
	| "obliques";
export function highlightedMuscles(
	selection: MuscleSelection,
): readonly MuscleId[] {
	if (selection === "horizontal") return ["MR", "LR"];
	if (selection === "vertical") return ["SR", "IR"];
	if (selection === "obliques") return ["SO", "IO"];
	return selection === "all" ? muscles.map((m) => m.id) : [selection];
}
