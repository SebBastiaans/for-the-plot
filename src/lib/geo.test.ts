import { describe, expect, it } from 'vitest'
import { findCountryAt, type CountryFeature } from './geo'

// A square "country" from lng 0..10, lat 0..10 with a hole from 4..6 (like Lesotho in South Africa)
const squareWithHole: CountryFeature = {
	properties: { ISO_A2: 'AA', NAME: 'Squareland' },
	geometry: {
		type: 'Polygon',
		coordinates: [
			[
				[0, 0],
				[10, 0],
				[10, 10],
				[0, 10],
				[0, 0],
			],
			[
				[4, 4],
				[6, 4],
				[6, 6],
				[4, 6],
				[4, 4],
			],
		],
	},
}

// Two islands far apart, as one MultiPolygon
const islands: CountryFeature = {
	properties: { ISO_A2: 'BB', NAME: 'Islandia' },
	geometry: {
		type: 'MultiPolygon',
		coordinates: [
			[
				[
					[20, 20],
					[22, 20],
					[22, 22],
					[20, 22],
					[20, 20],
				],
			],
			[
				[
					[-30, -5],
					[-28, -5],
					[-28, -3],
					[-30, -3],
					[-30, -5],
				],
			],
		],
	},
}

const countries = [squareWithHole, islands]

describe('findCountryAt', () => {
	it('finds the country that contains the point', () =>
		expect(findCountryAt(countries, { lat: 2, lng: 2 })?.properties.ISO_A2).toBe('AA'))
	it('ignores points inside a hole', () =>
		expect(findCountryAt(countries, { lat: 5, lng: 5 })).toBeNull())
	it('finds every part of a multipolygon', () => {
		expect(findCountryAt(countries, { lat: 21, lng: 21 })?.properties.ISO_A2).toBe('BB')
		expect(findCountryAt(countries, { lat: -4, lng: -29 })?.properties.ISO_A2).toBe('BB')
	})
	it('returns null over the ocean', () =>
		expect(findCountryAt(countries, { lat: -40, lng: 100 })).toBeNull())
})
