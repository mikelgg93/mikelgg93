import { expect, test } from "bun:test";
import {
	buildEyesRtspUrl,
	buildGazeRtspUrl,
	extractGazeSensor,
	extractSensor,
	normalizeNeonHost,
	parseGazeSdp,
	parseH264VideoSdp,
	parseRtspSessionId,
	resolveRtspControlUrl,
} from "../src/components/eye/neonStream";

test("normalizeNeonHost accepts IPv4, localhost and *.local, stripping URL noise", () => {
	expect(normalizeNeonHost("neon.local")).toBe("neon.local");
	expect(normalizeNeonHost("http://NEON-ABC12.local:8080/")).toBe(
		"neon-abc12.local",
	);
	expect(normalizeNeonHost("192.168.1.42")).toBe("192.168.1.42");
	expect(normalizeNeonHost("localhost")).toBe("localhost");
	expect(normalizeNeonHost("999.1.1.1")).toBeNull();
	expect(normalizeNeonHost("evil.com")).toBeNull();
	expect(normalizeNeonHost("")).toBeNull();
});

test("extractGazeSensor parses both WS Sensor events and REST /api/status snapshots", () => {
	const gazeSensor = {
		sensor: "gaze",
		conn_type: "WEBSOCKET",
		connected: true,
		protocol: "rtsp",
		ip: "192.168.1.42",
		port: 8086,
		params: "camera=gaze",
	};
	expect(extractGazeSensor({ model: "Sensor", data: gazeSensor })).toEqual(
		gazeSensor,
	);
	expect(
		extractGazeSensor({
			result: [
				{
					model: "Sensor",
					data: { ...gazeSensor, sensor: "world", port: 8085 },
				},
				{ model: "Sensor", data: gazeSensor },
			],
		}),
	).toEqual(gazeSensor);
	expect(
		extractGazeSensor({
			model: "Sensor",
			data: { ...gazeSensor, conn_type: "DIRECT" },
		}),
	).toBeNull();
});

test("buildGazeRtspUrl merges default query params without duplicates", () => {
	const urls = buildGazeRtspUrl({
		sensor: "gaze",
		conn_type: "WEBSOCKET",
		connected: true,
		protocol: "rtsp",
		ip: "192.168.1.42",
		port: 8086,
		params: "/?camera=gaze&event=custom",
	});
	expect(urls.baseRtspUrl).toBe("rtsp://192.168.1.42:8086");
	expect(urls.wsUrl).toBe("ws://192.168.1.42:8086");
	expect(urls.rtspUrl).toBe(
		"rtsp://192.168.1.42:8086/?camera=gaze&event=custom&video=0&ptz=all",
	);
});

test("parseGazeSdp, resolveRtspControlUrl and parseRtspSessionId match Companion SDP", () => {
	const sdp = [
		"RTSP/1.0 200 OK",
		"CSeq: 2",
		"Session: abc123;timeout=60",
		"",
		"v=0",
		"m=application 0 RTP/AVP 96",
		"a=rtpmap:96 COM.PUPILLABS.GAZE1/90000",
		"a=control:trackID=1",
	].join("\r\n");

	expect(parseRtspSessionId(sdp)).toBe("abc123");
	const parsed = parseGazeSdp(sdp);
	expect(parsed).toEqual({
		payloadType: 96,
		clockRate: 90000,
		control: "trackID=1",
	});
	expect(
		resolveRtspControlUrl("rtsp://192.168.1.42:8086", parsed!.control),
	).toBe("rtsp://192.168.1.42:8086/trackID=1");
});

test("extractSensor('eyes'), buildEyesRtspUrl and parseH264VideoSdp parse Companion IR eye video", () => {
	const eyesSensor = {
		sensor: "eyes",
		conn_type: "WEBSOCKET",
		connected: true,
		protocol: "rtsp",
		ip: "192.168.1.42",
		port: 8087,
		params: "camera=eyes",
	};
	expect(extractSensor({ model: "Sensor", data: eyesSensor }, "eyes")).toEqual(
		eyesSensor,
	);
	expect(buildEyesRtspUrl(eyesSensor)).toEqual({
		baseRtspUrl: "rtsp://192.168.1.42:8087",
		rtspUrl: "rtsp://192.168.1.42:8087/?camera=eyes",
		wsUrl: "ws://192.168.1.42:8087",
	});

	const sdp = [
		"RTSP/1.0 200 OK",
		"CSeq: 2",
		"Session: eyes42",
		"",
		"v=0",
		"m=video 0 RTP/AVP 96",
		"a=rtpmap:96 H264/90000",
		"a=fmtp:96 packetization-mode=1;sprop-parameter-sets=Z0IAKeNQFAe2AtwEBAaQeJEV,aM48gA==",
		"a=control:trackID=0",
	].join("\r\n");

	const parsed = parseH264VideoSdp(sdp);
	expect(parsed).not.toBeNull();
	expect(parsed!.payloadType).toBe(96);
	expect(parsed!.clockRate).toBe(90000);
	expect(parsed!.control).toBe("trackID=0");
	expect(parsed!.sps![0]! & 0x1f).toBe(7);
	expect(parsed!.pps![0]! & 0x1f).toBe(8);
});
