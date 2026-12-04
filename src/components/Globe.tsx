import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import GlobeGL, { type GlobeMethods } from 'react-globe.gl'
import * as THREE from 'three'
import { findCountryAt, type CountryFeature } from '@/lib/geo'

export type CountryStatus = { status: 'visited' | 'planned'; trips: number }

type Feature = CountryFeature
type HoveredCountry = { code: string; name: string; x: number; y: number }

function readColors() {
	const styles = getComputedStyle(document.documentElement)
	const token = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback
	return {
		visited: token('--globe-visited', '#7ee08a'),
		planned: token('--globe-planned', '#f5bb55'),
		ocean: token('--globe-ocean', '#1d3b5c'),
		land: token('--globe-land', '#cfe6bf'),
		label: token('--globe-label', '#2b3a2e'),
	}
}

/** hex (#rrggbb) + opacity → rgba() string */
function withOpacity(hex: string, opacity: number) {
	const digits = hex.replace('#', '')
	if (digits.length !== 6) return hex
	const value = parseInt(digits, 16)
	return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${opacity})`
}

/** Rough center of a country: the average point of its largest outline. */
function centerOf({ geometry }: Feature) {
	const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
	const outline = polygons.reduce((largest, polygon) =>
		polygon[0]!.length > largest[0]!.length ? polygon : largest,
	)[0]!
	const lng = outline.reduce((sum, point) => sum + point[0]!, 0) / outline.length
	const lat = outline.reduce((sum, point) => sum + point[1]!, 0) / outline.length
	return { lat, lng }
}

export default function Globe({
	statuses,
	onCountryClick,
}: {
	statuses: Record<string, CountryStatus>
	onCountryClick: (code: string) => void
}) {
	const globeRef = useRef<GlobeMethods | undefined>(undefined)
	const wrapperRef = useRef<HTMLDivElement>(null)
	const [features, setFeatures] = useState<Feature[]>([])
	const [size, setSize] = useState({ width: 800, height: 700 })
	const [hovered, setHovered] = useState<HoveredCountry | null>(null)
	const [colors, setColors] = useState(readColors)
	const paused = useRef(false) // true from grab until 5s after release
	const hoverFrame = useRef(0)
	// kept in a ref so a new click handler from the page doesn't rebuild the globe
	const onCountryClickRef = useRef(onCountryClick)
	onCountryClickRef.current = onCountryClick

	// follow the device's light/dark switch live
	useEffect(() => {
		const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')
		const updateColors = () => setColors(readColors())
		darkQuery.addEventListener('change', updateColors)
		return () => darkQuery.removeEventListener('change', updateColors)
	}, [])

	useEffect(() => {
		fetch('/data/countries.geojson')
			.then((response) => response.json())
			.then((data) => setFeatures(data.features))
	}, [])

	useEffect(() => {
		const wrapper = wrapperRef.current
		if (!wrapper) return
		const resizeObserver = new ResizeObserver(
			([entry]) =>
				entry && setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
		)
		resizeObserver.observe(wrapper)
		// Let the mouse wheel scroll the page instead of zooming the globe.
		const stopWheel = (event: WheelEvent) => event.stopPropagation()
		wrapper.addEventListener('wheel', stopWheel, { capture: true })
		return () => {
			resizeObserver.disconnect()
			wrapper.removeEventListener('wheel', stopWheel, { capture: true })
			cancelAnimationFrame(hoverFrame.current)
		}
	}, [])

	useEffect(() => {
		const globe = globeRef.current
		if (!globe) return
		const controls = globe.controls()
		controls.autoRotate = !paused.current // don't restart the spin during the post-grab pause
		controls.autoRotateSpeed = 0.5
		controls.enableZoom = false
		globe.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
	}, [features])

	// stop spinning while grabbed, resume 5s after letting go
	useEffect(() => {
		const globe = globeRef.current
		if (!globe) return
		const controls = globe.controls()
		let resumeTimer: ReturnType<typeof setTimeout> | undefined
		const pause = () => {
			clearTimeout(resumeTimer)
			paused.current = true
			controls.autoRotate = false
		}
		const resumeLater = () => {
			clearTimeout(resumeTimer)
			resumeTimer = setTimeout(() => {
				paused.current = false
				controls.autoRotate = true
			}, 5000)
		}
		controls.addEventListener('start', pause)
		controls.addEventListener('end', resumeLater)
		return () => {
			clearTimeout(resumeTimer)
			controls.removeEventListener('start', pause)
			controls.removeEventListener('end', resumeLater)
		}
	}, [features])

	// fixed camera distance so the globe fills its box and never changes size
	useEffect(() => {
		globeRef.current?.pointOfView({ lat: 25, lng: 10, altitude: 1.55 }, 0)
	}, [features])

	const material = useMemo(() => {
		// simple landscape map (deserts, forests, ice, mountain shading) under the country shapes
		const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
		const map = new THREE.TextureLoader().load(
			`/textures/globe-${dark ? 'dark' : 'light'}.webp?v=4`,
		)
		map.colorSpace = THREE.SRGBColorSpace
		map.anisotropy = 16
		map.generateMipmaps = true
		map.minFilter = THREE.LinearMipmapLinearFilter
		return new THREE.MeshPhongMaterial({
			map,
			color: '#ffffff',
			emissive: '#ffffff',
			emissiveMap: map,
			emissiveIntensity: dark ? 0.35 : 0.25,
			shininess: 0,
		})
	}, [colors.ocean])

	// Only crossed-off countries get a shape. Drawing an invisible shape for every
	// other country cost ~95% of each frame; hover uses findCountryAt instead.
	const crossedOff = useMemo(
		() => features.filter((feature) => statuses[feature.properties.ISO_A2]),
		[features, statuses],
	)

	// pulsing rings on every crossed-off country
	const rings = useMemo(
		() =>
			crossedOff.map((feature) => ({
				...centerOf(feature),
				color:
					statuses[feature.properties.ISO_A2]?.status === 'visited'
						? colors.visited
						: colors.planned,
			})),
		[crossedOff, statuses, colors],
	)

	// every country's name at its center
	const labels = useMemo(
		() => features.map((feature) => ({ ...centerOf(feature), name: feature.properties.NAME })),
		[features],
	)

	// The globe only re-renders when its own data changes, not on every hover:
	// new accessor functions would make react-globe.gl rebuild its layers.
	const globeElement = useMemo(
		() => (
			<GlobeGL
				ref={globeRef}
				width={size.width}
				height={size.height}
				backgroundColor="rgba(0,0,0,0)"
				globeMaterial={material}
				showAtmosphere={false}
				labelsData={labels}
				labelText={(label: object) => (label as { name: string }).name}
				labelSize={0.6}
				labelDotRadius={0}
				labelAltitude={0.004}
				labelResolution={1}
				labelColor={() => colors.label}
				ringsData={rings}
				ringColor={(ring: object) => (progress: number) =>
					withOpacity((ring as { color: string }).color, 1 - progress)
				}
				ringMaxRadius={4}
				ringPropagationSpeed={2}
				ringRepeatPeriod={1400}
				polygonsData={crossedOff}
				polygonsTransitionDuration={200}
				polygonAltitude={0.004}
				polygonCapCurvatureResolution={1}
				polygonCapColor={(feature: object) =>
					withOpacity(
						statuses[(feature as Feature).properties.ISO_A2]?.status === 'visited'
							? colors.visited
							: colors.planned,
						0.6,
					)
				}
				polygonSideColor={() => 'rgba(0,0,0,0)'}
				polygonStrokeColor={() => null}
				onPolygonClick={(feature: object) =>
					onCountryClickRef.current((feature as Feature).properties.ISO_A2)
				}
			/>
		),
		[size, material, labels, rings, crossedOff, statuses, colors],
	)

	// Find the country under the pointer, at most once per frame.
	const updateHovered = (event: PointerEvent<HTMLDivElement>) => {
		const bounds = event.currentTarget.getBoundingClientRect()
		const x = event.clientX - bounds.left
		const y = event.clientY - bounds.top
		cancelAnimationFrame(hoverFrame.current)
		hoverFrame.current = requestAnimationFrame(() => {
			const coordinates = globeRef.current?.toGlobeCoords(x, y)
			const country = coordinates ? findCountryAt(features, coordinates) : null
			setHovered(
				country ? { code: country.properties.ISO_A2, name: country.properties.NAME, x, y } : null,
			)
		})
	}

	const clearHovered = () => {
		cancelAnimationFrame(hoverFrame.current)
		setHovered(null)
	}

	const hoveredStatus = hovered ? statuses[hovered.code] : undefined
	const hoveredDetail = !hoveredStatus
		? 'Not crossed off yet'
		: hoveredStatus.status === 'visited'
			? `${hoveredStatus.trips} trip${hoveredStatus.trips === 1 ? '' : 's'} · tap to open`
			: 'Planned trip'

	return (
		<div
			ref={wrapperRef}
			tabIndex={0}
			aria-label="Interactive globe of the countries we've visited — drag to spin"
			className="globe-touch relative h-full w-full cursor-grab rounded-full bg-transparent active:cursor-grabbing"
			onPointerMove={updateHovered}
			onPointerLeave={clearHovered}
		>
			{globeElement}
			{hovered && (
				<div className="globe-tooltip" style={{ left: hovered.x, top: hovered.y }}>
					{hovered.name}
					<span className="globe-tooltip-detail">{hoveredDetail}</span>
				</div>
			)}
		</div>
	)
}
