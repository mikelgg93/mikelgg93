import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

interface StagedCatBoost3DProps {
	lang?: "en" | "es";
}

type StageFocus = "all" | "availability" | "rate" | "context";

interface PlayerPoint {
	name: string;
	team: string;
	pos: "Base" | "Alero" | "Pivot";
	// Normalized 0..1 coordinates across the 3 CatBoost dimensions:
	rate: number; // X: shrunk personal PIR/min (0.20..0.85)
	availability: number; // Y: P(play) * expected minutes (0..34)
	context: number; // Z: rest/Euro workload + Elo P(win) +20% lever
	expectedPts: number;
	selected: boolean;
	reasonEn: string;
	reasonEs: string;
}

const PLAYERS_3D: PlayerPoint[] = [
	// Selected by Direct Staged CatBoost + ILP (clustered in optimal upper-front-right zone)
	{
		name: "J. Pérez",
		team: "GIR",
		pos: "Alero",
		rate: 0.88,
		availability: 0.86,
		context: 0.78,
		expectedPts: 22.2,
		selected: true,
		reasonEn: "Elite shrunk L10 rate + 30 min role + home edge.",
		reasonEs: "Tasa L10 élite + rol de 30 min + partido en casa.",
	},
	{
		name: "Laprovittola",
		team: "JOV",
		pos: "Base",
		rate: 0.82,
		availability: 0.82,
		context: 0.81,
		expectedPts: 20.4,
		selected: true,
		reasonEn: "Clean rest week and strong home win probability.",
		reasonEs: "Semana limpia de descanso y alta prob. de victoria.",
	},
	{
		name: "T. Hlinason",
		team: "SBB",
		pos: "Pivot",
		rate: 0.79,
		availability: 0.84,
		context: 0.74,
		expectedPts: 19.2,
		selected: true,
		reasonEn: "High rebounding floor with near-100% P(play).",
		reasonEs: "Suelo alto en rebote con P(jugar) casi del 100 %.",
	},
	{
		name: "D. Ennis",
		team: "UCM",
		pos: "Alero",
		rate: 0.76,
		availability: 0.81,
		context: 0.76,
		expectedPts: 18.6,
		selected: true,
		reasonEn: "Balanced across all three dimensions + home bonus.",
		reasonEs: "Equilibrado en los tres ejes + bonus en casa.",
	},
	{
		name: "L. Birutis",
		team: "CAZ",
		pos: "Pivot",
		rate: 0.86,
		availability: 0.75,
		context: 0.71,
		expectedPts: 18.0,
		selected: true,
		reasonEn: "Top paint PIR/min offsets slightly tighter minutes.",
		reasonEs: "Eficiencia interior top compensa menos minutos.",
	},
	{
		name: "M. Huertas",
		team: "LLT",
		pos: "Base",
		rate: 0.75,
		availability: 0.78,
		context: 0.85,
		expectedPts: 17.4,
		selected: true,
		reasonEn: "Strongest win-bonus lever on the slate.",
		reasonEs: "Mayor palanca de bonus por victoria de la jornada.",
	},
	{
		name: "K. Guy",
		team: "LLT",
		pos: "Alero",
		rate: 0.73,
		availability: 0.79,
		context: 0.82,
		expectedPts: 17.4,
		selected: true,
		reasonEn: "High-ceiling wing riding Tenerife home Elo.",
		reasonEs: "Alero de techo alto respaldado por Elo local.",
	},
	{
		name: "F. Alonso",
		team: "BRE",
		pos: "Alero",
		rate: 0.69,
		availability: 0.83,
		context: 0.68,
		expectedPts: 15.6,
		selected: true,
		reasonEn: "High-minute domestic cupo with steady volume.",
		reasonEs: "Cupo nacional con muchos minutos y volumen estable.",
	},
	{
		name: "J. Pradilla",
		team: "RMB",
		pos: "Pivot",
		rate: 0.68,
		availability: 0.71,
		context: 0.88,
		expectedPts: 15.0,
		selected: true,
		reasonEn: "Title-contender win probability lifts +20% EV.",
		reasonEs: "Alta prob. de victoria impulsa el +20 % esperado.",
	},
	{
		name: "Balcerowski",
		team: "BAR",
		pos: "Pivot",
		rate: 0.66,
		availability: 0.65,
		context: 0.8,
		expectedPts: 13.0,
		selected: true,
		reasonEn: "Budget cupo unlocking cash for elite wings.",
		reasonEs: "Cupo económico que libera presupuesto para estrellas.",
	},

	// Rejected by Stage 1 / Availability (low Y: injury doubt or bench DNP risk)
	{
		name: "Duda médica A",
		team: "BKN",
		pos: "Base",
		rate: 0.81,
		availability: 0.18,
		context: 0.64,
		expectedPts: 4.1,
		selected: false,
		reasonEn: "Filtered by Stage 1: high DNP risk collapses EV.",
		reasonEs: "Descartado en Etapa 1: alto riesgo de cero DNP.",
	},
	{
		name: "Rotación corta B",
		team: "RMB",
		pos: "Alero",
		rate: 0.74,
		availability: 0.28,
		context: 0.82,
		expectedPts: 6.2,
		selected: false,
		reasonEn: "Filtered by Stage 2: <12 projected coach minutes.",
		reasonEs: "Descartado en Etapa 2: menos de 12 min proyectados.",
	},
	{
		name: "Descarte C",
		team: "BAR",
		pos: "Pivot",
		rate: 0.69,
		availability: 0.12,
		context: 0.76,
		expectedPts: 2.5,
		selected: false,
		reasonEn: "Filtered by Stage 1: zero-mass classifier flags DNP.",
		reasonEs: "Descartado en Etapa 1: clasificador marca riesgo DNP.",
	},

	// Rejected by Context / European fatigue & away underdog (low Z)
	{
		name: "Fatiga Euroliga D",
		team: "BKN",
		pos: "Alero",
		rate: 0.77,
		availability: 0.72,
		context: 0.2,
		expectedPts: 11.4,
		selected: false,
		reasonEn: "Penalized by Stage 4: 68 min in 4 days + away underdog.",
		reasonEs: "Penalizado en Etapa 4: 68 min en 4 días + visita difícil.",
	},
	{
		name: "Visitante Elo E",
		team: "AND",
		pos: "Base",
		rate: 0.71,
		availability: 0.76,
		context: 0.18,
		expectedPts: 10.8,
		selected: false,
		reasonEn: "Low win probability removes +20% bonus upside.",
		reasonEs: "Baja prob. de victoria anula el bonus del +20 %.",
	},
	{
		name: "Doble jornada F",
		team: "VAL",
		pos: "Pivot",
		rate: 0.75,
		availability: 0.64,
		context: 0.25,
		expectedPts: 11.2,
		selected: false,
		reasonEn: "Heavy 7-day European workload trims expected rate.",
		reasonEs: "Carga europea de 7 días recorta su proyección.",
	},

	// Rejected by Rate / Overpriced streak trap (low X)
	{
		name: "Racha cara G",
		team: "UNI",
		pos: "Base",
		rate: 0.34,
		availability: 0.78,
		context: 0.72,
		expectedPts: 9.6,
		selected: false,
		reasonEn: "Filtered by Stage 3: shrunk L10 PIR/min lags market price.",
		reasonEs: "Descartado en Etapa 3: tasa L10 real por debajo del precio.",
	},
	{
		name: "Volumen bajo H",
		team: "GCA",
		pos: "Alero",
		rate: 0.28,
		availability: 0.8,
		context: 0.66,
		expectedPts: 8.4,
		selected: false,
		reasonEn: "Plays heavy minutes but low per-minute valoración.",
		reasonEs: "Juega muchos minutos pero valora poco por minuto.",
	},
	{
		name: "Trampa Bróker I",
		team: "ILE",
		pos: "Pivot",
		rate: 0.38,
		availability: 0.7,
		context: 0.48,
		expectedPts: 9.1,
		selected: false,
		reasonEn: "Recent-5 price riser with weak underlying PIR/min.",
		reasonEs: "Sube de Bróker por racha corta, pero tasa real floja.",
	},
	{
		name: "Suplente J",
		team: "MAN",
		pos: "Alero",
		rate: 0.44,
		availability: 0.48,
		context: 0.42,
		expectedPts: 7.5,
		selected: false,
		reasonEn: "Mid-pack across all dimensions; dominated in ILP.",
		reasonEs: "Perfil medio en los tres ejes; dominado en el ILP.",
	},
];

