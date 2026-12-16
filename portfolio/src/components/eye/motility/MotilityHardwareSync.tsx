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
import { type MuscleId, muscles } from "./motilityModel";
import {
	calibrateStraightAhead,
	createEyeStateMessageReader,
	eyeballCentersToOrbits,
	type GazeCalibration,
	type NeonEyeStateSample,
	opticalAxisToPose,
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
			setStatus("simulated");
			setErrorMsg("");
			return;
		}

		disposeConnRef.current?.();
		liveSampleRef.current = null;
		calibrationRef.current = null;
		setCalibrated(false);
		setStatus("connecting");
		setErrorMsg("");

		const abort = new AbortController();
		const sockets = new Set<WebSocket>();
		const readers = new Set<ReturnType<typeof createEyeStateMessageReader>>();
		let frame: HTMLIFrameElement | null = null;
		let disposed = false;
		let lastSampleAt = performance.now();
		let receivedFirst = false;
		let monitorStarted = false;
		let restoreStorage: (() => void) | null = null;

		const dispose = () => {
			if (disposed) return;
			disposed = true;
			abort.abort();
			window.clearInterval(watchdog);
			for (const r of readers) r.dispose();
			readers.clear();
			for (const s of sockets) s.close();
			sockets.clear();
			frame?.remove();
			restoreStorage?.();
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

		try {
			const safeIp = deviceIp.trim().toLowerCase();
			const ipv4 =
				/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(safeIp) &&
				safeIp.split(".").every((part) => Number(part) <= 255);
			const localHost =
				safeIp === "localhost" ||
				/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.local$/.test(safeIp);
			if (!ipv4 && !localHost) {
				throw new Error(
					es
						? "Introduce una IPv4 válida, localhost o un nombre .local (p. ej. neon.local)."
						: "Provide a valid IPv4 address, localhost, or a .local hostname (e.g. neon.local).",
				);
			}

			frame = document.createElement("iframe");
			frame.title = "Neon Companion Monitor (Motility)";
			frame.style.display = "none";
			document.body.appendChild(frame);
			const frameDoc = frame.contentDocument!;
			const frameWin = frame.contentWindow! as Window & {
				_neonObserve?: (socket: WebSocket, url: string) => void;
				_neonSocketUrl?: (url: string | URL) => string;
			};
			const deviceHttp = `http://${safeIp}:8080/`;
			frameWin._neonSocketUrl = (raw) => {
				const text = String(raw);
				if (/^(?:wss?|https?):\/\//i.test(text)) {
					const u = new URL(text);
					if (u.protocol === "http:") u.protocol = "ws:";
					if (u.protocol === "https:") u.protocol = "wss:";
					return u.href;
				}
				const path = text.replace(/^[a-z][a-z0-9+.-]*:(?:\/\/[^/?#]*)?/i, "");
				const u = new URL(path.startsWith("/") ? path : `/${path}`, deviceHttp);
				u.protocol = "ws:";
				return u.href;
			};
			const base = frameDoc.createElement("base");
			base.href = deviceHttp;
			frameDoc.head.appendChild(base);
			const dummyRoot = frameDoc.createElement("div");
			dummyRoot.id = "neon-dummy-root";
			frameDoc.body.appendChild(dummyRoot);
			frameWin.addEventListener("error", (event) =>
				console.warn("[Neon Monitor] error:", event.error ?? event.message),
			);
			frameWin.addEventListener("unhandledrejection", (event) =>
				console.warn("[Neon Monitor] unhandled rejection:", event.reason),
			);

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

			frameWin._neonObserve = (socket, url) => {
				if (disposed) {
					try {
						socket.close();
					} catch {}
					return;
				}
				sockets.add(socket);
				socket.addEventListener("close", () => sockets.delete(socket));
				const pathname = new URL(url).pathname.toLowerCase();
				if (pathname.includes("status") || pathname.includes("video")) return;
				const reader = createEyeStateMessageReader(onSample, () =>
					fail(
						es
							? "No se pudo leer el flujo binario de Neon."
							: "Could not read Neon eye-state stream.",
					),
				);
				readers.add(reader);
				socket.addEventListener("message", (ev) => reader.push(ev.data));
				socket.addEventListener("close", () => {
					reader.dispose();
					readers.delete(reader);
				});
				socket.addEventListener("error", () =>
					fail(
						es
							? "Error de conexión con Neon."
							: "Neon stream connection failed.",
					),
				);
			};

			const fetchOpts: RequestInit & { targetAddressSpace?: "local" } = {
				signal: abort.signal,
				cache: "no-store",
				...(safeIp !== "localhost" && !safeIp.startsWith("127.")
					? { targetAddressSpace: "local" as const }
					: {}),
			};
			const fetchMonitor = async (url: string) => {
				try {
					return await fetch(url, fetchOpts);
				} catch (error) {
					if (abort.signal.aborted) throw error;
					let lnaDenied = false;
					for (const name of ["local-network-access", "local-network"]) {
						try {
							const perm = await navigator.permissions.query({
								name: name as PermissionName,
							});
							if (perm.state === "denied") lnaDenied = true;
							break;
						} catch {
							// Permission name unsupported in this browser.
						}
					}
					throw new Error(
						lnaDenied
							? es
								? "El navegador denegó el acceso a la red local para este sitio. Permítelo en los ajustes del sitio, recarga y vuelve a conectar."
								: "Your browser denied local-network access for this site. Allow it in site settings, reload and connect again."
							: es
								? "No se pudo acceder a Neon. Comprueba la dirección, la Wi-Fi y los permisos de contenido mixto / red local."
								: "Could not reach Neon. Check the address, Wi-Fi and mixed-content / local-network permissions.",
					);
				}
			};

			const htmlRes = await fetchMonitor(`http://${safeIp}:8080/`);
			if (!htmlRes.ok)
				throw new Error(
					es
						? `Companion respondió con HTTP ${htmlRes.status}.`
						: `Companion returned HTTP ${htmlRes.status}.`,
				);
			const html = await htmlRes.text();
			if (disposed) return;
			const scriptMatch = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
			if (!scriptMatch)
				throw new Error(
					es
						? "No se encontró el script de Companion Monitor en la respuesta de Neon."
						: "Could not locate the Companion Monitor script in Neon's response.",
				);
			const jsRes = await fetchMonitor(
				`http://${safeIp}:8080${scriptMatch[1]}`,
			);
			if (!jsRes.ok)
				throw new Error(
					es
						? `El paquete de Monitor devolvió HTTP ${jsRes.status}.`
						: `Monitor bundle returned HTTP ${jsRes.status}.`,
				);
			let scriptText = await jsRes.text();
			if (disposed) return;

			scriptText = scriptText.replace(
				/getElementById\(['"]root['"]\)/g,
				"getElementById('neon-dummy-root')",
			);
			const prevSize = localStorage.getItem("forceGazeSize");
			restoreStorage = () => {
				if (prevSize === null) localStorage.removeItem("forceGazeSize");
				else localStorage.setItem("forceGazeSize", prevSize);
			};
			localStorage.setItem("forceGazeSize", "10");
			scriptText = scriptText
				.replace(/gazeRadiusPercent/g, "forceGazeSize")
				.replace(/!document\.hidden/g, "true")
				.replace(/WORLD="world"/g, 'WORLD="DISABLED"')
				.replace(/window\.location\.href/g, `("http://${safeIp}:8080/")`)
				.replace(/window\.location\.hostname/g, `("${safeIp}")`)
				.replace(/window\.location\.host/g, `("${safeIp}:8080")`)
				.replace(/window\.location\.protocol/g, `("http:")`)
				.replace(
					/new\s+(?:window\.)?WebSocket\b/g,
					`new (class extends WebSocket {
						constructor(url, protocols) {
							super(window._neonSocketUrl(url), protocols);
							window._neonObserve(this, this.url);
						}
					})`,
				);

			const script = frameDoc.createElement("script");
			script.type = "module";
			script.textContent = scriptText;
			script.onerror = () =>
				fail(
					es
						? "No se pudo cargar Companion Monitor."
						: "Could not load Companion Monitor.",
				);
			lastSampleAt = performance.now();
			monitorStarted = true;
			frameDoc.body.appendChild(script);
		} catch (err: unknown) {
			const raw = err instanceof Error ? err.message : "";
			const isRawFetchError =
				!raw || /failed to fetch|load failed|networkerror/i.test(raw);
			fail(
				!isRawFetchError
					? raw
					: es
						? "No se pudo conectar con Neon. Comprueba IP, Wi-Fi y permisos de red local."
						: "Could not reach Neon. Check device IP, Wi-Fi and local-network permissions.",
			);
		}
	};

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
							<button
								type="button"
								className="motility-action-btn"
								onClick={calibrated ? handleClearCalibration : handleCalibrate}
							>
								{calibrated
									? es
										? "Restablecer calibración"
										: "Reset calibration"
									: es
										? "Calibrar al frente"
										: "Calibrate straight ahead"}
							</button>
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
