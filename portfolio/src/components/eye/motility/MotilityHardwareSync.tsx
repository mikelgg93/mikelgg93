import "../lens/lens.css";
import "../retina/retina.css";
import "./motility.css";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { createLensScene } from "../lens/lensScene";
import {
	connectNeonEyesVideo,
	connectNeonGazeStream,
	type NeonSensorInfo,
} from "../neonStream";
import { CUP_CENTRE_Z } from "../retina/retinaModel";
import {
	createExtraocularMuscles,
	createMotilityEye,
} from "./motilityGeometry";
import { type MuscleId, muscles } from "./motilityModel";
import {
	calibrateStraightAhead,
	eyeballCentersToOrbits,
	type GazeCalibration,
	type NeonEyeStateSample,
	opticalAxisToPose,
	parseEyeStateRtp,
	simulatedEyeState,
	vergenceDeg,
} from "./neonEyeState";
import { evaluate, recruitment } from "./orbitalMechanics";

type ConnectionStatus = "simulated" | "connecting" | "streaming" | "error";

interface TelemetryHud {
	pupilR: number | null;
	pupilL: number | null;
	iodMm: number;
	vergence: number | null;
	worn: boolean;
	forces: Record<MuscleId, number> | null;
}

function computeQuasiStaticForces(
	q: THREE.Quaternion,
): Record<MuscleId, number> | null {
	const solved = recruitment(q);
	if (solved.residual > 1e-5) return null;
	const res = evaluate(q, solved.activation, "baseline");
	return Object.fromEntries(
		muscles.map((m) => [m.id, res.forces[m.id].total]),
	) as Record<MuscleId, number>;
}

function initialHud(): TelemetryHud {
	const q = new THREE.Quaternion();
	return {
		pupilR: 4.0,
		pupilL: 4.0,
		iodMm: 63.0,
		vergence: 0.0,
		worn: true,
		forces: computeQuasiStaticForces(q),
	};
}

