import "../lens/lens.css";
import "../retina/retina.css";
import "./motility.css";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createLensScene } from "../lens/lensScene";
import { CUP_CENTRE_Z } from "../retina/retinaModel";
import {
	createExtraocularMuscles,
	createMotilityEye,
} from "./motilityGeometry";
import {
	gazeGridIndices,
	gazePose,
	gazeTargets,
	highlightedMuscles,
	type MuscleId,
	type MuscleSelection,
	muscles,
} from "./motilityModel";
import {
	advance,
	anatomy,
	type Condition,
	equilibrium,
	evaluate,
	mechanicalState,
	musclePath,
	orientation,
	recruitment,
} from "./orbitalMechanics";

const conditions = [
	["baseline", "Baseline", "Referencia"],
	["lr-weakness", "LR weakness (CN VI)", "Debilidad LR (Par VI)"],
	["so-weakness", "SO weakness (CN IV)", "Debilidad SO (Par IV)"],
	["ir-restriction", "IR restriction", "Restricción IR"],
] as const;

const muscleGroups = [
	["horizontal", "Horizontal pair", "Par horizontal"],
	["vertical", "Vertical recti", "Rectos verticales"],
	["obliques", "Obliques", "Oblicuos"],
	["all", "All six", "Los seis"],
] as const;

function createForceArrow(
	dir: THREE.Vector3,
	origin: THREE.Vector3,
	length: number,
) {
	const group = new THREE.Group();
	const headLen = Math.min(1.6, length * 0.28);
	const shaftLen = Math.max(0.2, length - headLen);
	const mat = new THREE.MeshStandardMaterial({
		color: 0xe6be78,
		roughness: 0.35,
		metalness: 0.12,
		transparent: true,
		opacity: 0.92,
		depthTest: false,
		depthWrite: false,
	});
	const shaft = new THREE.Mesh(
		new THREE.CylinderGeometry(0.14, 0.14, shaftLen, 10),
		mat,
	);
	shaft.position.y = shaftLen / 2;
	shaft.renderOrder = 20;
	const head = new THREE.Mesh(new THREE.ConeGeometry(0.42, headLen, 14), mat);
	head.position.y = shaftLen + headLen / 2;
	head.renderOrder = 20;
	group.add(shaft, head);
	group.position.copy(origin);
	group.quaternion.setFromUnitVectors(
		new THREE.Vector3(0, 1, 0),
		dir.clone().normalize(),
	);
	return group;
}

function initialMeasurements(es: boolean) {
	const q = new THREE.Quaternion();
	const cmd = recruitment(q).activation;
	const eq = equilibrium(cmd, "baseline", q);
	return {
		summary: `H 0.0° · V 0.0° · ${es ? "Torsión" : "Torsion"} 0.0°`,
		forces: Object.fromEntries(
			muscles.map((m) => [m.id, eq.forces[m.id].total]),
		) as Record<MuscleId, number>,
	};
}

