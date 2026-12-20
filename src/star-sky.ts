import { brightStars } from './bright-stars'

const radians = Math.PI / 180
// A southeast-facing view from Princeton, New Jersey.
const latitude = 40.3503 * radians
const longitude = -74.6595
const viewAzimuth = 135 * radians
const viewElevation = 39 * radians
const hourMilliseconds = 3_600_000
const j2000 = Date.UTC(2000, 0, 1, 12)
const timeZone = 'America/New_York'
const princetonDate = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' })
const princetonHour = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' })
const sinLatitude = Math.sin(latitude)
const cosLatitude = Math.cos(latitude)
const sinAzimuth = Math.sin(viewAzimuth)
const cosAzimuth = Math.cos(viewAzimuth)
const sinElevation = Math.sin(viewElevation)
const cosElevation = Math.cos(viewElevation)
const tanElevation = Math.tan(viewElevation)

const stars = brightStars.map(([ra, dec, magnitude]) => ({
	sinRightAscension: Math.sin(ra * radians),
	cosRightAscension: Math.cos(ra * radians),
	sinDeclination: Math.sin(dec * radians),
	cosDeclination: Math.cos(dec * radians),
	radius: Math.max(0.45, 1.55 - magnitude * 0.24),
	brightness: Math.min(1, 0.96 - magnitude * 0.15),
	revealThreshold: Math.max(0.08, 0.12 + magnitude * 0.12),
}))

const getPrincetonNoon = () => {
	const dateParts = princetonDate.formatToParts(Date.now())
	const { year, month, day } = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]))
	const utcNoon = Date.UTC(Number(year), Number(month) - 1, Number(day), 12)
	const offset = Number(princetonHour.format(utcNoon)) - 12
	return (utcNoon - offset * hourMilliseconds - j2000) / (24 * hourMilliseconds)
}

export const createStarSky = (canvas: HTMLCanvasElement) => {
	let width = 0
	let height = 0
	let hour = 0
	let darkness = 0
	let noonDays = 0
	let context: CanvasRenderingContext2D | null | undefined

	const draw = () => {
		if (!darkness || !width || !height) {
			if (canvas.width || canvas.height) canvas.width = canvas.height = 0
			return
		}

		if (context === undefined) context = canvas.getContext('2d')
		if (!context) return

		const pixelRatio = Math.min(window.devicePixelRatio, 2)
		const pixelWidth = Math.round(width * pixelRatio)
		const pixelHeight = Math.round(height * pixelRatio)
		if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
			canvas.width = pixelWidth
			canvas.height = pixelHeight
			context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
		}
		context.clearRect(0, 0, width, height)
		context.fillStyle = '#eef4ff'

		// Use USNO mean sidereal time and count forward from local noon through midnight.
		const days = noonDays + ((hour + 12) % 24) / 24
		const siderealAngle = ((18.697375 + 24.065709824279 * days) * 15 + longitude) % 360 * radians
		const sinSidereal = Math.sin(siderealAngle)
		const cosSidereal = Math.cos(siderealAngle)
		const focalLength = height / (tanElevation + Math.tan(88 * radians - viewElevation))
		const centerY = height - focalLength * tanElevation

		for (const star of stars) {
			if (darkness <= star.revealThreshold) continue

			// Convert equatorial coordinates to east, north and up at the observer.
			const cosHourAngle = cosSidereal * star.cosRightAscension + sinSidereal * star.sinRightAscension
			const sinHourAngle = sinSidereal * star.cosRightAscension - cosSidereal * star.sinRightAscension
			const equatorial = star.cosDeclination * cosHourAngle
			const east = -star.cosDeclination * sinHourAngle
			const north = star.sinDeclination * cosLatitude - equatorial * sinLatitude
			const up = star.sinDeclination * sinLatitude + equatorial * cosLatitude
			if (up <= 0) continue

			// Project onto a camera plane whose bottom edge follows the horizon.
			const forward = east * sinAzimuth + north * cosAzimuth
			const depth = forward * cosElevation + up * sinElevation
			if (depth <= 0) continue

			const horizontal = east * cosAzimuth - north * sinAzimuth
			const vertical = up * cosElevation - forward * sinElevation
			const x = width / 2 + focalLength * horizontal / depth
			const y = centerY - focalLength * vertical / depth
			if (x < 0 || x > width || y < 0 || y > height) continue

			const fade = (darkness - star.revealThreshold) / (1 - star.revealThreshold)
			const horizonFade = Math.min(1, up / 0.16)
			context.globalAlpha = fade * star.brightness * horizonFade
			context.beginPath()
			context.arc(x, y, star.radius, 0, 2 * Math.PI)
			context.fill()
		}
	}

	const observer = new ResizeObserver(([{ contentRect }]) => {
		width = contentRect.width
		height = contentRect.height
		draw()
	})
	observer.observe(canvas)

	return {
		render(localHour: number, night: number) {
			if (night && !darkness) noonDays = getPrincetonNoon()
			hour = localHour
			darkness = night
			draw()
		},
		stop() {
			observer.disconnect()
		},
	}
}
