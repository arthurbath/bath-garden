import { getMoonIllumination, getMoonPosition, type MoonPosition } from 'suncalc'
import moonImage from './images/moon.png'
import { getPrincetonNoon, latitude, longitude, millisecondsPerHour } from './princeton-sky'

const radians = Math.PI / 180
const samplesPerHour = 4
const samplesPerDay = 24 * samplesPerHour
const interpolate = (from: number, to: number, progress: number) => from + (to - from) * progress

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

export const createMoon = (redraw: () => void) => {
	const image = new Image()
	image.onload = redraw
	image.src = moonImage
	let shadow: HTMLCanvasElement | undefined
	let illumination = { fraction: 0, angle: 0 }
	let illuminationMinute = -1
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
				azimuth: interpolate(from.azimuth, to.azimuth, progress),
				parallacticAngle: interpolate(from.parallacticAngle, to.parallacticAngle, progress),
			}
		},
		draw(context: CanvasRenderingContext2D, position: Pick<MoonPosition, 'altitude' | 'azimuth' | 'parallacticAngle'>,
			darkness: number, width: number, height: number, skyTop: number) {
			const { altitude, azimuth, parallacticAngle } = position

			const radius = Math.max(17, Math.min(width * 0.022, 32))
			// Use a wide view of the southern sky so the paper Moon can reach both horizons.
			const x = radius + (width - 2 * radius) * (azimuth - 45) / 270
			const y = height + radius - (0.9 * (height - skyTop) + radius) * Math.sin(altitude * radians)

			const tilt = (-90 - illumination.angle + parallacticAngle) * radians
			const diameter = radius * 2
			context.save()
			context.translate(x, y)
			if (darkness) {
				shadow ??= makeShadow(image)
				context.globalAlpha = darkness
				if (shadow) context.drawImage(shadow, -radius, -radius, diameter, diameter)
			}
			context.globalAlpha = 1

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
