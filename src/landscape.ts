import { createStarSky } from './star-sky'

const colorProperties = ['--sky-top', '--sky-middle', '--sky-horizon', '--grass-near', '--grass-far', '--sun-color']
const midnight = ['030408', '05070c', '090d17', '131b10', '222e1b', '1c263c']
const civilDawn = 5.15
const daybreak = 5.7
const evening = 19
const sunset = 20.45
const cycleDuration = 90_000
const maxFrameInterval = 1000 / 30

// Princeton's mid-July sunset is around 8:27 PM, with full darkness just after 10:25 PM.
const lighting: [hour: number, colors: string[], horizonGlow: number, darkness: number][] = [
	[0, midnight, 0, 1],
	[3.72, midnight, 0, 1],
	[4.48, ['0b1227', '222c49', '584964', '1c2718', '3a432f', 'bb8b7d'], 0.24, 0.53],
	[civilDawn, ['1b2b4d', '645879', 'bc7d79', '222b18', '56573a', 'e6a78d'], 0.45, 0],
	[daybreak, ['375987', '8b86ae', 'f9ba91', '303b21', '77754d', 'ffddaa'], 0.63, 0],
	[7.6, ['4585c1', '83b2d9', 'f7e2bd', '415726', '96a158', 'ffe5b9'], 0.29, 0],
	[11, ['2b78bd', '71b5ea', 'cae9f6', '4c652a', '8ea44e', 'e6f4f5'], 0, 0],
	[16, ['347ebe', '7fb6df', 'd8edf3', '475e28', '8b9e4b', 'fff0cd'], 0, 0],
	[evening, ['3c6f9d', '9ea1ba', 'ffddb1', '414e25', '8f9250', 'ffe3a9'], 0.32, 0],
	[sunset, ['263857', '976373', 'ffbb81', '303a22', '696642', 'ffd9a0'], 0.52, 0],
	[21, ['10182d', '414463', 'b27276', '20291a', '484c36', 'cc8e7b'], 0.22, 0.16],
	[21.65, ['070b16', '111b32', '2d3452', '182214', '2f3a26', '5c627d'], 0.06, 0.65],
	[22.43, midnight, 0, 1],
	[24, midnight, 0, 1],
]

const stops = lighting.map(([hour, colors, horizonGlow, darkness]) => ({
	hour,
	colors: colors.map(color => [0, 2, 4].map(offset => parseInt(color.slice(offset, offset + 2), 16))),
	horizonGlow,
	darkness,
}))

const interpolate = (from: number, to: number, progress: number) => from + (to - from) * progress

const smoothstep = (progress: number) => {
	const clamped = Math.min(1, Math.max(0, progress))
	return clamped ** 2 * (3 - 2 * clamped)
}

const createLandscapeRenderer = (landscape: HTMLElement, canvas: HTMLCanvasElement, tv: HTMLElement, intro: HTMLElement) => {
	const starSky = createStarSky(canvas, intro)

	return {
		render(hour: number) {
			const next = stops.findIndex(stop => stop.hour > hour)
			const end = next === -1 ? stops.length - 1 : next
			const from = stops[end - 1]
			const to = stops[end]
			const progress = (hour - from.hour) / (to.hour - from.hour)
			const blend = smoothstep(progress)

			colorProperties.forEach((property, index) => {
				const color = from.colors[index].map((value, channel) =>
					Math.round(interpolate(value, to.colors[index][channel], blend)),
				)
				landscape.style.setProperty(property, `rgb(${color.join(',')})`)
			})
			landscape.style.setProperty('--sun-position', hour < 12 ? '23%' : '78%')
			landscape.style.setProperty('--sun-strength', interpolate(from.horizonGlow, to.horizonGlow, blend).toFixed(3))
			// Move from one viewport width to one cloud width past the left edge.
			const cloudProgress = Math.min(1, Math.max(0, (hour - civilDawn) / (sunset - civilDawn)))
			landscape.style.setProperty('--cloud-x', `calc(${(1 - cloudProgress) * 100}vw - ${cloudProgress * 100}%)`)

			const darkness = interpolate(from.darkness, to.darkness, blend)
			const moonOpacity = hour < 12
				? 1 - smoothstep((hour - civilDawn) / (daybreak - civilDawn))
				: smoothstep((hour - evening) / (sunset - evening))
			const moonProgress = ((hour + 24 - evening) % 24) / (24 - evening + daybreak)
			const nightAngle = hour * Math.PI / 12
			const glowPulse = Math.sin(nightAngle * 31) * 0.08 + Math.sin(nightAngle * 73) * 0.04
			tv.style.setProperty('--tv-glow-strength', (darkness * (0.86 + glowPulse)).toFixed(3))
			tv.style.setProperty('--tv-glow-spread', (1 + glowPulse * 0.4).toFixed(3))
			starSky.render(hour, darkness, { opacity: moonOpacity, progress: moonProgress })
		},
		stop: starSky.stop,
	}
}

export const animateLandscape = (landscape: HTMLElement, canvas: HTMLCanvasElement, tv: HTMLElement, intro: HTMLElement) => {
	const localTime = new Date()
	const initialHour = localTime.getHours() + localTime.getMinutes() / 60 + localTime.getSeconds() / 3600
	const renderer = createLandscapeRenderer(landscape, canvas, tv, intro)
	const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
	let elapsed = 0
	let previousFrame: number | undefined
	let frame = 0

	const animate = (timestamp: number) => {
		if (previousFrame !== undefined) {
			// Advance by at most one 30 Hz frame so stalls never skip lighting states.
			elapsed = (elapsed + Math.min(timestamp - previousFrame, maxFrameInterval)) % cycleDuration
			renderer.render((initialHour + elapsed * 24 / cycleDuration) % 24)
		}
		previousFrame = timestamp
		frame = requestAnimationFrame(animate)
	}

	const syncMotion = () => {
		cancelAnimationFrame(frame)
		previousFrame = undefined
		if (!reducedMotion.matches && !document.hidden) frame = requestAnimationFrame(animate)
	}

	renderer.render(initialHour)
	reducedMotion.addEventListener('change', syncMotion)
	document.addEventListener('visibilitychange', syncMotion)
	syncMotion()

	return () => {
		cancelAnimationFrame(frame)
		reducedMotion.removeEventListener('change', syncMotion)
		document.removeEventListener('visibilitychange', syncMotion)
		renderer.stop()
	}
}
