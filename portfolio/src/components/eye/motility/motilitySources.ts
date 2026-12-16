import neonPupil from "../pupil/neonPupil.ts?raw";
import { retinaSources } from "../retina/retinaSources";
import demo from "./ExtraocularDemo.tsx?raw";
import curves from "./forceCurves.json?raw";
import sync from "./MotilityHardwareSync.tsx?raw";
import css from "./motility.css?raw";
import geometry from "./motilityGeometry.ts?raw";
import model from "./motilityModel.ts?raw";
import neon from "./neonEyeState.ts?raw";
import mechanics from "./orbitalMechanics.ts?raw";

const file = (name: string, code: string, lang: "ts" | "tsx" | "css") => ({
	path: `eye/motility/${name}`,
	code,
	lang,
});
export const motilitySources = [
	file("ExtraocularDemo.tsx", demo, "tsx"),
	file("MotilityHardwareSync.tsx", sync, "tsx"),
	file("neonEyeState.ts", neon, "ts"),
	{ path: "eye/pupil/neonPupil.ts", code: neonPupil, lang: "ts" },
	file("motilityModel.ts", model, "ts"),
	file("orbitalMechanics.ts", mechanics, "ts"),
	{ path: "eye/motility/forceCurves.json", code: curves, lang: "json" },
	file("motilityGeometry.ts", geometry, "ts"),
	file("motility.css", css, "css"),
	...retinaSources.assembly.filter(
		(f) =>
			![
				"eye/retina/RetinaAssembly.tsx",
				"eye/retina/RetinalFocusInset.tsx",
				"eye/retina/retinalFocus.ts",
				"eye/lens/FocusCue.tsx",
				"eye/lens/accommodationCycle.ts",
				"eye/lens/ciliaryApparatus.ts",
				"eye/lens/ciliaryGeometry.ts",
			].includes(f.path),
	),
];
