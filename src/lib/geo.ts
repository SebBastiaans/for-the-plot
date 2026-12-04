// Find which country lies under a point on the globe.
// Used for the globe's hover tooltip, so the globe doesn't have to draw an
// invisible shape for every country just to know what the mouse is over.

type Position = number[] // [lng, lat]
type Ring = Position[]

export type CountryFeature = {
	properties: { ISO_A2: string; NAME: string }
	geometry:
		{ type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] }
}

export type Coordinates = { lat: number; lng: number }

/** The first country whose shape contains the point, or null over sea. */
export function findCountryAt<Feature extends CountryFeature>(
	countries: Feature[],
	{ lat, lng }: Coordinates,
): Feature | null {
	for (const country of countries) {
		const { geometry } = country
		const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
		if (polygons.some((polygon) => polygonContains(polygon, lng, lat))) return country
	}
	return null
}

// A polygon is an outer ring followed by holes: the point must be inside the
// outer ring and outside every hole.
function polygonContains([outerRing, ...holes]: Ring[], lng: number, lat: number) {
	if (!outerRing || !ringContains(outerRing, lng, lat)) return false
	return !holes.some((hole) => ringContains(hole, lng, lat))
}

// Ray casting: count how often a horizontal line from the point crosses the
// ring's edges; an odd count means the point is inside. Flat lng/lat math is
// precise enough at hover scale, and the country data is already split at the
// date line.
function ringContains(ring: Ring, lng: number, lat: number) {
	let inside = false
	for (let current = 0, previous = ring.length - 1; current < ring.length; previous = current++) {
		const [currentLng, currentLat] = ring[current]!
		const [previousLng, previousLat] = ring[previous]!
		const crossesLatitude = currentLat! > lat !== previousLat! > lat
		if (
			crossesLatitude &&
			lng <
				((previousLng! - currentLng!) * (lat - currentLat!)) / (previousLat! - currentLat!) +
					currentLng!
		) {
			inside = !inside
		}
	}
	return inside
}
