import { getMoonIllumination, getMoonPosition, type MoonPosition } from 'suncalc'
import moonImage from './images/moon.png'
import { getPrincetonNoon, latitude, longitude, millisecondsPerHour } from './princeton-sky'

const radians = Math.PI / 180
const samplesPerHour = 4
const samplesPerDay = 24 * samplesPerHour
const interpolate = (from: number, to: number, progress: number) => from + (to - from) * progress

export type MoonLighting = { opacity: number, progress: number }

const createTrack = (initialHour: number) => {
	const initialTime = getPrincetonNoon(0) + (initialHour - 12) * millisecondsPerHour
	const firstSample = initialTime - 24 * millisecondsPerHour
	const positions = Array.from({ length: 2 * samplesPerDay + 1 }, (_, index) => {
		const instant = new Date(firstSample + index * millisecondsPerHour / samplesPerHour)
		return getMoonPosition(instant, latitude, longitude)
	})

	// Keep the opening time in the track and repeat it while the Moon is below the horizon.
	let start = 0
	let lowest = Infinity
	for (let index = 0; index <= samplesPerDay; index++) {
		const altitude = Math.max(positions[index].altitude, positions[index + samplesPerDay].altitude)
		if (altitude < lowest) {
			lowest = altitude
			start = index
		}
	}
	return {
		hour: initialHour - 24 + start / samplesPerHour,
		positions: positions.slice(start, start + samplesPerDay + 1),
	}
}

const makeShadow = (image: HTMLImageElement) => {
	const canvas = document.createElement('canvas')
	canvas.width = image.naturalWidth
	canvas.height = image.naturalHeight
	const context = canvas.getContext('2d')
	if (!context) return
	context.drawImage(image, 0, 0)
	context.globalCompositeOperation = 'source-atop'
	context.fillStyle = 'rgba(5, 8, 16, 0.88)'
	context.fillRect(0, 0, canvas.width, canvas.height)
	return canvas
}

const makePhaseOutline = (fraction: number) => {
	const edge = new Path2D()
	const grain = new Path2D()
	const terminator = 1 - 2 * fraction
	const wobble = Math.min(0.014, fraction * 0.4, (1 - fraction) * 0.4)
	edge.moveTo(0, -1)
	for (let index = 1; index <= 48; index++) {
		const angle = index * Math.PI / 48
		const span = Math.sin(angle)
		const y = -Math.cos(angle)
		// Fixed, uneven marks keep the graphite texture still as the Moon moves.
		const x = span * (terminator + wobble * (Math.sin(index * 0.83) + 0.5 * Math.sin(index * 1.97)))
		edge.lineTo(x, y)
		const inside = x + span * Math.min(0.036 + 0.012 * Math.sin(index * 0.51), fraction * 0.7)
		if (index < 4 || index > 45 || index % 11 < 2) grain.moveTo(inside, y)
		else grain.lineTo(inside, y)
	}
	const illuminated = new Path2D(edge)
	illuminated.lineTo(2, 1)
	illuminated.lineTo(2, -1)
	illuminated.closePath()
	return { edge, grain, illuminated }
}

export const createMoon = (redraw: () => void) => {
	const image = new Image()
	image.onload = redraw
	image.src = moonImage
	let shadow: HTMLCanvasElement | undefined
	let illumination = { fraction: 0, angle: 0 }
	let illuminationMinute = -1
	let outline: ReturnType<typeof makePhaseOutline> | undefined
	let track: ReturnType<typeof createTrack> | undefined

	return {
		stop() {
			image.onload = null
		},
		positionAt(hour: number) {
			track ??= createTrack(hour)
			const now = Date.now()
			const minute = Math.floor(now / 60_000)
			if (minute !== illuminationMinute) {
				illumination = getMoonIllumination(new Date(now))
				illuminationMinute = minute
				outline = undefined
			}
			if (!image.naturalWidth || illumination.fraction < 0.005) return

			const sample = ((hour - track.hour + 24) % 24) * samplesPerHour
			const index = Math.floor(sample)
			const from = track.positions[index]
			const to = track.positions[index + 1]
			const progress = sample - index
			const altitude = interpolate(from.altitude, to.altitude, progress)
			if (altitude <= 0) return
			return {
				altitude,
				parallacticAngle: interpolate(from.parallacticAngle, to.parallacticAngle, progress),
			}
		},
		draw(context: CanvasRenderingContext2D, position: Pick<MoonPosition, 'altitude' | 'parallacticAngle'>,
			darkness: number, lighting: MoonLighting, width: number, height: number, skyTop: number) {
			const { altitude, parallacticAngle } = position

			const radius = Math.max(17, Math.min(width * 0.022, 32))
			const diameter = radius * 2
			// Show a short, descending stretch of an ellipse wider than the scene.
			const angle = interpolate(42, 20, lighting.progress) * radians
			const span = width - diameter
			const skyHeight = Math.max(0, height - skyTop - diameter)
			const x = radius + span * (1.8 * Math.cos(angle) - 0.75)
			const y = height - radius - 1.1 * skyHeight * Math.sin(angle)
			// Ease into and out of view near moonrise and moonset.
			const opacity = lighting.opacity * Math.min(1, altitude / 6)

			const tilt = (-90 - illumination.angle + parallacticAngle) * radians
			context.save()
			context.translate(x, y)
			if (darkness) {
				shadow ??= makeShadow(image)
				context.globalAlpha = opacity * darkness
				if (shadow) context.drawImage(shadow, -radius, -radius, diameter, diameter)
			}
			context.globalAlpha = opacity

			const fraction = illumination.fraction
			outline ??= makePhaseOutline(fraction)
			context.rotate(tilt)
			context.scale(radius, radius)
			context.clip(outline.illuminated)
			context.rotate(-tilt)
			context.drawImage(image, -1, -1, 2, 2)
			context.rotate(tilt)
			context.globalAlpha = opacity * Math.min(1, (1 - fraction) * 15)
			context.lineCap = 'round'
			context.lineJoin = 'round'
			context.lineWidth = Math.min(0.067, fraction * 0.85)
			context.strokeStyle = 'rgb(50 46 47 / 0.72)'
			context.stroke(outline.edge)
			context.lineWidth = Math.min(0.025, fraction * 0.4)
			context.strokeStyle = 'rgb(67 62 63 / 0.47)'
			context.stroke(outline.grain)
			context.restore()
		},
	}
}
