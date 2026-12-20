import type { Scribble } from './snow'

type Point = readonly [x: number, y: number]
type Surface = { outline: readonly Point[], capacity: number, dusting: number }
type Mark = { flake: Scribble, x: number, y: number }
type Paint = (context: CanvasRenderingContext2D, flake: Scribble, x: number, y: number) => void

// Coordinates follow the cabinet in tv.svg and the upward-facing areas of body.png.
const tvSurfaces: Surface[] = [
	{ outline: [[51, 2], [246, 2], [198, 44], [4, 44]], capacity: 75, dusting: 4 },
]
const bodySurfaces: Surface[] = [
	{ outline: [[164, 190], [232, 132], [241, 155], [177, 212]], capacity: 12, dusting: 1 },
	{ outline: [[325, 135], [400, 180], [399, 204], [324, 157]], capacity: 12, dusting: 1 },
	{ outline: [[194, 456], [342, 455], [335, 534], [158, 532]], capacity: 24, dusting: 2 },
]

// At a given x, choose a point between the far and near edges of a surface.
const surfaceY = (outline: readonly Point[], x: number, depth: number) => {
	let top = Infinity
	let bottom = -Infinity
	for (let index = 0; index < outline.length; index++) {
		const [x1, y1] = outline[index]
		const [x2, y2] = outline[(index + 1) % outline.length]
		if (x1 === x2 || x < Math.min(x1, x2) || x > Math.max(x1, x2)) continue
		const y = y1 + (y2 - y1) * (x - x1) / (x2 - x1)
		top = Math.min(top, y)
		bottom = Math.max(bottom, y)
	}
	if (top <= bottom) return top + (bottom - top) * depth
}

const createArtwork = (image: HTMLImageElement, className: string, surfaces: Surface[], referenceWidth: number) => {
	const canvas = document.createElement('canvas')
	const context = canvas.getContext('2d')
	if (!context || !image.naturalWidth || !image.naturalHeight) return
	canvas.className = className
	canvas.setAttribute('aria-hidden', 'true')
	canvas.style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`
	image.after(canvas)

	return {
		image, canvas, context,
		bounds: image.getBoundingClientRect(),
		radiusScale: 0.8 * image.naturalWidth / referenceWidth,
		surfaces: surfaces.map(surface => {
			const mask = new Path2D()
			surface.outline.forEach(([x, y], index) => index ? mask.lineTo(x, y) : mask.moveTo(x, y))
			mask.closePath()
			return { ...surface, mask, marks: [] as Mark[] }
		}),
	}
}

export const createArtworkSnow = (tv: HTMLImageElement, body: HTMLImageElement, makeScribble: () => Scribble, paint: Paint) => {
	const art = [
		createArtwork(body, 'art-body-snow', bodySurfaces, 145),
		createArtwork(tv, 'tv__snow', tvSurfaces, 220),
	].filter(piece => piece !== undefined)

	const addMark = (piece: typeof art[number], surface: typeof art[number]['surfaces'][number], flake: Scribble, x: number, y: number) => {
		if (surface.marks.length >= surface.capacity) return
		const mark = { flake: { ...flake, radius: flake.radius * piece.radiusScale }, x, y }
		surface.marks.push(mark)
		piece.context.save()
		piece.context.clip(surface.mask)
		paint(piece.context, mark.flake, x, y)
		piece.context.restore()
	}

	return {
		resize(ratio: number) {
			for (const piece of art) {
				const { image, canvas, context } = piece
				piece.bounds = image.getBoundingClientRect()
				canvas.width = Math.round(image.clientWidth * ratio)
				canvas.height = Math.round(image.clientHeight * ratio)
				context.setTransform(canvas.width / image.naturalWidth, 0, 0, canvas.height / image.naturalHeight, 0, 0)
				for (const surface of piece.surfaces) {
					if (!surface.marks.length) {
						const xs = surface.outline.map(([x]) => x)
						const min = Math.min(...xs)
						const span = Math.max(...xs) - min
						for (let index = 0; index < surface.dusting; index++) {
							const flake = makeScribble()
							const x = min + span * (0.2 + 0.6 * (index + flake.x) / surface.dusting)
							const y = surfaceY(surface.outline, x, 0.25 + 0.5 * flake.depth)
							if (y !== undefined) addMark(piece, surface, flake, x, y)
						}
						continue
					}
					context.save()
					context.clip(surface.mask)
					for (const mark of surface.marks) paint(context, mark.flake, mark.x, mark.y)
					context.restore()
				}
			}
		},
		land(flake: Scribble, x: number, fromY: number, toY: number) {
			// The closest flakes pass in front of the artwork all the way to the ground.
			if (flake.depth >= 0.88) return false
			for (const piece of art) {
				const { left, top, right, bottom, width, height } = piece.bounds
				if (x < left || x > right || toY < top || fromY > bottom) continue
				const artX = (x - left) / width * piece.image.naturalWidth
				for (const surface of piece.surfaces) {
					const artY = surfaceY(surface.outline, artX, 0.1 + flake.depth / 0.88 * 0.8)
					if (artY === undefined) continue
					const y = top + artY / piece.image.naturalHeight * height
					if (fromY > y || toY < y) continue
					addMark(piece, surface, flake, artX, artY)
					return true
				}
			}
			return false
		},
		clearGroundY(x: number, y: number, radius: number) {
			for (const { bounds } of art) {
				if (x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom) {
					y = bounds.bottom + radius
				}
			}
			return y
		},
	}
}
