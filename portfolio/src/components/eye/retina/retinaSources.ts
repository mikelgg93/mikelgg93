import { lensSources } from "../lens/lensSources";
import { simulationSources } from "../simulationSources";
import choroid from "./choroidPatch.ts?raw";
import profile from "./globeProfile.ts?raw";
import ocularSurface from "./ocularSurface.ts?raw";
import posterior from "./posteriorEye.ts?raw";
import assembly from "./RetinaAssembly.tsx?raw";
import choroidView from "./RetinaChoroid.tsx?raw";
import layers from "./RetinaLayers.tsx?raw";
import cells from "./RetinalCells.tsx?raw";
import focusInset from "./RetinalFocusInset.tsx?raw";
import mosaic from "./RetinaMosaic.tsx?raw";
import receptive from "./RetinaReceptiveField.tsx?raw";
import sampling from "./RetinaSampling.tsx?raw";
import signals from "./RetinaSignals.tsx?raw";
import surface from "./RetinaSurface.tsx?raw";
import tissue from "./RetinaTissue.tsx?raw";
import fieldModel from "./receptiveField.ts?raw";
import css from "./retina.css?raw";
import anatomy from "./retinaAnatomy.ts?raw";

import focus from "./retinalFocus.ts?raw";
import model from "./retinaModel.ts?raw";

function file(path: string, code: string) {
	const lang: "ts" | "tsx" | "css" = path.endsWith("css")
		? "css"
		: path.endsWith("tsx")
			? "tsx"
			: "ts";
	return { path: `eye/retina/${path}`, code, lang };
}
const shared = [
	file("retinaModel.ts", model),
	file("retina.css", css),
	...simulationSources,
];
const common3D = lensSources.assembly.filter((f) =>
	[
		"eye/eyeDimensions.ts",
		"eye/lens/lensScene.ts",
		"eye/lens/lens.css",
		"eye/disposeThree.ts",
		"eye/threeResize.ts",
	].includes(f.path),
);
const styles = common3D.filter((f) => f.lang === "css");
const surfaceLensDeps = lensSources.assembly.filter((f) =>
	[
		"eye/cornea/conic.ts",
		"eye/lens/anteriorSegmentProfile.ts",
		"eye/lens/lensConstruction.ts",
	].includes(f.path),
);
const assemblyLensDeps = lensSources.assembly.filter((f) =>
	[
		"eye/lens/accommodationCycle.ts",
		"eye/lens/FocusCue.tsx",
		"eye/lens/anteriorEyeGeometry.ts",
		"eye/lens/ciliaryApparatus.ts",
		"eye/lens/ciliaryGeometry.ts",
		"eye/lens/lensModel.ts",
		"eye/lens/lensOptics.ts",
		"eye/cornea/conic.ts",
		"eye/lens/lensConstruction.ts",
		"eye/lens/anteriorSegmentProfile.ts",
		"eye/lens/lensMaterial.ts",
	].includes(f.path),
);
const baseSources = {
	surface: [
		file("RetinaSurface.tsx", surface),
		file("posteriorEye.ts", posterior),
		file("ocularSurface.ts", ocularSurface),
		file("globeProfile.ts", profile),
		file("retinaAnatomy.ts", anatomy),
		...shared,
		...common3D,
		...surfaceLensDeps,
	],
	layers: [
		file("RetinalCells.tsx", cells),
		file("RetinaLayers.tsx", layers),
		...shared,
		...styles,
	],
	choroid: [
		file("RetinaChoroid.tsx", choroidView),
		file("choroidPatch.ts", choroid),
		file("retinaAnatomy.ts", anatomy),
		...lensSources.assembly.filter(
			(f) => f.path === "eye/lens/lensConstruction.ts",
		),
		...shared,
		...common3D,
	],
	mosaic: [file("RetinaMosaic.tsx", mosaic), ...shared, ...common3D],
	sampling: [file("RetinaSampling.tsx", sampling), ...shared, ...styles],
	receptive: [
		file("RetinaReceptiveField.tsx", receptive),
		file("receptiveField.ts", fieldModel),
		...shared,
		...styles,
	],
	assembly: [
		file("RetinaAssembly.tsx", assembly),
		file("retinalFocus.ts", focus),
		file("RetinalFocusInset.tsx", focusInset),
		file("posteriorEye.ts", posterior),
		file("ocularSurface.ts", ocularSurface),
		file("globeProfile.ts", profile),
		file("retinaAnatomy.ts", anatomy),
		...shared,
		...common3D,
		...assemblyLensDeps,
	],
};

const unique = (
	files: { path: string; code: string; lang: "ts" | "tsx" | "css" }[],
) => files.filter((f, i, a) => a.findIndex((g) => g.path === f.path) === i);
export const tissueSources = unique([
	file("RetinaTissue.tsx", tissue),
	file("choroidPatch.ts", choroid),
	file("retinaAnatomy.ts", anatomy),
	...lensSources.assembly.filter(
		(f) => f.path === "eye/lens/lensConstruction.ts",
	),
	...baseSources.layers,
	...baseSources.mosaic,
]);
export const signalSources = unique([
	file("RetinaSignals.tsx", signals),
	...baseSources.sampling,
	...baseSources.receptive,
]);

export const retinaSources = {
	...baseSources,
	tissue: tissueSources,
	signals: signalSources,
};