export default function MotilityHardwareSync({
	lang = "en",
}: {
	lang?: "en" | "es";
}) {
	const es = lang === "es";
	const mount = useRef<HTMLDivElement>(null);
	const viewRef = useRef<ReturnType<typeof createLensScene> | null>(null);
	const disposeConnRef = useRef<(() => void) | null>(null);
	const liveSampleRef = useRef<NeonEyeStateSample | null>(null);
	const calibrationRef = useRef<GazeCalibration | null>(null);

	const [deviceIp, setDeviceIp] = useState("neon.local");
	const [status, setStatus] = useState<ConnectionStatus>("simulated");
	const [simPlaying, setSimPlaying] = useState(true);
	const [calibrated, setCalibrated] = useState(false);
	const [errorMsg, setErrorMsg] = useState("");
	const [showHelp, setShowHelp] = useState(false);
	const [webglError, setWebglError] = useState(false);
	const [eyesSensor, setEyesSensor] = useState<NeonSensorInfo | null>(null);
	const [showEyeVideo, setShowEyeVideo] = useState(true);
	const eyeVideoCanvasRef = useRef<HTMLCanvasElement>(null);
	const [hud, setHud] = useState<TelemetryHud>(() => initialHud());

	const modeRef = useRef({ status, simPlaying });
	useEffect(() => {
		modeRef.current = { status, simPlaying };
		viewRef.current?.invalidate();
	}, [status, simPlaying]);

	useEffect(() => {
		if (!mount.current) return;
		setWebglError(false);
		let view: ReturnType<typeof createLensScene>;
		try {
			view = createLensScene(mount.current, 118, lang);
		} catch {
			setWebglError(true);
			return;
		}
		viewRef.current = view;
		view.camera.far = 400;
		view.camera.updateProjectionMatrix();
		view.camera.position.set(0, 8, 114);
		view.controls.target.set(0, 0, -14);
		view.scene.traverse((o) => {
			if (o instanceof THREE.Light) o.intensity *= 0.8;
		});
		const rimLight = new THREE.DirectionalLight(0xffe9d6, 0.55);
		rimLight.position.set(-45, 25, -80);
		view.scene.add(rimLight);

		const eyes = Array.from({ length: 2 }, (_, i) => {
			const orbit = new THREE.Group();
			orbit.position.set(i === 0 ? -31.5 : 31.5, 0, 0);
			if (i === 1) orbit.scale.x = -1;
			const pivot = new THREE.Group();
			pivot.position.z = CUP_CENTRE_Z;
			const eyeMesh = createMotilityEye();
			pivot.add(eyeMesh);
			orbit.add(pivot);
			const apparatus = createExtraocularMuscles();
			orbit.add(apparatus.group);
			view.scene.add(orbit);
			return {
				orbit,
				pivot,
				setPupil: eyeMesh.userData.setPupil as (mm: number) => void,
				apparatus,
				previous: new THREE.Quaternion(),
				dirty: true,
			};
		});

		let simTime = 0;
		let lastHudAt = -Infinity;
		let currentIod = 63.0;
		let currentVergence: number | null = 0;

		view.start((dt, reduced) => {
			const { status: st, simPlaying: playing } = modeRef.current;
			const fov = view.camera.aspect < 1.2 ? 52 : 35;
			if (view.camera.fov !== fov) {
				view.camera.fov = fov;
				view.camera.updateProjectionMatrix();
			}

			let sample: NeonEyeStateSample | null = null;
			let animating = false;

			if (st === "streaming" && liveSampleRef.current) {
				sample = liveSampleRef.current;
				animating = sample.worn;
			} else if (st === "simulated") {
				if (playing && !reduced) {
					simTime += Math.min(dt, 0.05);
					animating = true;
				}
				sample = simulatedEyeState(simTime);
			}

			if (sample) {
				const safeDt = Math.min(Math.max(dt, 1 / 240), 0.1);
				// Framerate-independent smoothing (instant snap under reduced motion).
				const poseAlpha =
					reduced || st === "simulated" ? 1 : 1 - Math.exp(-safeDt / 0.025);
				const iodAlpha = reduced ? 1 : 1 - Math.exp(-safeDt / 0.12);

				if (sample.worn) {
					const { rightOffset, leftOffset, iodMm } = eyeballCentersToOrbits(
						sample.left.eyeballCenterMm,
						sample.right.eyeballCenterMm,
						currentIod,
					);
					currentIod = THREE.MathUtils.lerp(currentIod, iodMm, iodAlpha);
					eyes[0]!.orbit.position.lerp(rightOffset, iodAlpha);
					eyes[1]!.orbit.position.lerp(leftOffset, iodAlpha);

					const cal = st === "streaming" ? calibrationRef.current : null;
					const qRight = sample.right.opticalAxis
						? opticalAxisToPose(sample.right.opticalAxis, "right", cal)
						: eyes[0]!.pivot.quaternion;
					const qLeft = sample.left.opticalAxis
						? opticalAxisToPose(sample.left.opticalAxis, "left", cal)
						: eyes[1]!.pivot.quaternion;

					eyes[0]!.pivot.quaternion.slerp(qRight, poseAlpha);
					eyes[1]!.pivot.quaternion.slerp(qLeft, poseAlpha);

					if (sample.right.pupilDiameterMm !== null)
						eyes[0]!.setPupil(sample.right.pupilDiameterMm);
					if (sample.left.pupilDiameterMm !== null)
						eyes[1]!.setPupil(sample.left.pupilDiameterMm);

					for (const eye of eyes) {
						if (
							eye.dirty ||
							Math.abs(eye.previous.dot(eye.pivot.quaternion)) < 1 - 1e-8
						) {
							eye.apparatus.update(eye.pivot.quaternion, "all");
							eye.previous.copy(eye.pivot.quaternion);
							eye.dirty = false;
						}
					}

					currentVergence = vergenceDeg(
						sample.left.opticalAxis,
						sample.right.opticalAxis,
						cal,
					);
				}

				const now = performance.now();
				if (now - lastHudAt >= 120) {
					lastHudAt = now;
					setHud({
						pupilR: sample.worn ? sample.right.pupilDiameterMm : null,
						pupilL: sample.worn ? sample.left.pupilDiameterMm : null,
						iodMm: currentIod,
						vergence: sample.worn ? currentVergence : null,
						worn: sample.worn,
						forces: sample.worn
							? computeQuasiStaticForces(eyes[0]!.pivot.quaternion)
							: null,
					});
				}
			}

			return {
				animating,
				state: {
					mode: st,
					calibrated:
						st === "streaming" ? calibrationRef.current !== null : true,
					iodMm: Number(currentIod.toFixed(1)),
					vergenceDeg:
						currentVergence !== null
							? Number(currentVergence.toFixed(1))
							: null,
				},
			};
		});

		return () => {
			disposeConnRef.current?.();
			viewRef.current = null;
			view.dispose();
		};
	}, [lang]);

	const handleCalibrate = () => {
		const sample = liveSampleRef.current;
		if (!sample?.worn || !sample.left.opticalAxis || !sample.right.opticalAxis)
			return;
		calibrationRef.current = calibrateStraightAhead(
			sample.left.opticalAxis,
			sample.right.opticalAxis,
		);
		setCalibrated(true);
		viewRef.current?.invalidate();
	};

	const handleClearCalibration = () => {
		calibrationRef.current = null;
		setCalibrated(false);
		viewRef.current?.invalidate();
	};

	const toggleConnection = async () => {
		if (status === "streaming" || status === "connecting") {
			disposeConnRef.current?.();
			liveSampleRef.current = null;
			calibrationRef.current = null;
			setCalibrated(false);
			setEyesSensor(null);
			setStatus("simulated");
			setErrorMsg("");
			return;
		}

		disposeConnRef.current?.();
		liveSampleRef.current = null;
		calibrationRef.current = null;
		setCalibrated(false);
		setEyesSensor(null);
		setStatus("connecting");
		setErrorMsg("");

		let disposed = false;
		let lastSampleAt = performance.now();
		let receivedFirst = false;
		let monitorStarted = false;
		let streamHandle: { dispose: () => void } | null = null;

		const dispose = () => {
			if (disposed) return;
			disposed = true;
			window.clearInterval(watchdog);
			streamHandle?.dispose();
			streamHandle = null;
			if (disposeConnRef.current === dispose) disposeConnRef.current = null;
		};
		const fail = (msg: string) => {
			if (disposed) return;
			dispose();
			setErrorMsg(msg);
			setShowHelp(true);
			setStatus("error");
		};
		const watchdog = window.setInterval(() => {
			if (!monitorStarted) return;
			if (performance.now() - lastSampleAt > (receivedFirst ? 5000 : 15000)) {
				fail(
					receivedFirst
						? es
							? "Se detuvo el flujo de Neon. Vuelve a conectar."
							: "Neon stream stopped. Reconnect to try again."
						: es
							? "No se recibieron datos de estado ocular. Comprueba el dispositivo y activa Compute Eye State."
							: "No eye-state stream received. Check Neon and enable Compute Eye State.",
				);
			}
		}, 1000);
		disposeConnRef.current = dispose;

		const onSample = (sample: NeonEyeStateSample) => {
			if (disposed) return;
			lastSampleAt = performance.now();
			liveSampleRef.current = sample;
			if (!receivedFirst) {
				receivedFirst = true;
				setStatus("streaming");
			}
			viewRef.current?.invalidate();
		};

		streamHandle = connectNeonGazeStream({
			host: deviceIp,
			lang: es ? "es" : "en",
			onConnectStarted: () => {
				lastSampleAt = performance.now();
				monitorStarted = true;
			},
			onEyesSensor: (sensor) => {
				if (!disposed) setEyesSensor(sensor);
			},
			onRtpPacket: (packet) => {
				const sample = parseEyeStateRtp(packet);
				if (sample) onSample(sample);
			},
			onError: fail,
		});
	};

	useEffect(() => {
		if (status !== "streaming" || !showEyeVideo || !eyesSensor) return;
		const canvas = eyeVideoCanvasRef.current;
		if (!canvas) return;
		const handle = connectNeonEyesVideo(eyesSensor, canvas);
		return () => handle.dispose();
	}, [status, showEyeVideo, eyesSensor]);

	const statusLabel =
		status === "streaming"
			? hud.worn
				? es
					? "Neon en vivo"
					: "Live Neon"
				: es
					? "Neon sin colocar"
					: "Neon not worn"
			: status === "connecting"
				? es
					? "Conectando..."
					: "Connecting..."
				: status === "error"
					? es
						? "Sin conexión"
						: "Disconnected"
					: es
						? "Flujo simulado"
						: "Simulated stream";

	return (
		<div className="lens-demo retina-demo motility-demo motility-neon-demo">
			<div className="lens-heading">
				<strong>
					{es
						? "Músculos y pupila en vivo desde Neon"
						: "Live muscles & pupil from Neon"}
				</strong>
				<span className="lens-muted motility-status-pill" data-status={status}>
					<span className="motility-status-dot" aria-hidden="true" />
					{statusLabel}
				</span>
			</div>
			<div
				className="lens-scene"
				ref={mount}
				role="region"
				aria-label={
					es
						? "Visor binocular en vivo controlado por eje óptico, centro del globo y diámetro pupilar de Neon"
						: "Live binocular viewer driven by Neon optical axis, eyeball centre and pupil diameter"
				}
			>
				{webglError && (
					<p role="status">
						{es ? "WebGL no está disponible." : "WebGL is unavailable."}
					</p>
				)}
				{status === "streaming" && showEyeVideo && eyesSensor && (
					<div className="motility-eye-video-pip">
						<canvas
							ref={eyeVideoCanvasRef}
							width={384}
							height={192}
							aria-label={
								es
									? "Vídeo infrarrojo binocular de las cámaras oculares de Neon"
									: "Live Neon binocular IR eye-camera feed"
							}
						/>
					</div>
				)}
			</div>
			<div className="motility-measurements">
				<div className="motility-telemetry-row">
					<span>
						{es ? "Pupila" : "Pupil"}:{" "}
						<strong className="motility-readout">
							{es ? "OD" : "R"}{" "}
							{hud.pupilR !== null ? `${hud.pupilR.toFixed(1)} mm` : "—"} ·{" "}
							{es ? "OI" : "L"}{" "}
							{hud.pupilL !== null ? `${hud.pupilL.toFixed(1)} mm` : "—"}
						</strong>
					</span>
					<span>
						{es ? "Centros oculares (DIO)" : "Interocular centres (IOD)"}:{" "}
						<strong className="motility-readout">
							{hud.iodMm.toFixed(1)} mm
						</strong>
					</span>
					<span>
						{es ? "Vergencia" : "Vergence"}:{" "}
						<strong className="motility-readout">
							{hud.vergence !== null
								? `${hud.vergence >= 0 ? "+" : ""}${hud.vergence.toFixed(1)}°`
								: "—"}
						</strong>
					</span>
				</div>
				<div className="motility-forces">
					<span className="motility-force-scope">
						{es ? "Ojo derecho (cuasiestático):" : "Right eye (quasi-static):"}
					</span>
					{muscles.map((m) => (
						<span key={m.id} data-force={m.id}>
							<abbr title={es ? m.es : m.en}>{m.id}</abbr>{" "}
							{hud.forces ? `${hud.forces[m.id].toFixed(3)} N` : "—"}
						</span>
					))}
				</div>
			</div>
			<div className="lens-controls motility-controls">
				<form
					className="motility-neon-bar"
					onSubmit={(e) => {
						e.preventDefault();
						if (status !== "streaming" && status !== "connecting") {
							toggleConnection();
						}
					}}
				>
					<label className="motility-ip-field">
						<span>{es ? "Dispositivo Neon" : "Neon device"}</span>
						<input
							type="text"
							value={deviceIp}
							onChange={(e) => setDeviceIp(e.target.value)}
							placeholder="neon.local"
							autoCapitalize="none"
							autoCorrect="off"
							spellCheck={false}
							disabled={status === "streaming" || status === "connecting"}
						/>
					</label>
					<div className="motility-neon-actions">
						<button
							type="button"
							className="motility-action-btn motility-action-primary"
							onClick={toggleConnection}
						>
							{status === "streaming" || status === "connecting"
								? es
									? "Desconectar"
									: "Disconnect"
								: es
									? "Conectar Neon"
									: "Connect Neon"}
						</button>
						{status === "streaming" && (
							<>
								<button
									type="button"
									className="motility-action-btn"
									onClick={
										calibrated ? handleClearCalibration : handleCalibrate
									}
								>
									{calibrated
										? es
											? "Restablecer calibración"
											: "Reset calibration"
										: es
											? "Calibrar al frente"
											: "Calibrate straight ahead"}
								</button>
								{eyesSensor && (
									<button
										type="button"
										className="motility-action-btn"
										onClick={() => setShowEyeVideo((v) => !v)}
									>
										{showEyeVideo
											? es
												? "Ocultar cámara IR"
												: "Hide eye video"
											: es
												? "Ver cámara IR"
												: "Show eye video"}
									</button>
								)}
							</>
						)}
						{status !== "streaming" && status !== "connecting" && (
							<button
								type="button"
								className="motility-action-btn"
								onClick={() => {
									if (status === "error") {
										setErrorMsg("");
										setStatus("simulated");
										setSimPlaying(true);
									} else {
										setSimPlaying((v) => !v);
									}
								}}
							>
								{status === "simulated" && simPlaying
									? es
										? "Pausar simulación"
										: "Pause simulation"
									: es
										? "Reanudar simulación"
										: "Resume simulation"}
							</button>
						)}
					</div>
				</form>
				{errorMsg && (
					<p className="motility-error" role="alert">
						{errorMsg}
					</p>
				)}
				<details
					className="motility-help"
					open={showHelp}
					onToggle={(e) => setShowHelp(e.currentTarget.open)}
				>
					<summary>
						{es
							? "Ayuda de conexión (HTTPS y red local)"
							: "Connection help (HTTPS & local network)"}
					</summary>
					<p>
						{es
							? "Asegúrate de que Neon Companion esté en la misma red Wi-Fi con Compute Eye State activado. Si navegas por HTTPS, permite el acceso a la red local y contenido mixto en los ajustes del navegador para este sitio. Al conectar, mira a un punto lejano al frente y pulsa Calibrar al frente para compensar la inclinación de la cámara de escena y el ángulo kappa."
							: "Make sure Neon Companion is on the same Wi-Fi with Compute Eye State enabled. On HTTPS, allow local-network access and insecure/mixed content in your browser's site settings. Once connected, look straight at a distant point and click Calibrate straight ahead to cancel scene-camera pitch and angle kappa."}
					</p>
				</details>
				<p className="lens-note">
					{es
						? "Lee los 7 flotantes por ojo de las cargas útiles RTP de estado ocular (65/89/105 bytes) y respeta la bandera worn. Sin gafas conectadas, reproduce una secuencia calibrada simulada."
						: "Reads all 7 floats per eye from Neon's 65/89/105-byte eye-state RTP payloads and respects the worn flag. Without a headset connected, it plays a simulated calibrated sequence."}
				</p>
			</div>
		</div>
	);
}
