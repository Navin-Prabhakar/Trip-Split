import { describe, expect, it } from 'vitest';
import {
  estimateLegTravel,
  getGenericStopTips,
  haversineKm,
  lookupCitySuggestion,
} from './suggestions';

describe('Route Suggestions & Geo Travel Estimator', () => {
  it('looks up known cities case-insensitively and handles substring matches', () => {
    const jaipur = lookupCitySuggestion('  JAIPUR ');
    expect(jaipur).not.toBeNull();
    expect(jaipur?.places.length).toBeGreaterThan(0);

    const udaipur = lookupCitySuggestion('Udaipur City');
    expect(udaipur).not.toBeNull();

    expect(lookupCitySuggestion('Atlantis')).toBeNull();
  });

  it('returns curated tips for known cities and clean fallbacks for custom stops', () => {
    const known = getGenericStopTips('Pushkar');
    expect(known.localFood).toContain('Malpua');

    const custom = getGenericStopTips('Kumbhalgarh');
    expect(custom.places[0]).toContain('Kumbhalgarh');
    expect(custom.localFood.length).toBeGreaterThan(0);
  });

  it('computes Haversine distance accurately and estimates leg travel by mode', () => {
    const delhi = lookupCitySuggestion('Delhi')!;
    const jaipur = lookupCitySuggestion('Jaipur')!;

    expect(haversineKm(delhi, delhi)).toBeCloseTo(0, 5);
    const km = haversineKm(delhi, jaipur);
    expect(km).toBeGreaterThan(220);
    expect(km).toBeLessThan(270);

    const carEst = estimateLegTravel(delhi, jaipur, 'car');
    const flightEst = estimateLegTravel(delhi, jaipur, 'flight');
    const walkEst = estimateLegTravel(delhi, jaipur, 'walking');

    expect(carEst).not.toBeNull();
    expect(flightEst).not.toBeNull();
    expect(walkEst).not.toBeNull();
    expect(flightEst!.distanceKm).toBeLessThan(carEst!.distanceKm);
    expect(estimateLegTravel(null, jaipur, 'bus')).toBeNull();
  });
});
