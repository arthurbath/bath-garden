import './style.scss'

import Draggabilly from 'draggabilly'
import {
	AlarmClock, BatteryCharging, BookOpen, Camera, CarFront, CircleDollarSign,
	CloudLightning, Coffee, Compass, createElement, Disc3, Feather, FlaskConical,
	Gamepad2, Globe, Heart, Hourglass, type IconNode, KeyRound, Leaf, Lightbulb,
	Mail, Megaphone, Moon, Music, NotebookText, Paperclip, Phone, Rocket, Scissors,
	Settings, ShelvingUnit, Shield, Shirt, SquareCheckBig, Star, Tally5, Umbrella, Wrench, Zap,
} from 'lucide'

import { animateLandscape } from './landscape'
import { startSnowfall } from './snow'
import { animateTesseract } from './tesseract'

declare module 'draggabilly' {
	interface DraggabillyEventCallback {
		(eventName: 'pointerCancel', listener: () => void): Draggabilly
	}
}

// BathOS's Snake module uses a custom drawing with the same Lucide viewBox.
const snakeIcon: IconNode = [
	['path', { d: 'M12 17 C8 17 4 14 3 10' }],
	['path', { d: 'M12 17 L12 20' }],
	['path', { d: 'M12 20 L10 21.5' }],
	['path', { d: 'M12 20 L14 21.5' }],
	['path', { d: 'M12 3 C19 3 22 6 21 10' }],
	['path', { d: 'M16 8.5 L16 10' }],
	['path', { d: 'M21 10 C20 14 16 17 12 17' }],
	['path', { d: 'M3 10 C1.5 6 5 3 12 3' }],
	['path', { d: 'M8 8.5 L8 10' }],
]

const rubbleIcons = [
	// BathOS module icons, in the same order as its launcher registry.
	CircleDollarSign, Tally5, ShelvingUnit, CarFront, Heart,
	NotebookText, snakeIcon, SquareCheckBig, Shirt, Shield,
	AlarmClock, BatteryCharging, BookOpen, Camera, CloudLightning, Coffee,
	Compass, Disc3, Feather, FlaskConical, Gamepad2, Globe, Hourglass,
	KeyRound, Leaf, Lightbulb, Mail, Megaphone, Moon, Music, Paperclip,
	Phone, Rocket, Scissors, Settings, Star, Umbrella, Wrench, Zap,
]

type Face = 'center' | 'up' | 'right' | 'down' | 'left' | 'ahh'
type Channel = 'static' | 'eye'

const root = document.documentElement
const tiltAngle = Math.random() * 40 + 50
const tiltDirection = Math.random() < 0.5 ? 1 : -1
root.style.setProperty('--head-tilt-angle', `${tiltAngle * tiltDirection}deg`)

const requireElement = <ElementType extends Element>(selector: string): ElementType => {
	const element = document.querySelector<ElementType>(selector)

	if (!element) {
		throw new Error(`Missing required element: ${selector}`)
	}

	return element
}

const setFace = (artHead: HTMLElement, face: Face) => {
	artHead.dataset.face = face
}

const setChannel = (tvScreen: HTMLElement, channel: Channel) => {
	tvScreen.dataset.channel = channel
}

const waitForAnimations = (element: Element, subtree = false) =>
	Promise.allSettled(element.getAnimations({ subtree }).map(animation => animation.finished))

