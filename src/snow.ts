// Overlapping turns and uneven outlines echo the ink contours on the cloud.
const outlines = [
	'M .72 -.52 C .44 -1.1 -.36 -1.13 -.78 -.54 C -1.19 .04 -.86 .78 -.29 .9 C .35 1.04 1.06 .51 .92 -.13 C .77 -.75 .07 -1.06 -.49 -.76',
	'M -.45 .82 C -1.05 .5 -1.09 -.21 -.66 -.67 C -.16 -1.18 .61 -.89 .89 -.31 C 1.16 .27 .7 .85 .16 .95 C -.3 1.02 -.73 .63 -.76 .18',
	'M .89 .27 C 1.07 -.3 .64 -.86 .06 -.94 C -.55 -1.04 -1.03 -.5 -.94 .08 C -.85 .7 -.27 1 .28 .81 C .81 .67 1.09 .06 .68 -.45',
	'M -.72 -.59 C -1.19 -.22 -.99 .47 -.46 .78 C .05 1.09 .78 .82 .92 .21 C 1.01 -.31 .59 -.92 -.04 -.9 C -.63 -.89 -.94 -.38 -.81 .12',
]

type Scribble = { path: Path2D, radius: number, angle: number, x: number, depth: number }
type Flake = Scribble & { progress: number, speed: number, drift: number }
const flakeMargin = 14

const makeCanvas = (className: string) => {
	const canvas = document.createElement('canvas')
	canvas.className = className
	canvas.setAttribute('aria-hidden', 'true')
	return canvas
}

const sizeCanvas = (context: CanvasRenderingContext2D, width: number, height: number, ratio: number) => {
	context.canvas.width = Math.round(width * ratio)
	context.canvas.height = Math.round(height * ratio)
	context.setTransform(ratio, 0, 0, ratio, 0, 0)
}

const drawScribble = (context: CanvasRenderingContext2D, flake: Scribble, x: number, y: number, settled: boolean) => {
	context.save()
	context.translate(x, y)
	context.rotate(settled ? Math.sin(flake.angle) * 0.14 : flake.angle)
	const scaleX = settled ? 1.15 + 0.75 * flake.depth : 1
	const scaleY = settled ? 0.29 + 0.24 * flake.depth : 1
	context.scale(flake.radius * scaleX, flake.radius * scaleY)
	context.fillStyle = settled ? 'rgb(240 241 234 / 0.76)' : 'rgb(250 249 242 / 0.93)'
	context.strokeStyle = settled ? 'rgb(48 49 44 / 0.52)' : 'rgb(44 44 49 / 0.86)'
	context.lineWidth = 0.17
	context.lineCap = 'round'
	context.fill(flake.path)
	context.stroke(flake.path)
	context.restore()
}

export const startSnowfall = (landscape: HTMLElement, earth: HTMLElement) => {
	const fallingCanvas = makeCanvas('landscape__snowfall')
	const settledCanvas = makeCanvas('landscape__settled-snow')
	const air = fallingCanvas.getContext('2d')
	const ground = settledCanvas.getContext('2d')
	if (!air || !ground) return

	landscape.append(fallingCanvas)
	earth.prepend(settledCanvas)

	const paths = outlines.map(outline => new Path2D(outline))
	const flakes: Flake[] = []
	const settled: Scribble[] = []
	const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
	let width = 0
	let height = 0
	let groundHeight = 0
	let maxSettled = 0
	let frame = 0
	let previousFrame: number | undefined
	let falling = true

	const makeScribble = (): Scribble => ({
		path: paths[Math.floor(Math.random() * paths.length)],
		radius: 2.1 + Math.random() * 3.5,
		angle: Math.random() * Math.PI * 2,
		x: Math.random(),
		depth: Math.sqrt(Math.random()),
	})

	const makeFlake = (progress: number): Flake => ({
		...makeScribble(),
		progress,
		speed: 78 + Math.random() * 75,
		drift: 0.07 + Math.random() * 0.15,
	})

	const drawSettled = (flake: Scribble) => {
		drawScribble(ground, flake, flake.x * width, flake.depth * groundHeight, true)
	}

	const resize = () => {
		width = landscape.clientWidth
		height = landscape.clientHeight
		groundHeight = earth.clientHeight
		maxSettled = Math.min(2600, Math.round(width * 1.85))
		const ratio = Math.min(window.devicePixelRatio, 2)
		sizeCanvas(ground, width, groundHeight, ratio)
		if (settled.length === 0) {
			// Start with a light dusting, which also serves as the reduced-motion scene.
			for (let index = 0; index < Math.floor(width / 16); index++) settled.push(makeScribble())
		}
		settled.forEach(drawSettled)
		if (!falling) return
		sizeCanvas(air, width, height, ratio)
		const count = Math.max(24, Math.min(230, Math.round(width * height / 6700)))
		flakes.length = Math.min(flakes.length, count)
		while (flakes.length < count) flakes.push(makeFlake(Math.random()))
	}

	const animate = (timestamp: number) => {
		const elapsed = previousFrame === undefined ? 0 : Math.min(timestamp - previousFrame, 50) / 1000
		previousFrame = timestamp
		air.clearRect(0, 0, width, height)
		const span = width + 2 * flakeMargin
		const skyHeight = height - groundHeight

		for (const [index, flake] of flakes.entries()) {
			const landingDistance = skyHeight + flake.depth * groundHeight + flakeMargin
			flake.progress = Math.min(1, flake.progress + elapsed * flake.speed / landingDistance)
			const distance = flake.progress * landingDistance
			const sway = 12 * Math.sin(flake.angle + distance / 50)
			const x = (flake.x * width + flakeMargin + flake.drift * distance + sway) % span - flakeMargin
			if (flake.progress < 1) {
				drawScribble(air, flake, x, distance - flakeMargin, false)
				continue
			}

			if (x >= 0 && x < width && settled.length < maxSettled) {
				const { path, radius, angle, depth } = flake
				const mark = { path, radius, angle, depth, x: x / width }
				settled.push(mark)
				drawSettled(mark)
			}
			flakes[index] = makeFlake(0)
		}

		frame = requestAnimationFrame(animate)
	}

	const syncMotion = () => {
		cancelAnimationFrame(frame)
		previousFrame = undefined
		if (reducedMotion.matches) air.clearRect(0, 0, width, height)
		else if (!document.hidden) frame = requestAnimationFrame(animate)
	}

	const observer = new ResizeObserver(resize)
	observer.observe(landscape)
	observer.observe(earth)
	resize()
	reducedMotion.addEventListener('change', syncMotion)
	document.addEventListener('visibilitychange', syncMotion)
	syncMotion()

	return {
		stopFalling() {
			falling = false
			cancelAnimationFrame(frame)
			reducedMotion.removeEventListener('change', syncMotion)
			document.removeEventListener('visibilitychange', syncMotion)
			fallingCanvas.remove()
			fallingCanvas.width = fallingCanvas.height = 0
		},
		removeSettled() {
			observer.disconnect()
			settledCanvas.remove()
			settledCanvas.width = settledCanvas.height = 0
		},
	}
}
