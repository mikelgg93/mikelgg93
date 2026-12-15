import { useEffect, useId, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

interface StagedCatBoost3DProps {
	lang?: "en" | "es";
}

// Staged CatBoost expected-points surface:
// E[Pts] = P(play) * (V + 0.2 * P(win) * max(V, 0))
function stagedExpectedPoints(v: number, pWin: number, pPlay: number): number {
	const vPos = Math.max(v, 0);
	return pPlay * (v + 0.2 * pWin * vPos);
}

// Naive linear plane approximation (misses the V=0 kink)
function linearApproxPoints(v: number, pWin: number, pPlay: number): number {
	return pPlay * (1.095 * v + 1.8 * (pWin - 0.5));
}

const SEG_V = 44;
const SEG_W = 28;
const V_MIN = -8;
const V_MAX = 32;
const SPAN_X = 6.4;
const SPAN_Z = 4.6;
const Y_SCALE = 0.095;

export default function StagedCatBoost3D({
	lang = "en",
}: StagedCatBoost3DProps) {
	const es = lang === "es";
	const sliderId = useId();
	const hostRef = useRef<HTMLDivElement>(null);
	const [pPlay, setPPlay] = useState<number>(0.92);
	const [showLinear, setShowLinear] = useState<boolean>(true);
	const pPlayRef = useRef<number>(pPlay);
	const showLinearRef = useRef<boolean>(showLinear);
	pPlayRef.current = pPlay;
	showLinearRef.current = showLinear;

	// Sample player callout at V = 20, P(win) = 0.75
	const samplePts = stagedExpectedPoints(20, 0.75, pPlay);
	const sampleBonus = pPlay * 0.2 * 0.75 * 20;

	useEffect(() => {
		const host = hostRef.current;
		if (!host) return;

		const reducedMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;

		const isDark = () => document.documentElement.classList.contains("dark");

		const scene = new THREE.Scene();
		const width = Math.max(host.clientWidth, 320);
		const height = 340;

		const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
		camera.position.set(-4.6, 6.2, 7.8);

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
		controls.minDistance = 6.2;
		controls.maxDistance = 15;
		controls.maxPolarAngle = Math.PI * 0.48;
		controls.target.set(0.3, 0.9, 0);
		controls.autoRotate = !reducedMotion;
		controls.autoRotateSpeed = 0.7;

		const stopAutoRotate = () => {
			controls.autoRotate = false;
		};
		controls.addEventListener("start", stopAutoRotate);

		// Lighting
		const amb = new THREE.AmbientLight(0xffffff, 0.8);
		const dir = new THREE.DirectionalLight(0xffffff, 0.95);
		dir.position.set(6, 12, 8);
		const rim = new THREE.DirectionalLight(0xf97316, 0.45);
		rim.position.set(-7, 5, -6);
		scene.add(amb, dir, rim);

		// Base reference grid at y = 0
		const grid = new THREE.GridHelper(6.6, 10, 0x4b5563, 0x2a2d32);
		grid.position.y = 0;
		const gridMat = grid.material as THREE.Material;
		gridMat.transparent = true;
		gridMat.opacity = isDark() ? 0.38 : 0.25;
		scene.add(grid);

		// Staged CatBoost 3D surface geometry
		const surfGeo = new THREE.BufferGeometry();
		const vertCount = (SEG_V + 1) * (SEG_W + 1);
		const positions = new Float32Array(vertCount * 3);
		const colors = new Float32Array(vertCount * 3);
		const indices: number[] = [];

		for (let iw = 0; iw < SEG_W; iw++) {
			for (let iv = 0; iv < SEG_V; iv++) {
				const a = iw * (SEG_V + 1) + iv;
				const b = a + 1;
				const c = a + (SEG_V + 1);
				const d = c + 1;
				indices.push(a, c, b, b, c, d);
			}
		}

		surfGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
		surfGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
		surfGeo.setIndex(indices);

		const surfMat = new THREE.MeshStandardMaterial({
			vertexColors: true,
			roughness: 0.42,
			metalness: 0.08,
			side: THREE.DoubleSide,
		});
		const surfMesh = new THREE.Mesh(surfGeo, surfMat);
		scene.add(surfMesh);

		// Subtle wireframe overlay on staged surface for topological clarity
		const wireMat = new THREE.MeshBasicMaterial({
			color: 0xffffff,
			wireframe: true,
			transparent: true,
			opacity: 0.09,
		});
		const wireMesh = new THREE.Mesh(surfGeo, wireMat);
		scene.add(wireMesh);

		// Glowing basketball-orange ridge line along the V = 0 kink
		const kinkPositions = new Float32Array((SEG_W + 1) * 3);
		const kinkGeo = new THREE.BufferGeometry();
		kinkGeo.setAttribute(
			"position",
			new THREE.BufferAttribute(kinkPositions, 3),
		);
		const kinkMat = new THREE.LineBasicMaterial({ color: 0xf97316 });
		const kinkLine = new THREE.Line(kinkGeo, kinkMat);
		scene.add(kinkLine);

		// Naive flat linear regression comparison plane
		const linGeo = new THREE.BufferGeometry();
		const linPos = new Float32Array(vertCount * 3);
		linGeo.setAttribute("position", new THREE.BufferAttribute(linPos, 3));
		linGeo.setIndex(indices);
		const linMat = new THREE.MeshBasicMaterial({
			color: 0x94a3b8,
			wireframe: true,
			transparent: true,
			opacity: 0.22,
		});
		const linMesh = new THREE.Mesh(linGeo, linMat);
		scene.add(linMesh);

		const cNeg = new THREE.Color("#475569");
		const cMid = new THREE.Color("#c2410c");
		const cTop = new THREE.Color("#fb923c");
		const tmpCol = new THREE.Color();

		const updateSurface = (pp: number) => {
			const posAttr = surfGeo.getAttribute("position") as THREE.BufferAttribute;
			const colAttr = surfGeo.getAttribute("color") as THREE.BufferAttribute;
			const linAttr = linGeo.getAttribute("position") as THREE.BufferAttribute;
			const kinkAttr = kinkGeo.getAttribute(
				"position",
			) as THREE.BufferAttribute;

			let ptr = 0;
			for (let iw = 0; iw <= SEG_W; iw++) {
				const pWin = iw / SEG_W;
				const z = (pWin - 0.5) * SPAN_Z;
				for (let iv = 0; iv <= SEG_V; iv++) {
					const tV = iv / SEG_V;
					const v = V_MIN + tV * (V_MAX - V_MIN);
					const x = (tV - 0.5) * SPAN_X;
					const pts = stagedExpectedPoints(v, pWin, pp);
					const y = pts * Y_SCALE;

					posAttr.setXYZ(ptr, x, y, z);
					linAttr.setXYZ(ptr, x, linearApproxPoints(v, pWin, pp) * Y_SCALE, z);

					if (v < 0) {
						tmpCol.copy(cNeg);
					} else {
						const norm = Math.min(1, pts / 34);
						tmpCol.copy(cMid).lerp(cTop, norm);
					}
					colAttr.setXYZ(ptr, tmpCol.r, tmpCol.g, tmpCol.b);
					ptr++;
				}
				const xZero = ((0 - V_MIN) / (V_MAX - V_MIN) - 0.5) * SPAN_X;
				kinkAttr.setXYZ(iw, xZero, 0.03, z);
			}

			posAttr.needsUpdate = true;
			colAttr.needsUpdate = true;
			linAttr.needsUpdate = true;
			kinkAttr.needsUpdate = true;
			surfGeo.computeVertexNormals();
		};

		let lastPPlay = -1;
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

			if (lastPPlay !== pPlayRef.current) {
				lastPPlay = pPlayRef.current;
				updateSurface(lastPPlay);
			}
			linMesh.visible = showLinearRef.current;
			controls.update();
			renderer.render(scene, camera);
		};
		updateSurface(pPlayRef.current);
		animate();

		return () => {
			window.cancelAnimationFrame(rafId);
			window.removeEventListener("resize", onResize);
			controls.removeEventListener("start", stopAutoRotate);
			observer.disconnect();
			controls.dispose();
			surfGeo.dispose();
			surfMat.dispose();
			wireMat.dispose();
			kinkGeo.dispose();
			kinkMat.dispose();
			linGeo.dispose();
			linMat.dispose();
			grid.geometry.dispose();
			gridMat.dispose();
			renderer.dispose();
			renderer.domElement.remove();
		};
	}, []);

	return (
		<figure className="not-prose my-10 border-y border-border/60 py-7">
			{/* Header & interactive controls */}
			<div className="flex flex-wrap items-baseline justify-between gap-4 mb-4">
				<div>
					<div className="font-sans text-sm font-medium text-foreground">
						{es
							? "Superficie 3D de CatBoost por etapas · El quiebro del +20 % y la masa en cero"
							: "3D Staged CatBoost surface · The +20% victory crease and DNP zero scaling"}
					</div>
					<div className="font-mono text-[11px] text-muted-foreground mt-0.5">
						{es
							? "Arrastra para girar · Eje X = Valoración V (−8..+32) · Eje Z = P(victoria) · Altura Y = Puntos esperados"
							: "Drag to orbit · X = Raw PIR (−8..+32) · Z = P(win) · Height Y = Expected points"}
					</div>
				</div>

				<label className="inline-flex items-center gap-2 font-mono text-[11px] text-muted-foreground cursor-pointer select-none">
					<input
						type="checkbox"
						checked={showLinear}
						onChange={(e) => setShowLinear(e.target.checked)}
						className="accent-[var(--sm-orange)]"
					/>
					<span>
						{es
							? "Malla de regresión lineal plana"
							: "Flat linear regression mesh"}
					</span>
				</label>
			</div>

			{/* 3D WebGL Canvas */}
			<div className="relative rounded-md border border-border/60 bg-muted/15 dark:bg-[#15171a] overflow-hidden">
				<div
					ref={hostRef}
					role="img"
					className="w-full h-[340px] cursor-grab active:cursor-grabbing"
					aria-label={
						es
							? "Superficie interactiva 3D del modelo CatBoost por etapas"
							: "Interactive 3D surface of the staged CatBoost model"
					}
				/>

				{/* Subtle floating stage callout */}
				<div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-1.5">
					{[
						es ? "1. P(jugar)" : "1. P(play)",
						es ? "2. Min ≤ 200" : "2. Min ≤ 200",
						es ? "3. Val. bruta V" : "3. Raw PIR V",
						es ? "4. +20% V⁺ × P(win)" : "4. +20% V⁺ × P(win)",
					].map((label, idx) => (
						<span
							key={label}
							className={`px-2 py-0.5 rounded-sm font-mono text-[10px] backdrop-blur-sm border ${
								idx === 3
									? "bg-[var(--sm-orange)]/15 border-[var(--sm-orange)]/50 text-[var(--sm-orange)] font-semibold"
									: "bg-background/75 border-border/60 text-muted-foreground"
							}`}
						>
							{label}
						</span>
					))}
				</div>

				{/* Live sample readout bottom-right */}
				<div className="pointer-events-none absolute bottom-3 right-3 px-2.5 py-1.5 rounded-sm bg-background/80 backdrop-blur-sm border border-border/60 font-mono text-[10.5px] tabular-nums text-muted-foreground">
					<span>V=20 · P(win)=75% → </span>
					<span className="text-[var(--sm-orange)] font-semibold">
						{samplePts.toFixed(1)} pts
					</span>
					<span className="hidden sm:inline">
						{" "}
						(+{sampleBonus.toFixed(1)} bonus)
					</span>
				</div>
			</div>

			{/* Stage 1 P(play) live slider */}
			<div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
				<div className="flex items-center gap-3 flex-1 max-w-md">
					<label
						htmlFor={sliderId}
						className="font-mono text-[11px] text-muted-foreground whitespace-nowrap"
					>
						{es ? "Etapa 1 · P(jugar)" : "Stage 1 · P(play)"}
					</label>
					<input
						id={sliderId}
						type="range"
						min={0}
						max={1}
						step={0.02}
						value={pPlay}
						onChange={(e) => setPPlay(Number(e.target.value))}
						className="w-full h-7 accent-[var(--sm-orange)] cursor-pointer"
					/>
					<span className="font-mono text-xs font-semibold text-[var(--sm-orange)] tabular-nums w-11 text-right">
						{Math.round(pPlay * 100)}%
					</span>
				</div>

				<div className="flex items-center gap-4 font-mono text-[11px] text-muted-foreground">
					<span className="inline-flex items-center gap-1.5">
						<span className="w-2.5 h-2.5 rounded-full bg-[var(--sm-orange)] inline-block" />
						{es ? "V > 0 (+20 % si gana)" : "V > 0 (+20% if win)"}
					</span>
					<span className="inline-flex items-center gap-1.5">
						<span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block" />
						{es ? "V < 0 (sin castigo extra)" : "V < 0 (no extra penalty)"}
					</span>
				</div>
			</div>

			<figcaption className="mt-4 pt-3 border-t border-border/40 font-mono text-[11px] text-muted-foreground leading-relaxed">
				{es
					? "Fíjate en la arista naranja en V = 0: cuando el equipo gana (eje Z), la superficie se levanta un +20 % solo en la mitad positiva. Una regresión lineal en un solo paso (malla gris) aplana ese quiebro y mezcla la probabilidad de lesión P(jugar) con la valoración."
					: "Notice the orange crease at V = 0: as team win probability rises (Z-axis), the surface lifts by +20% exclusively on the positive half. A single-stage linear regression (gray wireframe) flattens that kink and blurs injury risk P(play) with raw PIR."}
			</figcaption>
		</figure>
	);
}
