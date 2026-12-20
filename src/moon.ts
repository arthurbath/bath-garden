import { getMoonIllumination, getMoonPosition, type MoonPosition } from 'suncalc'
import moonImage from './images/moon.png'
import { latitude, longitude, millisecondsPerHour } from './princeton-sky'

const radians = Math.PI / 180
const samplesPerHour = 4
const interpolate = (from: number, to: number, progress: number) => from + (to - from) * progress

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

export const createMoon = (redraw: () => void) => {
	const image = new Image()
	image.onload = redraw
	image.src = moonImage
	let shadow: HTMLCanvasElement | undefined
	let illumination = { fraction: 0, angle: 0 }
	let noon = 0
	let track: MoonPosition[] = []

	return {
		stop() {
			image.onload = null
		},
		startNight(localNoon: number) {
			illumination = getMoonIllumination(new Date(Date.now()))
			if (noon === localNoon) return

			noon = localNoon
			track = Array.from({ length: 24 * samplesPerHour + 1 }, (_, index) => {
				const instant = new Date(noon + index * millisecondsPerHour / samplesPerHour)
				return getMoonPosition(instant, latitude, longitude)
			})
		},
		draw(context: CanvasRenderingContext2D, hoursSinceNoon: number, darkness: number, width: number, height: number, skyTop: number) {
			if (!image.naturalWidth || illumination.fraction < 0.005 || !track.length) return

			const sample = hoursSinceNoon * samplesPerHour
			const index = Math.floor(sample)
			const from = track[index]
			const to = track[index + 1]
			const progress = sample - index
			const altitude = interpolate(from.altitude, to.altitude, progress)
			if (altitude <= 0) return

			const radius = Math.max(17, Math.min(width * 0.022, 32))
			// Use a wide view of the southern sky so the paper Moon can reach both horizons.
			const azimuth = interpolate(from.azimuth, to.azimuth, progress)
			const x = radius + (width - 2 * radius) * (azimuth - 45) / 270
			const y = height + radius - (0.9 * (height - skyTop) + radius) * Math.sin(altitude * radians)

			const parallactic = interpolate(from.parallacticAngle, to.parallacticAngle, progress)
			const tilt = (-90 - illumination.angle + parallactic) * radians
			const diameter = radius * 2
			shadow ??= makeShadow(image)
			context.save()
			context.globalAlpha = Math.min(1, darkness * 2.5)
			context.translate(x, y)
			if (shadow) context.drawImage(shadow, -radius, -radius, diameter, diameter)

			// A half ellipse traces the terminator. The rest of the mask lets the pencil edge show through.
			const terminator = 1 - 2 * illumination.fraction
			context.rotate(tilt)
			context.beginPath()
			context.ellipse(0, 0, radius * Math.abs(terminator), radius, 0, -Math.PI / 2, Math.PI / 2, terminator < 0)
			context.lineTo(0, diameter)
			context.lineTo(diameter, diameter)
			context.lineTo(diameter, -diameter)
			context.lineTo(0, -diameter)
			context.closePath()
			context.clip()
			context.rotate(-tilt)
			context.drawImage(image, -radius, -radius, diameter, diameter)
			context.restore()
		},
	}
}