const CUBE = 4.6;
const HALF = CUBE / 2;

function toWorld(p: PlayerPoint): THREE.Vector3 {
	return new THREE.Vector3(
		(p.rate - 0.5) * CUBE,
		p.availability * CUBE - HALF,
		(p.context - 0.5) * CUBE,
	);
}

function makeTextSprite(text: string, color: string): THREE.Sprite {
	const canvas = document.createElement("canvas");
	canvas.width = 512;
	canvas.height = 96;
	const ctx = canvas.getContext("2d");
	if (ctx) {
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.font = "600 28px ui-monospace, SFMono-Regular, Menlo, monospace";
		ctx.fillStyle = color;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.fillText(text, canvas.width / 2, canvas.height / 2);
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.needsUpdate = true;
	const mat = new THREE.SpriteMaterial({
		map: tex,
		transparent: true,
		depthTest: false,
	});
	const sprite = new THREE.Sprite(mat);
	sprite.scale.set(2.5, 0.47, 1);
	return sprite;
}

export default function StagedCatBoost3D({
	lang = "en",
}: StagedCatBoost3DProps) {
	const es = lang === "es";
	const hostRef = useRef<HTMLDivElement>(null);
	const [focus, setFocus] = useState<StageFocus>("all");
	const [selectedIdx, setSelectedIdx] = useState<number>(0);
	const focusRef = useRef<StageFocus>(focus);
	const selectedIdxRef = useRef<number>(selectedIdx);
	focusRef.current = focus;
	selectedIdxRef.current = selectedIdx;

	const activePlayer = PLAYERS_3D[selectedIdx] ?? PLAYERS_3D[0]!;

	useEffect(() => {
		const host = hostRef.current;
		if (!host) return;

		const reducedMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		const dark = document.documentElement.classList.contains("dark");

		const scene = new THREE.Scene();
		const width = Math.max(host.clientWidth, 320);
		const height = 370;

		const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
		camera.position.set(6.4, 4.4, 7.2);

		const renderer = new THREE.WebGLRenderer({
			antialias: true,
			alpha: true,
			powerPreference: "high-performance",
		});
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		renderer.setSize(width, height);
		renderer.domElement.style.display = "block";
		renderer.domElement.style.width = "100%";
		renderer.domElement.style.height = `${height}px`;
		host.appendChild(renderer.domElement);

		const controls = new OrbitControls(camera, renderer.domElement);
		controls.enableDamping = true;
		controls.dampingFactor = 0.06;
		controls.enablePan = false;
		controls.minDistance = 6.5;
		controls.maxDistance = 14.5;
		controls.target.set(0, -0.1, 0);
		controls.autoRotate = !reducedMotion;
		controls.autoRotateSpeed = 0.65;

		const stopAuto = () => {
			controls.autoRotate = false;
		};
		controls.addEventListener("start", stopAuto);

		// Lighting
		scene.add(new THREE.AmbientLight(0xffffff, 0.85));
		const key = new THREE.DirectionalLight(0xffffff, 0.9);
		key.position.set(6, 10, 7);
		scene.add(key);

		// Wireframe 3D bounding cube + floor grid
		const boxGeo = new THREE.BoxGeometry(CUBE, CUBE, CUBE);
		const edgesGeo = new THREE.EdgesGeometry(boxGeo);
		const edgesMat = new THREE.LineBasicMaterial({
			color: dark ? 0x3b4048 : 0xbcb3a4,
			transparent: true,
			opacity: 0.55,
		});
		const cubeWire = new THREE.LineSegments(edgesGeo, edgesMat);
		scene.add(cubeWire);

		const floorGrid = new THREE.GridHelper(
			CUBE,
			8,
			dark ? 0x3b4048 : 0xbcb3a4,
			dark ? 0x25282e : 0xd8d0c1,
		);
		floorGrid.position.y = -HALF;
		scene.add(floorGrid);

		// Colored axis lines along the bottom-back corner
		const axisDefs: [THREE.Vector3, THREE.Vector3, number][] = [
			[
				new THREE.Vector3(-HALF, -HALF, -HALF),
				new THREE.Vector3(HALF, -HALF, -HALF),
				0xf97316,
			], // X: Rate
			[
				new THREE.Vector3(-HALF, -HALF, -HALF),
				new THREE.Vector3(-HALF, HALF, -HALF),
				0x38bdf8,
			], // Y: P(play)*Min
			[
				new THREE.Vector3(-HALF, -HALF, -HALF),
				new THREE.Vector3(-HALF, -HALF, HALF),
				0x4ade80,
			], // Z: Context/Win
		];
		const axisObjs: THREE.Line[] = [];
		for (const [a, b, col] of axisDefs) {
			const g = new THREE.BufferGeometry().setFromPoints([a, b]);
			const m = new THREE.LineBasicMaterial({ color: col });
			const line = new THREE.Line(g, m);
			scene.add(line);
			axisObjs.push(line);
		}

		// 3D Axis Sprite Labels
		const sprX = makeTextSprite(
			es ? "X · Tasa PIR/min →" : "X · PIR/min rate →",
			"#f97316",
		);
		sprX.position.set(0.3, -HALF - 0.35, -HALF - 0.25);
		const sprY = makeTextSprite(
			es ? "Y · P(jugar) × Min ↑" : "Y · P(play) × Min ↑",
			"#38bdf8",
		);
		sprY.position.set(-HALF - 0.55, 0.6, -HALF - 0.1);
		const sprZ = makeTextSprite(
			es ? "Z · Descanso + P(win) →" : "Z · Rest + P(win) →",
			"#4ade80",
		);
		sprZ.position.set(-HALF - 0.3, -HALF - 0.35, 0.4);
		scene.add(sprX, sprY, sprZ);

		// Stage decision-boundary planes (translucent slices + crisp borders visible by default)
		const planeGeo = new THREE.PlaneGeometry(CUBE, CUBE);
		const planeEdgesGeo = new THREE.EdgesGeometry(planeGeo);

		const availPlaneMat = new THREE.MeshBasicMaterial({
			color: 0x38bdf8,
			transparent: true,
			opacity: 0.08,
			side: THREE.DoubleSide,
			depthWrite: false,
		});
		const availPlane = new THREE.Mesh(planeGeo, availPlaneMat);
		const availBorderMat = new THREE.LineBasicMaterial({
			color: 0x38bdf8,
			transparent: true,
			opacity: 0.45,
		});
		availPlane.add(new THREE.LineSegments(planeEdgesGeo, availBorderMat));
		availPlane.rotation.x = -Math.PI / 2;
		availPlane.position.y = 0.55 * CUBE - HALF; // P(play)*Min threshold
		scene.add(availPlane);

		const ratePlaneMat = new THREE.MeshBasicMaterial({
			color: 0xf97316,
			transparent: true,
			opacity: 0.08,
			side: THREE.DoubleSide,
			depthWrite: false,
		});
		const ratePlane = new THREE.Mesh(planeGeo, ratePlaneMat);
		const rateBorderMat = new THREE.LineBasicMaterial({
			color: 0xf97316,
			transparent: true,
			opacity: 0.45,
		});
		ratePlane.add(new THREE.LineSegments(planeEdgesGeo, rateBorderMat));
		ratePlane.rotation.y = Math.PI / 2;
		ratePlane.position.x = (0.58 - 0.5) * CUBE; // Rate threshold
		scene.add(ratePlane);

		const ctxPlaneMat = new THREE.MeshBasicMaterial({
			color: 0x4ade80,
			transparent: true,
			opacity: 0.08,
			side: THREE.DoubleSide,
			depthWrite: false,
		});
		const ctxPlane = new THREE.Mesh(planeGeo, ctxPlaneMat);
		const ctxBorderMat = new THREE.LineBasicMaterial({
			color: 0x4ade80,
			transparent: true,
			opacity: 0.45,
		});
		ctxPlane.add(new THREE.LineSegments(planeEdgesGeo, ctxBorderMat));
		ctxPlane.position.z = (0.55 - 0.5) * CUBE; // Context/win threshold
		scene.add(ctxPlane);

		// Player 3D spheres + vertical stems to the floor
		const sphereGeo = new THREE.SphereGeometry(0.14, 20, 20);
		const ringGeo = new THREE.RingGeometry(0.19, 0.25, 28);
		const ringMat = new THREE.MeshBasicMaterial({
			color: 0xffffff,
			side: THREE.DoubleSide,
		});
		const highlightRing = new THREE.Mesh(ringGeo, ringMat);
		scene.add(highlightRing);

		const sphereMeshes: THREE.Mesh[] = [];
		const stemLines: THREE.Line[] = [];

		PLAYERS_3D.forEach((p, idx) => {
			const pos = toWorld(p);
			const mat = new THREE.MeshStandardMaterial({
				color: p.selected ? 0xf97316 : dark ? 0x64748b : 0x78716c,
				emissive: p.selected ? 0x9a3412 : 0x000000,
				emissiveIntensity: p.selected ? 0.35 : 0,
				roughness: 0.35,
				metalness: 0.1,
				transparent: true,
				opacity: p.selected ? 1 : 0.72,
			});
			const mesh = new THREE.Mesh(sphereGeo, mat);
			mesh.position.copy(pos);
			mesh.userData = { idx };
			if (p.selected) mesh.scale.setScalar(1.18);
			scene.add(mesh);
			sphereMeshes.push(mesh);

			// Vertical drop-stem to floor so 3D depth is unmistakable
			const stemGeo = new THREE.BufferGeometry().setFromPoints([
				pos,
				new THREE.Vector3(pos.x, -HALF, pos.z),
			]);
			const stemMat = new THREE.LineBasicMaterial({
				color: p.selected ? 0xf97316 : 0x64748b,
				transparent: true,
				opacity: p.selected ? 0.45 : 0.2,
			});
			const stem = new THREE.Line(stemGeo, stemMat);
			scene.add(stem);
			stemLines.push(stem);
		});

		// Raycaster for clicking any 3D player dot
		const raycaster = new THREE.Raycaster();
		const pointer = new THREE.Vector2();
		const onPointerDown = (ev: PointerEvent) => {
			const rect = renderer.domElement.getBoundingClientRect();
			pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
			pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
			raycaster.setFromCamera(pointer, camera);
			const hits = raycaster.intersectObjects(sphereMeshes, false);
			if (hits[0]?.object?.userData?.idx !== undefined) {
				setSelectedIdx(hits[0].object.userData.idx as number);
			}
		};
		renderer.domElement.addEventListener("pointerdown", onPointerDown);

		let visible = true;
		let rafId = 0;
		const observer = new IntersectionObserver(
			(entries) => {
				visible = Boolean(entries[0]?.isIntersecting);
			},
			{ threshold: 0.05 },
		);
		observer.observe(host);

		const onResize = () => {
			const w = Math.max(host.clientWidth, 300);
			camera.aspect = w / height;
			camera.updateProjectionMatrix();
			renderer.setSize(w, height);
		};
		window.addEventListener("resize", onResize);

		const animate = () => {
			rafId = window.requestAnimationFrame(animate);
			if (!visible) return;

			const f = focusRef.current;
			availPlane.visible = f === "all" || f === "availability";
			ratePlane.visible = f === "all" || f === "rate";
			ctxPlane.visible = f === "all" || f === "context";

			availPlaneMat.opacity = f === "availability" ? 0.18 : 0.08;
			ratePlaneMat.opacity = f === "rate" ? 0.18 : 0.08;
			ctxPlaneMat.opacity = f === "context" ? 0.18 : 0.08;
			availBorderMat.opacity = f === "availability" ? 0.85 : 0.4;
			rateBorderMat.opacity = f === "rate" ? 0.85 : 0.4;
			ctxBorderMat.opacity = f === "context" ? 0.85 : 0.4;

			// Dim points outside active stage cut so each CatBoost dimension stands out
			sphereMeshes.forEach((mesh, i) => {
				const p = PLAYERS_3D[i]!;
				const mat = mesh.material as THREE.MeshStandardMaterial;
				let passes = true;
				if (f === "availability") passes = p.availability >= 0.55;
				if (f === "rate") passes = p.rate >= 0.58;
				if (f === "context") passes = p.context >= 0.55;
				mat.opacity = f === "all" ? (p.selected ? 1 : 0.72) : passes ? 1 : 0.16;
			});

			// Billboard selection ring onto active player
			const selPos = toWorld(PLAYERS_3D[selectedIdxRef.current]!);
			highlightRing.position.copy(selPos);
			highlightRing.quaternion.copy(camera.quaternion);

			controls.update();
			renderer.render(scene, camera);
		};
		animate();

		return () => {
			window.cancelAnimationFrame(rafId);
			window.removeEventListener("resize", onResize);
			renderer.domElement.removeEventListener("pointerdown", onPointerDown);
			controls.removeEventListener("start", stopAuto);
			observer.disconnect();
			controls.dispose();
			boxGeo.dispose();
			edgesGeo.dispose();
			edgesMat.dispose();
			floorGrid.geometry.dispose();
			(floorGrid.material as THREE.Material).dispose();
			planeGeo.dispose();
			planeEdgesGeo.dispose();
			availPlaneMat.dispose();
			availBorderMat.dispose();
			ratePlaneMat.dispose();
			rateBorderMat.dispose();
			ctxPlaneMat.dispose();
			ctxBorderMat.dispose();
			sphereGeo.dispose();
			ringGeo.dispose();
			ringMat.dispose();
			for (const l of axisObjs) {
				l.geometry.dispose();
				(l.material as THREE.Material).dispose();
			}
			for (const s of [sprX, sprY, sprZ]) {
				s.material.map?.dispose();
				s.material.dispose();
			}
			for (const m of sphereMeshes) (m.material as THREE.Material).dispose();
			for (const l of stemLines) {
				l.geometry.dispose();
				(l.material as THREE.Material).dispose();
			}
			renderer.dispose();
			renderer.domElement.remove();
		};
	}, [es]);

	return (
		<figure className="not-prose my-10 border-y border-border/60 py-7">
			{/* Header & Stage Slice Switcher */}
			<div className="flex flex-wrap items-baseline justify-between gap-4 mb-4">
				<div>
					<div className="font-sans text-sm font-medium text-foreground">
						{es
							? "Espacio 3D de CatBoost por etapas · Las tres dimensiones que separan fichajes de trampas"
							: "3D Staged CatBoost feature space · Three dimensions separating picks from traps"}
					</div>
					<div className="font-sans text-[11px] text-muted-foreground mt-0.5">
						{es
							? "Arrastra para girar · Pulsa cualquier esfera o corta el cubo por cada etapa del modelo"
							: "Drag to orbit · Click any sphere or slice the cube by each CatBoost stage"}
					</div>
				</div>

				<div
					role="tablist"
					aria-label={es ? "Cortar por dimensión" : "Slice by dimension"}
					className="flex flex-wrap items-center gap-4 border-b border-border/50"
				>
					{(
						[
							["all", es ? "3D completo" : "Full 3D"],
							["availability", es ? "Y · P(jugar)/Min" : "Y · P(play)/Min"],
							["rate", es ? "X · Tasa PIR/min" : "X · PIR/min"],
							["context", es ? "Z · Descanso/+20%" : "Z · Rest/+20%"],
						] as const
					).map(([id, label]) => {
						const active = focus === id;
						return (
							<button
								key={id}
								type="button"
								role="tab"
								aria-selected={active}
								onClick={() => setFocus(id)}
								className={`pb-2 min-h-[36px] font-sans text-[11px] font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
									active
										? "border-[var(--sm-orange)] text-foreground font-semibold"
										: "border-transparent text-muted-foreground hover:text-foreground"
								}`}
							>
								{label}
							</button>
						);
					})}
				</div>
			</div>

			{/* 3D Canvas + Selected Player 3-Axis Breakdown */}
			<div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
				<div className="lg:col-span-8 relative rounded-md border border-border/60 bg-muted/15 dark:bg-[#15171a] overflow-hidden">
					<div
						ref={hostRef}
						role="img"
						className="w-full h-[370px] cursor-grab active:cursor-grabbing"
						aria-label={
							es
								? "Espacio interactivo 3D con las dimensiones de cada aspecto de CatBoost"
								: "Interactive 3D feature space of CatBoost dimensions"
						}
					/>
					<div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 font-sans text-[10.5px] text-muted-foreground bg-background/80 backdrop-blur-sm px-2.5 py-1 rounded-sm border border-border/60">
						<span className="inline-flex items-center gap-1.5 text-foreground">
							<span className="w-2.5 h-2.5 rounded-full bg-[var(--sm-orange)] inline-block" />
							{es ? "Elegido por ILP (10)" : "Selected by ILP (10)"}
						</span>
						<span className="inline-flex items-center gap-1.5">
							<span className="w-2 h-2 rounded-full bg-slate-500 inline-block" />
							{es ? "Descartado por alguna etapa" : "Filtered by a stage"}
						</span>
					</div>
				</div>

				{/* Right panel: active player's coordinates across all 3 CatBoost dimensions */}
				<div className="lg:col-span-4 divide-y divide-border/50">
					<div className="pb-4">
						<div className="flex items-baseline justify-between gap-2">
							<span className="font-sans text-sm font-semibold text-foreground">
								{activePlayer.name}
							</span>
							<span
								className={`font-sans text-[10.5px] font-semibold uppercase ${
									activePlayer.selected
										? "text-[var(--sm-orange)]"
										: "text-muted-foreground"
								}`}
							>
								{activePlayer.selected
									? es
										? "Fichado"
										: "Picked"
									: es
										? "Descartado"
										: "Filtered"}
							</span>
						</div>
						<div className="font-sans text-[11px] text-muted-foreground mt-0.5">
							{activePlayer.team} · {activePlayer.pos} ·{" "}
							<span className="text-foreground font-semibold tabular-nums">
								{activePlayer.expectedPts.toFixed(1)} pts {es ? "esp." : "exp."}
							</span>
						</div>
						<p className="font-sans text-xs text-muted-foreground leading-relaxed mt-2 m-0">
							{es ? activePlayer.reasonEs : activePlayer.reasonEn}
						</p>
					</div>

					{/* 3 Dimension Bars */}
					<div className="py-4 space-y-3 font-sans text-[11px]">
						{[
							{
								label: es ? "X · Tasa PIR/min (L10)" : "X · PIR/min rate (L10)",
								val: activePlayer.rate,
								color: "#f97316",
							},
							{
								label: es ? "Y · P(jugar) × Minutos" : "Y · P(play) × Minutes",
								val: activePlayer.availability,
								color: "#38bdf8",
							},
							{
								label: es
									? "Z · Descanso + P(win) +20%"
									: "Z · Rest + P(win) +20%",
								val: activePlayer.context,
								color: "#4ade80",
							},
						].map((dim) => (
							<div key={dim.label} className="space-y-1">
								<div className="flex justify-between text-muted-foreground">
									<span>{dim.label}</span>
									<span className="text-foreground font-semibold tabular-nums">
										{Math.round(dim.val * 100)}
									</span>
								</div>
								<div className="h-1.5 bg-muted/50 rounded-sm overflow-hidden">
									<div
										className="h-full rounded-sm transition-all duration-300"
										style={{
											width: `${dim.val * 100}%`,
											background: dim.color,
										}}
									/>
								</div>
							</div>
						))}
					</div>

					{/* Quick player selector */}
					<div className="pt-4">
						<div className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground mb-2">
							{es ? "Inspeccionar perfiles clave" : "Inspect key profiles"}
						</div>
						<div className="flex flex-wrap gap-1.5">
							{[0, 1, 5, 10, 13, 16].map((idx) => {
								const p = PLAYERS_3D[idx]!;
								const isCur = idx === selectedIdx;
								return (
									<button
										key={p.name}
										type="button"
										onClick={() => setSelectedIdx(idx)}
										className={`px-2 py-1 rounded-sm font-sans text-[10px] border transition-colors cursor-pointer ${
											isCur
												? "border-[var(--sm-orange)] text-foreground bg-[var(--sm-orange)]/10"
												: "border-border/60 text-muted-foreground hover:text-foreground"
										}`}
									>
										{p.name}
									</button>
								);
							})}
						</div>
					</div>
				</div>
			</div>

			<figcaption className="mt-4 pt-3 border-t border-border/40 font-sans text-[11px] text-muted-foreground leading-relaxed">
				{es
					? "Solo los jugadores que superan simultáneamente los tres cortes de CatBoost (tasa personal en X, disponibilidad y minutos en Y, y descanso más probabilidad de victoria en Z) entran en la esquina superior naranja donde el ILP construye la plantilla."
					: "Only players clearing all three CatBoost cuts simultaneously (personal rate on X, availability and minutes on Y, and rest plus win probability on Z) land in the upper orange corner where the ILP builds the roster."}
			</figcaption>
		</figure>
	);
}
