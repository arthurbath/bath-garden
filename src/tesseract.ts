const axes = [0, 1, 2, 3]
const vertices = Array.from({ length: 16 }, (_, vertex) =>
	axes.map(axis => (vertex & (1 << axis)) === 0 ? -1 : 1),
)

// Each edge joins vertices that differ on one axis.
const edges = vertices.flatMap((_, vertex) =>
	axes.filter(axis => (vertex & (1 << axis)) === 0)
		.map(axis => [vertex, vertex | (1 << axis)]),
)

export const animateTesseract = (canvas: HTMLCanvasElement) => {
	const context = canvas.getContext('2d')
	if (!context) return

	const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
	let width = 0
	let height = 0
	let pixelRatio = 1
	let elapsed = 0
	let previousFrame: number | undefined
	let frameRequest = 0

	const draw = () => {
		context.clearRect(0, 0, width, height)
		const shortSide = Math.min(width, height)
		const scale = shortSide * 0.48
		const rotations = [
			[0, 3, 0.11 + elapsed * 0.43],
			[1, 3, -0.07 + elapsed * 0.29],
			[2, 3, 0.03 + elapsed * 0.12],
			[0, 2, -0.46 + elapsed * 0.10],
			[1, 2, 0.34 + elapsed * 0.08],
		].map(([a, b, angle]) => [a, b, Math.cos(angle), Math.sin(angle)])

		const points = vertices.map(vertex => {
			const point: number[] = [...vertex]
			for (const [a, b, cosine, sine] of rotations) {
				const first = point[a]
				const second = point[b]
				point[a] = first * cosine - second * sine
				point[b] = first * sine + second * cosine
			}

			// Project from 4D into 3D, then from 3D onto the viewport.
			const [x, y, z, w] = point
			const perspective4D = 3.4 / (3.4 - w)
			const perspective3D = 6.8 / (6.8 - z * perspective4D)
			const projection = perspective4D * perspective3D
			return {
				x: width / 2 + x * projection * scale,
				y: height / 2 - y * projection * scale,
				projection,
			}
		})

		const segments = edges.map(([a, b]) => ({
			from: points[a],
			to: points[b],
			proximity: (points[a].projection + points[b].projection) / 2,
		})).sort((a, b) => a.proximity - b.proximity)

		context.lineCap = 'round'
		context.strokeStyle = '#fff'
		context.shadowColor = 'rgba(255, 255, 255, 0.25)'
		context.shadowBlur = 7 * pixelRatio
		const baseLineWidth = Math.max(3.5, Math.min(7, shortSide * 0.007))
		const widthPulse = Math.sin(2 * Math.PI * elapsed / 4.5)
		const pulsingLineWidth = baseLineWidth * (1 + 0.22 * widthPulse + 0.12 * Math.max(0, widthPulse) ** 2)
		for (const { from, to, proximity } of segments) {
			const brightness = Math.max(0.48, Math.min(1, 0.44 + proximity * 0.38))
			context.globalAlpha = brightness
			context.lineWidth = pulsingLineWidth * (0.65 + brightness * 0.35)
			context.beginPath()
			context.moveTo(from.x, from.y)
			context.lineTo(to.x, to.y)
			context.stroke()
		}
		context.globalAlpha = 1
	}

	const resize = () => {
		width = canvas.clientWidth
		height = canvas.clientHeight
		pixelRatio = Math.min(window.devicePixelRatio, 3)
		canvas.width = Math.round(width * pixelRatio)
		canvas.height = Math.round(height * pixelRatio)
		context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
		draw()
	}

	const animate = (timestamp: number) => {
		if (previousFrame !== undefined) {
			elapsed += Math.min((timestamp - previousFrame) / 1000, 0.05)
		}
		previousFrame = timestamp
		draw()
		frameRequest = requestAnimationFrame(animate)
	}

	const syncMotion = () => {
		cancelAnimationFrame(frameRequest)
		previousFrame = undefined
		if (!reducedMotion.matches) {
			frameRequest = requestAnimationFrame(animate)
		}
	}

	resize()
	new ResizeObserver(resize).observe(canvas)
	reducedMotion.addEventListener('change', syncMotion)
	syncMotion()
}