export default function ExtraocularDemo({
	lang = "en",
	motion = false,
}: {
	lang?: "en" | "es";
	motion?: boolean;
}) {
	const es = lang === "es",
		mount = useRef<HTMLDivElement>(null);
	const [measurements, setMeasurements] = useState<{
		summary: string;
		forces: Record<MuscleId, number>;
	}>(() => initialMeasurements(es));
	const viewRef = useRef<ReturnType<typeof createLensScene> | null>(null);
	const [selected, setSelected] = useState<MuscleSelection>(
			motion ? "all" : "horizontal",
		),
		[target, setTarget] = useState(0),
		[condition, setCondition] = useState<Condition>("baseline"),
		[error, setError] = useState(false);
	const params = useRef({ selected, target, condition });

	useEffect(() => {
		params.current = { selected, target, condition };
		viewRef.current?.invalidate();
	}, [selected, target, condition]);

	useEffect(() => {
		if (!mount.current) return;
		setError(false);
		let view: ReturnType<typeof createLensScene>;
		try {
			view = createLensScene(mount.current, motion ? 115 : 88, lang);
		} catch {
			setError(true);
			return;
		}
		viewRef.current = view;
		view.camera.far = 400;
		view.camera.updateProjectionMatrix();
		view.camera.position.set(
			motion ? 0 : 54,
			motion ? 8 : 28,
			motion ? 112 : -8,
		);
		view.controls.target.set(0, 0, -14);
		view.scene.traverse((o) => {
			if (o instanceof THREE.Light) o.intensity *= 0.8;
		});
		// Subtle cool-warm rim light to separate posterior muscle bellies & annulus.
		const rimLight = new THREE.DirectionalLight(0xffe9d6, 0.55);
		rimLight.position.set(-45, 25, -80);
		view.scene.add(rimLight);

		const identity = new THREE.Quaternion();
		const baselineCmd = recruitment(identity).activation;
		const eyes = Array.from({ length: motion ? 2 : 1 }, (_, i) => {
			const orbit = new THREE.Group();
			orbit.position.x = motion ? (i === 0 ? -32 : 32) : 0;
			if (i === 1) orbit.scale.x = -1;
			const pivot = new THREE.Group();
			pivot.position.z = CUP_CENTRE_Z;
			pivot.add(createMotilityEye());
			orbit.add(pivot);
			const apparatus = createExtraocularMuscles();
			orbit.add(apparatus.group);
			view.scene.add(orbit);
			return {
				pivot,
				apparatus,
				goal: new THREE.Quaternion(),
				dynamics: mechanicalState(identity, baselineCmd),
				command: baselineCmd,
				previous: new THREE.Quaternion(),
				dirty: true,
			};
		});

		const arrows = motion
			? []
			: (() => {
					const reference = evaluate(identity, baselineCmd);
					return muscles.map((m) => {
						const path = musclePath(m.id, identity);
						const arrow = createForceArrow(
							path.direction,
							anatomy[m.id].insertion
								.clone()
								.add(new THREE.Vector3(0, 0, CUP_CENTRE_Z)),
							reference.forces[m.id].total * 35,
						);
						view.scene.add(arrow);
						return { id: m.id, arrow };
					});
				})();

		let key = "",
			report: object = {},
			lastMuscle: MuscleSelection | null = null;

		view.onReset(() => {
			setSelected(motion ? "all" : "horizontal");
			setTarget(0);
			setCondition("baseline");
			params.current = {
				selected: motion ? "all" : "horizontal",
				target: 0,
				condition: "baseline",
			};
			key = "";
		});

		view.start((dt, reduced) => {
			const p = params.current,
				newKey = `${p.target}/${p.condition}`;
			const fov = view.camera.aspect < 1.2 ? 52 : 35;
			if (view.camera.fov !== fov) {
				view.camera.fov = fov;
				view.camera.updateProjectionMatrix();
			}
			if (newKey !== key) {
				key = newKey;
				const gaze = gazeTargets[p.target] ?? gazeTargets[0];
				const targetQ = gazePose(motion ? gaze.h : 0, motion ? gaze.v : 0),
					rightCommand = recruitment(targetQ);
				const right = equilibrium(
					rightCommand.activation,
					motion ? p.condition : "baseline",
					targetQ,
				);
				let leftResult: ReturnType<typeof equilibrium> | null = null;
				let leftCmd: ReturnType<typeof recruitment> | null = null;
				if (motion) {
					const leftTarget = gazePose(-gaze.h, gaze.v);
					leftCmd = recruitment(leftTarget);
					leftResult = equilibrium(leftCmd.activation, "baseline", leftTarget);
				}
				const valid =
					right.converged &&
					rightCommand.residual < 1e-7 &&
					(!motion ||
						Boolean(
							leftResult?.converged &&
								leftCmd !== null &&
								leftCmd.residual < 1e-7,
						));
				if (valid) {
					eyes[0]!.goal.copy(right.q);
					eyes[0]!.command = rightCommand.activation;
					if (eyes[1] && leftResult && leftCmd) {
						eyes[1].command = leftCmd.activation;
						eyes[1].goal.copy(leftResult.q);
					}
				}
				const angles = orientation(right.q),
					desired = orientation(targetQ);
				report = {
					model:
						"Binocular muscle-force equilibrium and step-response dynamics; fixed pulleys; no pulse-step saccade generator",
					condition: p.condition,
					targetDeg: { h: gaze.h, v: gaze.v },
					right: {
						...angles,
						activation: rightCommand.activation,
						forces: right.forces,
						residualNm: right.torque.length(),
						converged: right.converged,
					},
					...(leftResult
						? {
								left: {
									...orientation(leftResult.q),
									residualNm: leftResult.torque.length(),
									converged: leftResult.converged,
								},
							}
						: {}),
					controllerResidualNm: rightCommand.residual,
					interocularDistanceMm: 64,
				};
				if (motion)
					setMeasurements({
						summary: valid
							? `H ${(angles.horizontal - desired.horizontal).toFixed(1)}° · V ${(angles.vertical - desired.vertical).toFixed(1)}° · ${es ? "Torsión" : "Torsion"} ${(angles.torsion - desired.torsion).toFixed(1)}°`
							: es
								? "No se encontró un equilibrio fiable."
								: "No reliable equilibrium found.",
						forces: Object.fromEntries(
							muscles.map((m) => [m.id, right.forces[m.id].total]),
						) as Record<MuscleId, number>,
					});
			}
			let animating = false;
			for (const [index, eye] of eyes.entries()) {
				if (reduced || !motion) {
					eye.dynamics = mechanicalState(eye.goal, eye.command);
				} else
					advance(
						eye.dynamics,
						eye.command,
						index === 0 ? p.condition : "baseline",
						dt,
					);
				eye.pivot.quaternion.copy(eye.dynamics.q);
				if (
					eye.pivot.quaternion.angleTo(eye.goal) > 1e-4 ||
					eye.dynamics.omega.length() > 1e-4
				)
					animating = true;
				if (
					eye.dirty ||
					Math.abs(eye.previous.dot(eye.pivot.quaternion)) < 1 - 1e-10 ||
					p.selected !== lastMuscle
				) {
					eye.apparatus.update(eye.pivot.quaternion, p.selected);
					eye.previous.copy(eye.pivot.quaternion);
					eye.dirty = false;
				}
			}
			for (const item of arrows)
				item.arrow.visible = highlightedMuscles(p.selected).includes(item.id);
			lastMuscle = p.selected;
			return {
				animating,
				state: {
					...report,
					currentEyes: eyes.map((e) => ({
						...orientation(e.dynamics.q),
						angularVelocityRadS: e.dynamics.omega.toArray(),
					})),
					selectedMuscle: p.selected,
					displayTransition: animating
						? "Integrating muscle torque, inertia and damping"
						: "Settled",
				},
			};
		});
		return () => {
			viewRef.current = null;
			view.dispose();
		};
	}, [lang, motion]);

	const muscle = muscles.find((m) => m.id === selected);
	const currentGaze = gazeTargets[target] ?? gazeTargets[0];

	return (
		<div className="lens-demo retina-demo motility-demo">
			<div className="lens-heading">
				<strong>
					{motion
						? es
							? "Equilibrio entre los músculos"
							: "Balance between muscles"
						: es
							? "Cómo tiran los músculos"
							: "How the muscles pull"}
				</strong>
				<span className="lens-muted">
					{motion
						? es
							? "Dos ojos · fijación lejana"
							: "Two eyes · distance fixation"
						: es
							? "Ojo derecho"
							: "Right eye"}
				</span>
			</div>
			<div
				className="lens-scene"
				ref={mount}
				role="region"
				aria-label={
					motion
						? es
							? "Simulación binocular de equilibrio y motilidad ocular"
							: "Binocular eye motility and force equilibrium simulation"
						: es
							? "Músculos extraoculares e inserciones del ojo derecho"
							: "Right eye extraocular muscles and attachments"
				}
			>
				{error && (
					<p role="status">
						{es ? "WebGL no está disponible." : "WebGL is unavailable."}
					</p>
				)}
			</div>
			{motion ? (
				<div className="motility-measurements">
					<span>
						{es
							? "Desviación de equilibrio del ojo derecho respecto a la fijación"
							: "Right-eye equilibrium deviation from fixation"}
					</span>
					<output aria-live="polite">{measurements.summary}</output>
					<div className="motility-forces">
						{muscles.map((m) => (
							<span key={m.id} data-force={m.id}>
								<abbr title={es ? m.es : m.en}>{m.id}</abbr>{" "}
								{measurements.forces[m.id].toFixed(3)} N
							</span>
						))}
					</div>
				</div>
			) : (
				<p className="retina-reading">
					{muscle
						? `${es ? muscle.es : muscle.en} · ${es ? muscle.actionEs : muscle.action} · ${es ? "Par" : "CN"} ${muscle.nerve}`
						: es
							? "Empieza por el par horizontal y compara después los rectos verticales y los oblicuos. Las flechas doradas muestran la dirección de tracción y la tensión relativa en equilibrio primario."
							: "Start with the horizontal pair, then compare the vertical recti and obliques. Gold arrows show pulling direction and relative tension at primary-position equilibrium."}
				</p>
			)}
			<div className="lens-controls motility-controls">
				{motion ? (
					<div className="motility-motion-panel">
						<div className="motility-gaze-block">
							<span className="motility-control-label">
								{es ? "Dirección de mirada" : "Gaze direction"}:{" "}
								<strong>{es ? currentGaze.es : currentGaze.en}</strong>
							</span>
							<div
								className="motility-gaze-grid"
								role="group"
								aria-label={es ? "Cuadrícula de mirada 3×3" : "3×3 gaze grid"}
							>
								{gazeGridIndices.map((idx) => {
									const g = gazeTargets[idx]!;
									return (
										<button
											key={g.en}
											type="button"
											aria-pressed={target === idx}
											aria-label={es ? g.es : g.en}
											title={es ? g.es : g.en}
											onClick={() => setTarget(idx)}
										>
											{g.short}
										</button>
									);
								})}
							</div>
						</div>
						<div className="motility-condition-block">
							<span className="motility-control-label">
								{es ? "Condición del ojo derecho" : "Right-eye condition"}
							</span>
							<div
								className="lens-buttons"
								role="group"
								aria-label={es ? "Condición del modelo" : "Model condition"}
							>
								{conditions.map(([id, enLabel, esLabel]) => (
									<button
										key={id}
										type="button"
										aria-pressed={condition === id}
										onClick={() => setCondition(id)}
									>
										{es ? esLabel : enLabel}
									</button>
								))}
							</div>
						</div>
					</div>
				) : (
					<div className="motility-anatomy-panel">
						<div
							className="lens-buttons"
							role="group"
							aria-label={es ? "Grupos musculares" : "Muscle groups"}
						>
							{muscleGroups.map(([id, enLabel, esLabel]) => (
								<button
									key={id}
									type="button"
									aria-pressed={selected === id}
									onClick={() => setSelected(id)}
								>
									{es ? esLabel : enLabel}
								</button>
							))}
						</div>
						<div
							className="lens-buttons motility-muscle-pills"
							role="group"
							aria-label={es ? "Músculos individuales" : "Individual muscles"}
						>
							{muscles.map((m) => (
								<button
									key={m.id}
									type="button"
									aria-pressed={selected === m.id}
									aria-label={`${m.id} — ${es ? m.es : m.en}`}
									title={es ? m.es : m.en}
									onClick={() => setSelected(m.id)}
								>
									{m.id}
								</button>
							))}
						</div>
					</div>
				)}
				<p className="lens-note">
					{motion
						? es
							? "Movimiento entre equilibrios impulsado por fuerzas (sin generador de pulso sacádico). Debilidad: 25 % de fuerza activa. Restricción: resistencia pasiva ×4."
							: "Force-driven step transitions between equilibria (no saccadic pulse generator). Weakness: 25% active force. Restriction: passive resistance ×4."
						: es
							? "Los seis músculos permanecen activos en el cálculo de fuerzas. Escala de flechas: 35 mm por N. Coordenadas UPAT v4 adaptadas al globo."
							: "All six muscles remain in the force calculation. Arrow scale: 35 mm per N. UPAT v4 reference coordinates adapted to our globe."}
				</p>
			</div>
		</div>
	);
}
