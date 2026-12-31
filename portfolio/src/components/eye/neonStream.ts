// Direct Neon Companion status + RTSP-over-WebSocket gaze/eye-state client.
// Connects directly to Companion's /api/status WebSocket and performs the
// 4-step RTSP-over-WebSocket handshake (OPTIONS -> DESCRIBE -> SETUP -> PLAY)
// on the gaze sensor socket—no hidden iframe, no Monitor SPA scraping, and no
// world/eye video streams.

export interface NeonSensorInfo {
	sensor: string;
	conn_type: string;
	connected: boolean;
	protocol: string;
	ip: string;
	port: number;
	params: string;
}

export interface GazeSdpInfo {
	payloadType: number;
	clockRate: number;
	control: string;
}

export interface NeonStreamOptions {
	host: string;
	lang?: "en" | "es";
	/** Called for every even-channel RTP packet on the gaze/eye-state stream. */
	onRtpPacket: (packet: Uint8Array) => void;
	/** Called when the connection cannot be established or fails fatally. */
	onError: (message: string) => void;
	/** Called once the local-network preflight settles and socket connection begins. */
	onConnectStarted?: () => void;
	/** Optional callback when Companion announces or disconnects the binocular IR eyes video sensor. */
	onEyesSensor?: (sensor: NeonSensorInfo | null) => void;
}

export interface H264VideoSdpInfo {
	payloadType: number;
	clockRate: number;
	control: string;
	sps: Uint8Array | null;
	pps: Uint8Array | null;
}

export type EyeVideoStatus =
	"connecting" | "streaming" | "unsupported" | "error";

export interface NeonStreamHandle {
	dispose: () => void;
}

const GAZE_DEFAULT_PARAMS = "video=0&event=on&ptz=all";

/**
 * Validates and normalises a user-entered Neon address (IPv4, localhost, or *.local).
 * Strips accidental scheme, port, or path if pasted from a browser bar.
 */
export function normalizeNeonHost(raw: string): string | null {
	let cleaned = raw.trim().toLowerCase();
	cleaned = cleaned.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
	cleaned = cleaned.replace(/\/.*$/, "");
	cleaned = cleaned.replace(/:8080$/, "");
	if (!cleaned) return null;

	const ipv4 =
		/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(cleaned) &&
		cleaned.split(".").every((part) => Number(part) <= 255);
	const localHost =
		cleaned === "localhost" ||
		/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.local$/.test(cleaned);
	return ipv4 || localHost ? cleaned : null;
}

export function buildGazeRtspUrl(sensor: NeonSensorInfo): {
	rtspUrl: string;
	baseRtspUrl: string;
	wsUrl: string;
} {
	const proto = sensor.protocol.toLowerCase().includes("rtsps")
		? "rtsps"
		: "rtsp";
	const wsProto = proto === "rtsps" ? "wss" : "ws";
	const host =
		sensor.ip.includes(":") && !sensor.ip.startsWith("[")
			? `[${sensor.ip}]`
			: sensor.ip;
	const portSuffix = sensor.port > 0 ? `:${sensor.port}` : "";
	const rawParams = (sensor.params ?? "").trim().replace(/^[/?]+/, "");
	const existingKeys = new Set(
		rawParams
			.split("&")
			.filter(Boolean)
			.map((pair) => pair.split("=", 1)[0]),
	);
	const mergedParams = [
		rawParams,
		...GAZE_DEFAULT_PARAMS.split("&").filter(
			(pair) => !existingKeys.has(pair.split("=", 1)[0]),
		),
	]
		.filter(Boolean)
		.join("&");

	const baseRtspUrl = `${proto}://${host}${portSuffix}`;
	const rtspUrl = mergedParams
		? `${baseRtspUrl}/?${mergedParams}`
		: `${baseRtspUrl}/`;
	const wsUrl = `${wsProto}://${host}${portSuffix}`;
	return { rtspUrl, baseRtspUrl, wsUrl };
}

