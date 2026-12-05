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
	createEyeStateMessageReader,
	eyeballCentersToOrbits,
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
	ipdMm: number;
	vergence: number | null;
	forces: Record<MuscleId, number>;
}

function computeForces(q: THREE.Quaternion): Record<MuscleId, number> {
	const cmd = recruitment(q).activation;
	const res = evaluate(q, cmd, "baseline");
	return Object.fromEntries(
		muscles.map((m) => [m.id, res.forces[m.id].total]),
	) as Record<MuscleId, number>;
}

function initialHud(): TelemetryHud {
	const q = new THREE.Quaternion();
	return {
		pupilR: 4.5,
		pupilL: 4.5,
		ipdMm: 63.0,
		vergence: 0.0,
		forces: computeForces(q),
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

	const [deviceIp, setDeviceIp] = useState("neon.local");
	const [status, setStatus] = useState<ConnectionStatus>("simulated");
	const [simPlaying, setSimPlaying] = useState(true);
	const [errorMsg, setErrorMsg] = useState("");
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
		let currentIpd = 63.0;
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
				animating = true;
			} else if (st !== "streaming") {
				if (playing && !reduced) {
					simTime += Math.min(dt, 0.05);
					animating = true;
				}
				sample = simulatedEyeState(simTime);
			}

			if (sample) {
				const { rightOffset, leftOffset, ipdMm } = eyeballCentersToOrbits(
					sample.left.eyeballCenterMm,
					sample.right.eyeballCenterMm,
				);
				currentIpd = ipdMm;
				// Smooth eyeball-centre jitter from real-time tracker while keeping IPD live.
				eyes[0]!.orbit.position.lerp(rightOffset, 0.25);
				eyes[1]!.orbit.position.lerp(leftOffset, 0.25);

				const qRight = sample.right.opticalAxis
					? opticalAxisToPose(sample.right.opticalAxis, "right")
					: eyes[0]!.pivot.quaternion;
				const qLeft = sample.left.opticalAxis
					? opticalAxisToPose(sample.left.opticalAxis, "left")
					: eyes[1]!.pivot.quaternion;

				eyes[0]!.pivot.quaternion.slerp(qRight, st === "streaming" ? 0.55 : 1);
				eyes[1]!.pivot.quaternion.slerp(qLeft, st === "streaming" ? 0.55 : 1);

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
				);

				const now = performance.now();
				if (now - lastHudAt >= 120) {
					lastHudAt = now;
					setHud({
						pupilR: sample.right.pupilDiameterMm,
						pupilL: sample.left.pupilDiameterMm,
						ipdMm: currentIpd,
						vergence: currentVergence,
						forces: computeForces(eyes[0]!.pivot.quaternion),
					});
				}
			}

			return {
				animating,
				state: {
					mode: st,
					ipdMm: Number(currentIpd.toFixed(1)),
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

	const toggleConnection = async () => {
		if (status === "streaming" || status === "connecting") {
			disposeConnRef.current?.();
			liveSampleRef.current = null;
			setStatus("simulated");
			setErrorMsg("");
			return;
		}

		disposeConnRef.current?.();
		liveSampleRef.current = null;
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
							? "No se recibieron datos de estado ocular. Activa Compute Eye State en Neon."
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
			if (!ipv4 && safeIp !== "localhost" && safeIp !== "neon.local") {
				throw new Error(
					es
						? "Introduce una IPv4 válida, localhost o neon.local."
						: "Provide a valid IPv4 address, localhost, or neon.local.",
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
				sockets.add(socket);
				socket.addEventListener("close", () => sockets.delete(socket));
				if (new URL(url).pathname.includes("status")) return;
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
			const htmlRes = await fetch(`http://${safeIp}:8080/`, fetchOpts);
			if (!htmlRes.ok) throw new Error(`HTTP ${htmlRes.status}`);
			const html = await htmlRes.text();
			if (disposed) return;
			const scriptMatch = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
			if (!scriptMatch)
				throw new Error("Could not locate Companion Monitor script");
			const jsRes = await fetch(
				`http://${safeIp}:8080${scriptMatch[1]}`,
				fetchOpts,
			);
			if (!jsRes.ok) throw new Error(`HTTP ${jsRes.status}`);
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
			fail(
				err instanceof Error
					? err.message
					: es
						? "No se pudo conectar con Neon. Comprueba IP, Wi-Fi y permisos de red local."
						: "Could not reach Neon. Check device IP, Wi-Fi and local-network permissions.",
			);
		}
	};

	const statusLabel =
		status === "streaming"
			? es
				? "Neon en vivo"
				: "Live Neon"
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
						<output>
							{es ? "OD" : "R"}{" "}
							{hud.pupilR !== null ? `${hud.pupilR.toFixed(1)} mm` : "—"} ·{" "}
							{es ? "OI" : "L"}{" "}
							{hud.pupilL !== null ? `${hud.pupilL.toFixed(1)} mm` : "—"}
						</output>
					</span>
					<span>
						{es ? "DIP (centros)" : "IPD (centres)"}:{" "}
						<output>{hud.ipdMm.toFixed(1)} mm</output>
					</span>
					<span>
						{es ? "Vergencia" : "Vergence"}:{" "}
						<output>
							{hud.vergence !== null
								? `${hud.vergence >= 0 ? "+" : ""}${hud.vergence.toFixed(1)}°`
								: "—"}
						</output>
					</span>
				</div>
				<div className="motility-forces">
					{muscles.map((m) => (
						<span key={m.id} data-force={m.id}>
							<abbr title={es ? m.es : m.en}>{m.id}</abbr>{" "}
							{hud.forces[m.id].toFixed(3)} N
						</span>
					))}
				</div>
			</div>
			<div className="lens-controls motility-controls">
				<div className="motility-neon-bar">
					<label className="motility-ip-field">
						<span>{es ? "Dispositivo Neon" : "Neon device"}</span>
						<input
							type="text"
							value={deviceIp}
							onChange={(e) => setDeviceIp(e.target.value)}
							placeholder="neon.local"
							disabled={status === "streaming" || status === "connecting"}
							aria-label={
								es ? "Dirección IP o nombre de Neon" : "Neon IP or hostname"
							}
						/>
					</label>
					<div className="lens-buttons">
						<button
							type="button"
							aria-pressed={status === "streaming" || status === "connecting"}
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
						{status !== "streaming" && status !== "connecting" && (
							<button
								type="button"
								aria-pressed={simPlaying}
								onClick={() => setSimPlaying((v) => !v)}
							>
								{simPlaying
									? es
										? "Pausar simulación"
										: "Pause simulation"
									: es
										? "Reanudar simulación"
										: "Resume simulation"}
							</button>
						)}
					</div>
				</div>
				{errorMsg && (
					<p className="motility-error" role="alert">
						{errorMsg}
					</p>
				)}
				<p className="lens-note">
					{es
						? "Lee los 7 flotantes por ojo del paquete RTP de estado ocular de Neon (diámetro pupilar, centro del globo y eje óptico). Sin gafas conectadas, reproduce una secuencia simulada de mirada y convergencia cercana."
						: "Reads all 7 floats per eye from Neon's eye-state RTP packet (pupil diameter, eyeball centre and optical axis). Without a headset connected, it plays a simulated gaze and near-convergence sequence."}
				</p>
			</div>
		</div>
	);
}