window.addEventListener('load', () => {
	const artHead = requireElement<HTMLElement>('.art-head')
	const tv = requireElement<HTMLElement>('.tv')
	const tvScreen = requireElement<HTMLElement>('.tv__screen')
	const landscape = requireElement<HTMLElement>('.landscape')
	const intro = requireElement<HTMLElement>('.site-intro')
	const earth = requireElement<HTMLElement>('.landscape__earth')
	const stars = requireElement<HTMLCanvasElement>('.landscape__stars')
	const rubble = requireElement<HTMLElement>('.rubble')
	const rubbleBits = rubble.querySelectorAll<HTMLElement>('.rubble__bit')
	const tesseract = requireElement<HTMLCanvasElement>('.tesseract')
	const stopLandscape = animateLandscape(landscape, stars, tv, intro)
	const snow = new Date().getMonth() === 11
		? startSnowfall(landscape, earth, requireElement<HTMLImageElement>('.tv__set'), requireElement<HTMLImageElement>('.art-body'))
		: undefined

	const headChange = (event: MouseEvent) => {
		const artHeadRect = artHead.getBoundingClientRect()

		if ((event.clientX > artHeadRect.left && event.clientX < artHeadRect.right) && (event.clientY > artHeadRect.top && event.clientY < artHeadRect.bottom)) {
			setFace(artHead, 'center')
			return
		}

		const artHeadCenter = {
			top: artHeadRect.top + (artHeadRect.height / 2),
			left: artHeadRect.left + (artHeadRect.width / 2),
		}

		const angle = Math.atan2(event.clientY - artHeadCenter.top, event.clientX - artHeadCenter.left) * 180 / Math.PI

		if (angle >= -112.5 && angle <= -67.5) {
			setFace(artHead, 'up')
		}
		else if (angle >= -22.5 && angle <= 22.5) {
			setFace(artHead, 'right')
		}
		else if (angle >= 67.5 && angle <= 112.5) {
			setFace(artHead, 'down')
		}
		else if ((angle >= 157.5 && angle <= 180) || (angle >= -180 && angle <= -157.5)) {
			setFace(artHead, 'left')
		}
		else {
			setFace(artHead, 'center')
		}
	}

	document.addEventListener('mousemove', headChange)

	const draggableHead = new Draggabilly(artHead, {
		containment: '.landscape__sky',
	})

	draggableHead.on('pointerDown', () => {
		snow?.pauseSpawning()
		setFace(artHead, 'ahh')
		setChannel(tvScreen, 'eye')
	})

	const resetPickup = () => {
		snow?.resumeSpawning()
		setFace(artHead, 'center')
		setChannel(tvScreen, 'static')
	}

	draggableHead.on('staticClick', resetPickup)

	draggableHead.on('pointerCancel', () => {
		artHead.classList.remove('is-pointer-down')
		if (artHead.classList.contains('is-dragging')) {
			draggableHead.dragEnd()
			artHead.style.removeProperty('left')
			artHead.style.removeProperty('top')
			document.addEventListener('mousemove', headChange)
		}
		resetPickup()
	})

	draggableHead.on('dragStart', () => {
		document.removeEventListener('mousemove', headChange)
		setFace(artHead, 'ahh')
	})

	draggableHead.on('dragEnd', async event => {
		// A cancellation ends Draggabilly's drag without a release event.
		if (!event) return
		draggableHead.disable()

		const tvBottom = parseFloat(window.getComputedStyle(tv).bottom)
		const dropZone = tvBottom * 0.8
		const dropPadding = tvBottom * 0.1
		const artHeadHeight = parseFloat(window.getComputedStyle(artHead).height)

		const headDropFloor = Math.random() * dropZone + dropPadding
		const headDropFloorTop = window.innerHeight - artHeadHeight - headDropFloor

		root.style.setProperty('--head-drop-ceiling', `${draggableHead.position.y}px`)
		root.style.setProperty('--head-drop-floor', `${headDropFloorTop}px`)

		artHead.classList.add('art-head--dropped')
		await waitForAnimations(artHead)

		const availableIcons = [...rubbleIcons]
		const rubbleGlyphs = Array.from(rubbleBits, bit => {
			const index = Math.floor(Math.random() * availableIcons.length)
			const [icon] = availableIcons.splice(index, 1)
			const glyph = createElement(icon)
			bit.append(glyph)
			return glyph
		})
		rubble.hidden = false

		const headBounds = artHead.getBoundingClientRect()
		const earthBounds = earth.getBoundingClientRect()
		const rubbleBounds = rubble.getBoundingClientRect()
		const headCenterX = headBounds.left + headBounds.width / 2
		const headCenterY = headBounds.top + headBounds.height / 2
		// Average the icon centers so the wider lower rows count toward the pile's center.
		let glyphCenterSumX = 0
		let glyphCenterSumY = 0
		for (const glyph of rubbleGlyphs) {
			const { left, top, width, height } = glyph.getBoundingClientRect()
			glyphCenterSumX += left + width / 2 - rubbleBounds.left
			glyphCenterSumY += top + height / 2 - rubbleBounds.top
		}
		const rubbleCenterX = glyphCenterSumX / rubbleGlyphs.length
		const rubbleCenterY = glyphCenterSumY / rubbleGlyphs.length

		setChannel(tvScreen, 'static')
		rubble.style.left = `${headCenterX - earthBounds.left - rubbleCenterX}px`
		rubble.style.top = `${headCenterY - earthBounds.top - rubbleCenterY}px`

		rubbleBits.forEach(rubbleBit => {
			rubbleBit.style.setProperty('--rubble-delay', `${Math.random() * 1000 + 500}ms`)
			rubbleBit.classList.add('rubble__bit--appeared')
		})

		artHead.classList.add('art-head--faded')
		await Promise.all([waitForAnimations(artHead), waitForAnimations(rubble, true)])

		artHead.remove()
		await Promise.all([
			new Promise<void>(resolve => window.setTimeout(resolve, 2000)),
			snow?.waitForLanding(),
		])

		landscape.inert = true
		stopLandscape()
		root.classList.add('is-tesseract-revealed')
		animateTesseract(tesseract)
		await waitForAnimations(landscape, true)
		stars.width = stars.height = 0
		snow?.remove()
	})

	root.classList.add('is-ready')
})