export function parseGazeSdp(sdp: string): GazeSdpInfo | null {
	const sections = sdp.split(/(?=^m=)/m);
	let fallback: GazeSdpInfo | null = null;
	for (const section of sections) {
		if (!/^m=application\b/m.test(section)) continue;
		const rtpmap = section.match(/^a=rtpmap:(\d+)\s+([^\s/]+)(?:\/(\d+))?/im);
		if (!rtpmap) continue;
		const info: GazeSdpInfo = {
			payloadType: Number(rtpmap[1]),
			clockRate: Number(rtpmap[3] || 1),
			control: section.match(/^a=control:(.+)$/im)?.[1]?.trim() || "trackID=1",
		};
		if (rtpmap[2]!.toUpperCase() === "COM.PUPILLABS.GAZE1") {
			return info;
		}
		fallback ??= info;
	}
	return fallback;
}

export function resolveRtspControlUrl(
	baseRtspUrl: string,
	control: string,
): string {
	if (/^rtsps?:\/\//i.test(control)) return control;
	return control.startsWith("/")
		? `${baseRtspUrl}${control}`
		: `${baseRtspUrl}/${control}`;
}

export function parseRtspSessionId(response: string): string {
	return response.match(/^Session:\s*([^\r\n;]+)/im)?.[1]?.trim() || "";
}

function isWebsocketSensor(
	value: unknown,
	sensorName: string,
): value is NeonSensorInfo {
	if (!value || typeof value !== "object") return false;
	const s = value as Record<string, unknown>;
	return (
		s.sensor === sensorName &&
		typeof s.conn_type === "string" &&
		s.conn_type.toUpperCase() === "WEBSOCKET" &&
		typeof s.ip === "string" &&
		typeof s.port === "number"
	);
}

/**
 * Extracts a named WebSocket sensor record (`"gaze"`, `"eyes"`, etc.) from either:
 * - a single `/api/status` WebSocket event `{ model: "Sensor", data: ... }`, or
 * - a REST `/api/status` snapshot `{ result: [...] }` / `[...]`.
 */
export function extractSensor(
	payload: unknown,
	sensorName: string,
): NeonSensorInfo | null {
	if (!payload || typeof payload !== "object") return null;
	if (Array.isArray(payload)) {
		for (const item of payload) {
			const found = extractSensor(item, sensorName);
			if (found) return found;
		}
		return null;
	}
	const obj = payload as Record<string, unknown>;
	if (obj.model === "Sensor" && isWebsocketSensor(obj.data, sensorName)) {
		return obj.data;
	}
	if (Array.isArray(obj.result)) {
		return extractSensor(obj.result, sensorName);
	}
	return null;
}

export function extractGazeSensor(payload: unknown): NeonSensorInfo | null {
	return extractSensor(payload, "gaze");
}

function decodeBase64(b64: string): Uint8Array | null {
	try {
		const bin = atob(b64.trim());
		const out = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
		return out;
	} catch {
		return null;
	}
}

export function parseH264VideoSdp(sdp: string): H264VideoSdpInfo | null {
	const sections = sdp.split(/(?=^m=)/m);
	for (const section of sections) {
		const m = section.match(/^m=video\s+\d+\s+RTP\/AVP\s+(\d+)/im);
		if (!m) continue;
		const payloadType = Number(m[1]);
		const rtpmap = section.match(/^a=rtpmap:(\d+)\s+([^/\s]+)\/(\d+)/im);
		if (
			!rtpmap ||
			Number(rtpmap[1]) !== payloadType ||
			rtpmap[2]!.toLowerCase() !== "h264"
		) {
			continue;
		}
		const control =
			section.match(/^a=control:(.+)$/im)?.[1]?.trim() || "trackID=1";
		const fmtp =
			section.match(new RegExp(`^a=fmtp:${payloadType}\\s+(.+)$`, "im"))?.[1] ||
			"";
		let sps: Uint8Array | null = null;
		let pps: Uint8Array | null = null;
		const sprop = fmtp.match(/sprop-parameter-sets=([^;\s]+)/i)?.[1];
		if (sprop) {
			const parts = sprop.split(",");
			if (parts[0]) sps = decodeBase64(parts[0]);
			if (parts[1]) pps = decodeBase64(parts[1]);
		}
		return {
			payloadType,
			clockRate: Number(rtpmap[3]) || 90000,
			control,
			sps,
			pps,
		};
	}
	return null;
}

export function buildEyesRtspUrl(sensor: NeonSensorInfo): {
	rtspUrl: string;
	baseRtspUrl: string;
	wsUrl: string;
} {
	const proto = sensor.protocol.toLowerCase().includes("rtsps")
		? "rtsps"
		: "rtsp";
	const wsProto = proto === "rtsps" ? "wss" : "ws";
	const host =
		sensor.ip.includes(":") && !sensor.ip.startsWith("[")
			? `[${sensor.ip}]`
			: sensor.ip;
	const portSuffix = sensor.port > 0 ? `:${sensor.port}` : "";
	const rawParams = (sensor.params ?? "").trim().replace(/^[/?]+/, "");
	const baseRtspUrl = `${proto}://${host}${portSuffix}`;
	const rtspUrl = rawParams
		? `${baseRtspUrl}/?${rawParams}`
		: `${baseRtspUrl}/`;
	const wsUrl = `${wsProto}://${host}${portSuffix}`;
	return { rtspUrl, baseRtspUrl, wsUrl };
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
	if (a.length === 0) return b;
	if (b.length === 0) return a;
	const out = new Uint8Array(a.length + b.length);
	out.set(a, 0);
	out.set(b, a.length);
	return out;
}

function isRtpV2(bytes: Uint8Array): boolean {
	return bytes.length >= 12 && bytes[0]! >>> 6 === 2;
}

/**
 * Connects directly to a Neon Companion device over WebSocket and delivers
 * gaze/eye-state RTP packets to `onRtpPacket`.
 */
export function connectNeonGazeStream(
	options: NeonStreamOptions,
): NeonStreamHandle {
	const es = options.lang === "es";
	const safeHost = normalizeNeonHost(options.host);
	let disposed = false;
	const abort = new AbortController();
	let statusWs: WebSocket | null = null;
	let statusReconnectTimer: number | null = null;
	let gazeWs: WebSocket | null = null;
	let activeGazeKey: string | null = null;

	const dispose = () => {
		if (disposed) return;
		disposed = true;
		abort.abort();
		if (statusReconnectTimer !== null) {
			window.clearTimeout(statusReconnectTimer);
			statusReconnectTimer = null;
		}
		try {
			statusWs?.close();
		} catch {
			// Ignore close errors during teardown.
		}
		statusWs = null;
		try {
			gazeWs?.close();
		} catch {
			// Ignore close errors during teardown.
		}
		gazeWs = null;
		activeGazeKey = null;
	};

	const fail = (message: string) => {
		if (disposed) return;
		dispose();
		options.onError(message);
	};

	if (!safeHost) {
		fail(
			es
				? "Introduce una IPv4 válida, localhost o un nombre .local (p. ej. neon.local)."
				: "Provide a valid IPv4 address, localhost, or a .local hostname (e.g. neon.local).",
		);
		return { dispose };
	}

	const encoder = new TextEncoder();
	const decoder = new TextDecoder();

	const closeGaze = () => {
		try {
			gazeWs?.close();
		} catch {
			// Ignore close errors during reconnect.
		}
		gazeWs = null;
		activeGazeKey = null;
	};

	const openGazeSocket = (sensor: NeonSensorInfo) => {
		if (disposed) return;
		if (!sensor.connected) {
			closeGaze();
			return;
		}
		const key = `${sensor.protocol}:${sensor.ip}:${sensor.port}:${sensor.params}`;
		if (key === activeGazeKey && gazeWs) return;
		closeGaze();
		activeGazeKey = key;

		const { rtspUrl, baseRtspUrl, wsUrl } = buildGazeRtspUrl(sensor);
		let ws: WebSocket;
		try {
			ws = new WebSocket(wsUrl);
		} catch {
			fail(
				es
					? "No se pudo abrir el WebSocket de flujo de Neon. Comprueba los permisos de contenido mixto / red local."
					: "Could not open Neon stream WebSocket. Check mixed-content / local-network permissions.",
			);
			return;
		}
		gazeWs = ws;
		ws.binaryType = "arraybuffer";

		let state: "OPTIONS" | "DESCRIBE" | "SETUP" | "PLAY" | "STREAMING" =
			"OPTIONS";
		let cseq = 1;
		let sessionId = "";
		let expectedPayloadType: number | null = null;
		let interleavedBuf: Uint8Array = new Uint8Array(0);

		const sendRtsp = (method: string, uri: string, headers = "") => {
			if (disposed || gazeWs !== ws || ws.readyState !== WebSocket.OPEN) return;
			const msg = `${method} ${uri} RTSP/1.0\r\nCSeq: ${cseq++}\r\n${headers}\r\n`;
			ws.send(encoder.encode(msg));
		};

		const dispatchRtp = (pkt: Uint8Array) => {
			if (!isRtpV2(pkt)) return;
			if (
				expectedPayloadType !== null &&
				(pkt[1]! & 0x7f) !== expectedPayloadType
			) {
				return;
			}
			options.onRtpPacket(pkt);
		};

		const handleBinaryChunk = (chunk: Uint8Array) => {
			if (disposed || gazeWs !== ws || chunk.length === 0) return;

			if (chunk[0] === 0x24 || state === "STREAMING") {
				if (chunk[0] === 0x24 || interleavedBuf.length > 0) {
					interleavedBuf = concatBytes(interleavedBuf, chunk);
					let offset = 0;
					while (interleavedBuf.length - offset >= 4) {
						if (interleavedBuf[offset] !== 0x24) {
							const next = interleavedBuf.indexOf(0x24, offset + 1);
							if (next < 0) {
								offset = interleavedBuf.length;
								break;
							}
							offset = next;
							if (interleavedBuf.length - offset < 4) break;
						}
						const channel = interleavedBuf[offset + 1]!;
						const len =
							(interleavedBuf[offset + 2]! << 8) | interleavedBuf[offset + 3]!;
						if (interleavedBuf.length - offset < 4 + len) break;
						if ((channel & 1) === 0) {
							dispatchRtp(
								interleavedBuf.subarray(offset + 4, offset + 4 + len),
							);
						}
						offset += 4 + len;
					}
					interleavedBuf =
						offset === 0
							? interleavedBuf
							: offset >= interleavedBuf.length
								? new Uint8Array(0)
								: interleavedBuf.slice(offset);
				} else if (isRtpV2(chunk)) {
					dispatchRtp(chunk);
				}
				return;
			}

			const text = decoder.decode(chunk);
			const statusMatch = text.match(/^RTSP\/1\.0\s+(\d+)/);
			if (!statusMatch || Number(statusMatch[1]) !== 200) return;

			switch (state) {
				case "OPTIONS":
					state = "DESCRIBE";
					sendRtsp("DESCRIBE", rtspUrl, "Accept: application/sdp\r\n");
					break;
				case "DESCRIBE": {
					const sdp = parseGazeSdp(text);
					if (!sdp) {
						ws.close();
						return;
					}
					expectedPayloadType = sdp.payloadType;
					sessionId = parseRtspSessionId(text) || sessionId;
					state = "SETUP";
					sendRtsp(
						"SETUP",
						resolveRtspControlUrl(baseRtspUrl, sdp.control),
						"Blocksize: 64000\r\nTransport: RTP/AVP/TCP;unicast;interleaved=0-1\r\n",
					);
					break;
				}
				case "SETUP":
					sessionId = parseRtspSessionId(text) || sessionId;
					state = "PLAY";
					sendRtsp(
						"PLAY",
						`${baseRtspUrl}/`,
						`Range: npt=0-\r\nSession: ${sessionId}\r\n`,
					);
					break;
				case "PLAY":
					state = "STREAMING";
					break;
			}
		};

		ws.onopen = () => {
			sendRtsp("OPTIONS", rtspUrl);
		};
		ws.onmessage = (event) => {
			if (disposed || gazeWs !== ws) return;
			const data = event.data;
			if (data instanceof ArrayBuffer) {
				handleBinaryChunk(new Uint8Array(data));
			} else if (data instanceof Uint8Array) {
				handleBinaryChunk(data);
			} else if (typeof data === "string") {
				handleBinaryChunk(encoder.encode(data));
			} else if (data instanceof Blob) {
				data
					.arrayBuffer()
					.then((buf) => handleBinaryChunk(new Uint8Array(buf)))
					.catch(() => {});
			}
		};
		ws.onclose = () => {
			if (gazeWs === ws) {
				gazeWs = null;
				activeGazeKey = null;
			}
		};
	};

	let connectStarted = false;
	const openStatusSocket = () => {
		if (disposed) return;
		if (!connectStarted) {
			connectStarted = true;
			options.onConnectStarted?.();
		}
		let ws: WebSocket;
		try {
			ws = new WebSocket(`ws://${safeHost}:8080/api/status`);
		} catch {
			fail(
				es
					? "El navegador bloqueó el WebSocket hacia Neon. Permite contenido mixto y red local para este sitio."
					: "The browser blocked the WebSocket to Neon. Allow mixed content and local-network access for this site.",
			);
			return;
		}
		statusWs = ws;
		ws.onmessage = (event) => {
			if (disposed || typeof event.data !== "string") return;
			try {
				const parsed: unknown = JSON.parse(event.data);
				const gaze = extractGazeSensor(parsed);
				if (gaze) openGazeSocket(gaze);
				const eyes = extractSensor(parsed, "eyes");
				if (eyes) options.onEyesSensor?.(eyes.connected ? eyes : null);
			} catch {
				// Ignore malformed status frames.
			}
		};
		ws.onclose = () => {
			if (statusWs === ws) statusWs = null;
			if (!disposed) {
				statusReconnectTimer = window.setTimeout(openStatusSocket, 2000);
			}
		};
	};

	// Trigger Chromium's Local Network Access prompt via a user-initiated fetch
	// and read the initial /api/status snapshot when available.
	const fetchOpts: RequestInit & { targetAddressSpace?: "local" } = {
		signal: abort.signal,
		cache: "no-store",
		...(safeHost !== "localhost" && !safeHost.startsWith("127.")
			? { targetAddressSpace: "local" as const }
			: {}),
	};

	(async () => {
		try {
			const res = await fetch(`http://${safeHost}:8080/api/status`, fetchOpts);
			if (disposed) return;
			if (res.ok) {
				try {
					const snapshot: unknown = await res.json();
					const gaze = extractGazeSensor(snapshot);
					if (gaze) openGazeSocket(gaze);
					const eyes = extractSensor(snapshot, "eyes");
					if (eyes) options.onEyesSensor?.(eyes.connected ? eyes : null);
				} catch {
					// Snapshot wasn't JSON; WebSocket status will still deliver sensors.
				}
			}
			openStatusSocket();
		} catch {
			if (disposed || abort.signal.aborted) return;
			let lnaDenied = false;
			for (const name of ["local-network-access", "local-network"]) {
				try {
					const state = await navigator.permissions.query({
						name: name as PermissionName,
					});
					if (state.state === "denied") lnaDenied = true;
					break;
				} catch {
					// Permission name not supported in this browser.
				}
			}
			if (lnaDenied) {
				fail(
					es
						? "El navegador denegó el acceso a la red local para este sitio. Permítelo en los ajustes del sitio, recarga y vuelve a conectar."
						: "Your browser denied local-network access for this site. Allow it in site settings, reload and connect again.",
				);
				return;
			}
			// If REST fetch failed only due to CORS headers on an older Companion
			// firmware, still attempt the WebSocket directly; the watchdog will
			// report a clean timeout if the device is unreachable.
			openStatusSocket();
		}
	})();

	return { dispose };
}

const ANNEX_B_START = new Uint8Array([0, 0, 0, 1]);

function toHex2(byte: number): string {
	return byte.toString(16).padStart(2, "0");
}

function buildAnnexBAccessUnit(
	nalUnits: Uint8Array[],
	sps: Uint8Array | null,
	pps: Uint8Array | null,
	isKey: boolean,
): Uint8Array {
	const units: Uint8Array[] = [];
	if (isKey) {
		const hasSps = nalUnits.some((n) => (n[0]! & 0x1f) === 7);
		const hasPps = nalUnits.some((n) => (n[0]! & 0x1f) === 8);
		if (!hasSps && sps) units.push(sps);
		if (!hasPps && pps) units.push(pps);
	}
	for (const n of nalUnits) {
		if (n.length > 0) units.push(n);
	}
	let total = 0;
	for (const u of units) total += 4 + u.length;
	const out = new Uint8Array(total);
	let offset = 0;
	for (const u of units) {
		out.set(ANNEX_B_START, offset);
		offset += 4;
		out.set(u, offset);
		offset += u.length;
	}
	return out;
}

/**
 * Connects directly to Neon's binocular IR `eyes` H.264 RTSP-over-WebSocket
 * stream and renders decoded frames onto `canvas` using WebCodecs VideoDecoder.
 */
export function connectNeonEyesVideo(
	sensor: NeonSensorInfo,
	canvas: HTMLCanvasElement,
	options?: { onStatus?: (status: EyeVideoStatus) => void },
): NeonStreamHandle {
	let disposed = false;
	const setStatus = (s: EyeVideoStatus) => {
		if (!disposed) options?.onStatus?.(s);
	};

	if (
		typeof VideoDecoder === "undefined" ||
		typeof EncodedVideoChunk === "undefined"
	) {
		setStatus("unsupported");
		return { dispose: () => {} };
	}

	const ctx = canvas.getContext("2d");
	if (!ctx) {
		setStatus("error");
		return { dispose: () => {} };
	}

	setStatus("connecting");

	const { rtspUrl, baseRtspUrl, wsUrl } = buildEyesRtspUrl(sensor);
	const encoder = new TextEncoder();
	const textDecoder = new TextDecoder();

	let ws: WebSocket | null = null;
	let videoDecoder: VideoDecoder | null = null;
	let configured = false;
	let waitingForKey = true;
	let firstFrameDrawn = false;
	let sps: Uint8Array | null = null;
	let pps: Uint8Array | null = null;
	let expectedPayloadType: number | null = null;
	let clockRate = 90000;
	let state: "OPTIONS" | "DESCRIBE" | "SETUP" | "PLAY" | "STREAMING" =
		"OPTIONS";
	let cseq = 1;
	let sessionId = "";
	let interleavedBuf: Uint8Array = new Uint8Array(0);
	let fuChunks: Uint8Array[] = [];
	let fuActive = false;
	let auNals: Uint8Array[] = [];
	let auTimestamp: number | null = null;

	const dispose = () => {
		if (disposed) return;
		disposed = true;
		try {
			ws?.close();
		} catch {
			// Ignore close errors during teardown.
		}
		ws = null;
		try {
			if (videoDecoder && videoDecoder.state !== "closed") {
				videoDecoder.close();
			}
		} catch {
			// Ignore decoder teardown errors.
		}
		videoDecoder = null;
	};

	const ensureConfigured = () => {
		if (configured || !sps || !pps || sps.length < 4 || disposed) return;
		const codec = `avc1.${toHex2(sps[1]!)}${toHex2(sps[2]!)}${toHex2(sps[3]!)}`;
		try {
			videoDecoder = new VideoDecoder({
				output: (frame) => {
					if (disposed) {
						frame.close();
						return;
					}
					if (
						canvas.width !== frame.displayWidth ||
						canvas.height !== frame.displayHeight
					) {
						canvas.width = frame.displayWidth;
						canvas.height = frame.displayHeight;
					}
					ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
					frame.close();
					if (!firstFrameDrawn) {
						firstFrameDrawn = true;
						setStatus("streaming");
					}
				},
				error: () => {
					waitingForKey = true;
				},
			});
			videoDecoder.configure({ codec, optimizeForLatency: true });
			configured = true;
			waitingForKey = true;
		} catch {
			setStatus("error");
			dispose();
		}
	};

	const flushAccessUnit = (timestamp: number) => {
		if (auNals.length === 0 || disposed) {
			auNals = [];
			return;
		}
		const nals = auNals;
		auNals = [];

		let isKey = false;
		let hasVcl = false;
		for (const nal of nals) {
			const nalType = nal[0]! & 0x1f;
			if (nalType === 7) sps = nal;
			else if (nalType === 8) pps = nal;
			else if (nalType === 5) {
				isKey = true;
				hasVcl = true;
			} else if (nalType === 1) {
				hasVcl = true;
			}
		}

		ensureConfigured();
		if (
			!configured ||
			!videoDecoder ||
			videoDecoder.state !== "configured" ||
			!hasVcl
		) {
			return;
		}
		if (waitingForKey) {
			if (!isKey) return;
			waitingForKey = false;
		}
		// Keep live eye-camera latency minimal by skipping delta frames if backed up.
		if (!isKey && videoDecoder.decodeQueueSize > 4) {
			waitingForKey = true;
			return;
		}

		const data = buildAnnexBAccessUnit(nals, sps, pps, isKey);
		try {
			videoDecoder.decode(
				new EncodedVideoChunk({
					type: isKey ? "key" : "delta",
					timestamp: Math.round((timestamp / clockRate) * 1_000_000),
					data,
				}),
			);
		} catch {
			waitingForKey = true;
		}
	};

	const handleH264Rtp = (pkt: Uint8Array) => {
		if (!isRtpV2(pkt)) return;
		const pt = pkt[1]! & 0x7f;
		if (expectedPayloadType !== null && pt !== expectedPayloadType) return;

		const marker = (pkt[1]! & 0x80) !== 0;
		const padding = (pkt[0]! & 0x20) !== 0;
		const extension = (pkt[0]! & 0x10) !== 0;
		const csrcCount = pkt[0]! & 0x0f;
		const rtpTs =
			((pkt[4]! << 24) | (pkt[5]! << 16) | (pkt[6]! << 8) | pkt[7]!) >>> 0;

		let offset = 12 + csrcCount * 4;
		if (extension) {
			if (pkt.length < offset + 4) return;
			const extWords = (pkt[offset + 2]! << 8) | pkt[offset + 3]!;
			offset += 4 + extWords * 4;
		}
		let end = pkt.length;
		if (padding && end > offset) {
			const padLen = pkt[end - 1]!;
			if (padLen > 0 && padLen <= end - offset) end -= padLen;
		}
		if (end <= offset) return;

		if (auTimestamp !== null && auTimestamp !== rtpTs) {
			flushAccessUnit(auTimestamp);
			fuChunks = [];
			fuActive = false;
		}
		auTimestamp = rtpTs;

		const payload = pkt.subarray(offset, end);
		const nalType = payload[0]! & 0x1f;

		if (nalType >= 1 && nalType <= 23) {
			auNals.push(payload.slice());
		} else if (nalType === 24) {
			// STAP-A aggregation packet
			let pos = 1;
			while (pos + 2 <= payload.length) {
				const size = (payload[pos]! << 8) | payload[pos + 1]!;
				pos += 2;
				if (size > 0 && pos + size <= payload.length) {
					auNals.push(payload.slice(pos, pos + size));
				}
				pos += size;
			}
		} else if (nalType === 28 && payload.length >= 2) {
			// FU-A fragmented NAL unit
			const fuIndicator = payload[0]!;
			const fuHeader = payload[1]!;
			const isStart = (fuHeader & 0x80) !== 0;
			const isEnd = (fuHeader & 0x40) !== 0;
			const reconstructedHeader = (fuIndicator & 0xe0) | (fuHeader & 0x1f);

			if (isStart) {
				fuChunks = [new Uint8Array([reconstructedHeader]), payload.slice(2)];
				fuActive = true;
			} else if (fuActive) {
				fuChunks.push(payload.slice(2));
			}
			if (isEnd && fuActive) {
				let total = 0;
				for (const c of fuChunks) total += c.length;
				const full = new Uint8Array(total);
				let pos = 0;
				for (const c of fuChunks) {
					full.set(c, pos);
					pos += c.length;
				}
				auNals.push(full);
				fuChunks = [];
				fuActive = false;
			}
		}

		if (marker) {
			flushAccessUnit(rtpTs);
		}
	};

	const sendRtsp = (method: string, uri: string, headers = "") => {
		if (disposed || !ws || ws.readyState !== WebSocket.OPEN) return;
		const msg = `${method} ${uri} RTSP/1.0\r\nCSeq: ${cseq++}\r\n${headers}\r\n`;
		ws.send(encoder.encode(msg));
	};

	const handleBinaryChunk = (chunk: Uint8Array) => {
		if (disposed || chunk.length === 0) return;
		if (chunk[0] === 0x24 || state === "STREAMING") {
			interleavedBuf = concatBytes(interleavedBuf, chunk);
			let offset = 0;
			while (interleavedBuf.length - offset >= 4) {
				if (interleavedBuf[offset] !== 0x24) {
					const next = interleavedBuf.indexOf(0x24, offset + 1);
					if (next < 0) {
						offset = interleavedBuf.length;
						break;
					}
					offset = next;
					if (interleavedBuf.length - offset < 4) break;
				}
				const channel = interleavedBuf[offset + 1]!;
				const len =
					(interleavedBuf[offset + 2]! << 8) | interleavedBuf[offset + 3]!;
				if (interleavedBuf.length - offset < 4 + len) break;
				if ((channel & 1) === 0) {
					handleH264Rtp(interleavedBuf.subarray(offset + 4, offset + 4 + len));
				}
				offset += 4 + len;
			}
			interleavedBuf =
				offset === 0
					? interleavedBuf
					: offset >= interleavedBuf.length
						? new Uint8Array(0)
						: interleavedBuf.slice(offset);
			return;
		}

		const text = textDecoder.decode(chunk);
		const statusMatch = text.match(/^RTSP\/1\.0\s+(\d+)/);
		if (!statusMatch || Number(statusMatch[1]) !== 200) return;

		switch (state) {
			case "OPTIONS":
				state = "DESCRIBE";
				sendRtsp("DESCRIBE", rtspUrl, "Accept: application/sdp\r\n");
				break;
			case "DESCRIBE": {
				const sdp = parseH264VideoSdp(text);
				if (!sdp) {
					setStatus("error");
					dispose();
					return;
				}
				expectedPayloadType = sdp.payloadType;
				clockRate = sdp.clockRate;
				if (sdp.sps) sps = sdp.sps;
				if (sdp.pps) pps = sdp.pps;
				ensureConfigured();
				sessionId = parseRtspSessionId(text) || sessionId;
				state = "SETUP";
				sendRtsp(
					"SETUP",
					resolveRtspControlUrl(baseRtspUrl, sdp.control),
					"Blocksize: 64000\r\nTransport: RTP/AVP/TCP;unicast;interleaved=0-1\r\n",
				);
				break;
			}
			case "SETUP":
				sessionId = parseRtspSessionId(text) || sessionId;
				state = "PLAY";
				sendRtsp(
					"PLAY",
					`${baseRtspUrl}/`,
					`Range: npt=0-\r\nSession: ${sessionId}\r\n`,
				);
				break;
			case "PLAY":
				state = "STREAMING";
				break;
		}
	};

	try {
		ws = new WebSocket(wsUrl);
	} catch {
		setStatus("error");
		return { dispose };
	}
	ws.binaryType = "arraybuffer";
	ws.onopen = () => sendRtsp("OPTIONS", rtspUrl);
	ws.onmessage = (event) => {
		if (disposed) return;
		const data = event.data;
		if (data instanceof ArrayBuffer) {
			handleBinaryChunk(new Uint8Array(data));
		} else if (data instanceof Uint8Array) {
			handleBinaryChunk(data);
		} else if (typeof data === "string") {
			handleBinaryChunk(encoder.encode(data));
		} else if (data instanceof Blob) {
			data
				.arrayBuffer()
				.then((buf) => handleBinaryChunk(new Uint8Array(buf)))
				.catch(() => {});
		}
	};
	ws.onerror = () => setStatus("error");
	ws.onclose = () => {
		if (!disposed && !firstFrameDrawn) setStatus("error");
	};

	return { dispose };
}
