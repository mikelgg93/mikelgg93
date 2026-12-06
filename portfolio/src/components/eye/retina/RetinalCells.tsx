import { layerBounds } from "./retinaModel";

const toPx = (x: number) => 80 + (x + 1) * 220;

function bandAt(x: number, pit: boolean, layer: number) {
	const band = layerBounds(x, pit, false)[layer]!;
	return {
		top: band.top + 40,
		bottom: band.bottom + 40,
		mid: (band.top + band.bottom) / 2 + 40,
	};
}

function sampleLayerPath(
	x0: number,
	x1: number,
	pit: boolean,
	layer: number,
	offset = 0,
	steps = 8,
) {
	return Array.from({ length: steps + 1 }, (_, i) => {
		const x = x0 + ((x1 - x0) * i) / steps;
		return `${i ? "L" : "M"}${toPx(x)},${bandAt(x, pit, layer).mid + offset}`;
	}).join(" ");
}

/** Cell icons follow their compartments; connections are deliberately schematic. */
export default function RetinalCells({ pit }: { pit: boolean }) {
	const targetNormX = pit ? 0.6 : 0;
	const targetX = toPx(targetNormX);
	const at = (n: number) => bandAt(targetNormX, pit, n).mid;
	const selected = pit ? [0] : [-0.4, 0, 0.4];

	// Bilateral Henle-fibre / clivus pathways rendered in foveal pit mode.
	const clivusPathways = pit
		? [
				{ sourceX: -0.1333, clivusX: -0.56, somaShift: -6, side: -1 },
				{ sourceX: -0.2666, clivusX: -0.48, somaShift: 6, side: -1 },
				{ sourceX: 0.1333, clivusX: 0.5, somaShift: 7, side: 1 },
				{ sourceX: 0.2666, clivusX: 0.71, somaShift: -6, side: 1 },
			]
		: [];

	// Horizontal and amacrine neurites sample layerBounds locally along their span.
	const horizSpan: [number, number] = pit ? [0.24, 0.72] : [-0.14, 0.36];
	const horizSomaX = pit ? 0.38 : 0.14;
	const horizSomaY = Math.min(
		bandAt(horizSomaX, pit, 2).bottom - 5,
		bandAt(horizSomaX, pit, 2).mid + 7,
	);
	const horizOplY = bandAt(horizSomaX, pit, 3).mid;

	const amaSpan: [number, number] = pit ? [0.56, 0.86] : [0.04, 0.42];
	const amaSomaX = amaSpan[1];
	const amaSomaY = Math.max(
		bandAt(amaSomaX, pit, 2).top + 5,
		bandAt(amaSomaX, pit, 2).mid - 5,
	);
	const amaIplY = bandAt(amaSomaX, pit, 1).mid + 4;

	return (
		<g stroke="#173c3a" strokeWidth="1.5">
			{Array.from({ length: 13 }, (_, i) => {
				const x = -0.8 + i * 0.1333,
					px = toPx(x);
				const bands = layerBounds(x, pit, false);
				const glia = layerBounds(x - 10 / 220, pit, false);
				const mid = (n: number) => (bands[n]!.top + bands[n]!.bottom) / 2 + 40;
				const cone = (pit && Math.abs(x) < 0.3) || i % 3 === 0;
				const inner = !pit || Math.abs(x) > 0.32;
				const narrow = pit && Math.abs(x) < 0.3,
					width = narrow ? 2 : 4,
					length = narrow ? 27 : 18;
				return (
					<g key={i}>
						<path d={`M${px} ${mid(4)}V${mid(5)}`} fill="none" />
						<ellipse
							cx={px}
							cy={mid(4)}
							rx={narrow ? 2.5 : 4}
							ry="7"
							fill="#eee0b5"
						/>
						{cone ? (
							<path
								d={`M${px - width} ${mid(5) - length / 2}l${width} ${length} ${width}-${length}Z`}
								fill="#edd2a1"
							/>
						) : (
							<rect
								x={px - 2.5}
								y={mid(5) - 8}
								width="5"
								height="18"
								rx="2"
								fill="#d8e7dc"
							/>
						)}
						{(i % 4 === 0 || (pit && i === 6)) && (
							<g>
								<path
									d={`M${px - 10} ${glia[0]!.top + 40}V${glia[5]!.top + 40}m-4 0h8M${px - 15} ${glia[0]!.top + 40}h10`}
									stroke="#80b3a4"
									strokeWidth="4"
									opacity=".7"
									fill="none"
								/>
								{inner && (
									<ellipse
										cx={px - 10}
										cy={(glia[2]!.top + glia[2]!.bottom) / 2 + 40}
										rx="3"
										ry="6"
										fill="#80b3a4"
									/>
								)}
							</g>
						)}
					</g>
				);
			})}
			{clivusPathways.length > 0 && (
				<g stroke="#f0d999" strokeWidth="1.4" opacity="0.82" fill="none">
					{clivusPathways.map(({ sourceX, clivusX, somaShift, side }) => {
						const sx = toPx(sourceX),
							sy = bandAt(sourceX, true, 4).mid;
						const cx = toPx(clivusX),
							oplY = bandAt(clivusX, true, 3).mid,
							inlY = bandAt(clivusX, true, 2).mid + somaShift,
							iplY = bandAt(clivusX, true, 1).mid,
							gclY = bandAt(clivusX, true, 0).mid + somaShift;
						const ctrlX = (sx + cx) / 2;
						return (
							<g key={clivusX}>
								<path
									d={`M${sx} ${sy}Q${ctrlX} ${oplY + 6} ${cx} ${oplY}V${iplY}Q${cx + side * 14} ${iplY} ${cx + side * 14} ${gclY}h${side * 22}`}
								/>
								<ellipse
									cx={cx}
									cy={inlY}
									rx="3.5"
									ry="5"
									fill="#d5efe3"
									stroke="#173c3a"
									strokeWidth="1.2"
								/>
								<circle
									cx={cx + side * 14}
									cy={gclY}
									r="5"
									fill="#f5ceb9"
									stroke="#173c3a"
									strokeWidth="1.2"
								/>
							</g>
						);
					})}
				</g>
			)}
			<g stroke="#fff1be" strokeWidth="2" fill="none">
				{selected.map((x) => {
					const sourceY = bandAt(x, pit, 4).mid;
					const px = toPx(x);
					const ctrlX = pit ? (px + targetX) / 2 : px;
					const ctrlY = pit ? at(3) + 6 : at(3);
					return (
						<path
							key={x}
							d={`M${px} ${sourceY}Q${ctrlX} ${ctrlY} ${targetX} ${at(3)}`}
						/>
					);
				})}
				<path
					d={`M${targetX - 5} ${at(3)}h10M${targetX} ${at(3)}V${at(1)}m-8 0h16M${targetX} ${at(1)}Q${targetX + 22} ${at(1)} ${targetX + 22} ${at(0)}h42`}
				/>
				<ellipse cx={targetX} cy={at(2)} rx="4" ry="6" fill="#d5efe3" />
				<circle cx={targetX + 22} cy={at(0)} r="6" fill="#f5ceb9" />
				<path d={`M${targetX + 56} ${at(0) - 4}l8 4-8 4`} />
			</g>
			<g stroke="#c6c9ee" fill="#c6c9ee">
				<ellipse cx={toPx(horizSomaX)} cy={horizSomaY} rx="7" ry="3" />
				<path
					d={`M${toPx(horizSomaX)} ${horizSomaY}V${horizOplY} ${sampleLayerPath(horizSpan[0], horizSpan[1], pit, 3)}`}
					fill="none"
				/>
				<circle cx={toPx(amaSomaX)} cy={amaSomaY} r="4" />
				<path
					d={`M${toPx(amaSomaX)} ${amaSomaY}V${amaIplY} ${sampleLayerPath(amaSpan[0], amaSpan[1], pit, 1, 4)}`}
					fill="none"
				/>
			</g>
		</g>
	);
}
