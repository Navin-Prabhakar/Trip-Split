import type { TravelMode } from '@/types/trip';

export interface CityInfo {
  lat: number;
  lng: number;
  places: string[];
  localFood: string[];
}

const CITY_KNOWLEDGE_BASE: Record<string, CityInfo> = {
  delhi: {
    lat: 28.6139,
    lng: 77.209,
    places: ['India Gate', 'Humayun’s Tomb', 'Qutub Minar', 'Chandni Chowk'],
    localFood: ['Chole Bhature', 'Paranthe Wali Gali Parathas', 'Butter Chicken'],
  },
  'new delhi': {
    lat: 28.6139,
    lng: 77.209,
    places: ['India Gate', 'Lodhi Gardens', 'Red Fort'],
    localFood: ['Chole Bhature', 'Aloo Chaat', 'Kulfi'],
  },
  jaipur: {
    lat: 26.9124,
    lng: 75.7873,
    places: ['Amber Fort', 'Hawa Mahal', 'City Palace', 'Nahargarh Sunset Point'],
    localFood: ['Dal Baati Churma', 'Pyaaz Kachori', 'Ghevar', 'Lassi at MI Road'],
  },
  ajmer: {
    lat: 26.4499,
    lng: 74.6399,
    places: ['Ajmer Sharif Dargah', 'Ana Sagar Lake', 'Adhai Din Ka Jhonpra'],
    localFood: ['Kadhi Kachori', 'Sohan Halwa', 'Mawa Kachori'],
  },
  pushkar: {
    lat: 26.4897,
    lng: 74.5511,
    places: ['Pushkar Lake & Ghats', 'Brahma Temple', 'Savitri Mata Ropeway'],
    localFood: ['Malpua', 'Poha & Jalebi', 'Wood-fired Rooftop Thali'],
  },
  udaipur: {
    lat: 24.5854,
    lng: 73.7125,
    places: ['Lake Pichola Boat Ride', 'City Palace', 'Sajjangarh Monsoon Palace'],
    localFood: ['Dal Baati Churma', 'Mirchi Bada', 'Gatte ki Sabzi'],
  },
  jodhpur: {
    lat: 26.2389,
    lng: 73.0243,
    places: ['Mehrangarh Fort', 'Jaswant Thada', 'Clock Tower Market'],
    localFood: ['Mirchi Vada', 'Makhaniya Lassi', 'Mawa Kachori'],
  },
  jaisalmer: {
    lat: 26.9157,
    lng: 70.9083,
    places: ['Jaisalmer Fort', 'Sam Sand Dunes', 'Patwon Ki Haveli'],
    localFood: ['Ker Sangri', 'Ghotua Ladoo', 'Bhang Lassi'],
  },
  goa: {
    lat: 15.2993,
    lng: 74.124,
    places: ['Baga / Anjuna Beach', 'Chapora Fort', 'Fontainhas Latin Quarter'],
    localFood: ['Goan Fish Curry', 'Poi & Ross Omelette', 'Bebinca'],
  },
  mumbai: {
    lat: 19.076,
    lng: 72.8777,
    places: ['Marine Drive', 'Gateway of India', 'Colaba Causeway'],
    localFood: ['Vada Pav', 'Pav Bhaji', 'Bombay Sandwich'],
  },
  bengaluru: {
    lat: 12.9716,
    lng: 77.5946,
    places: ['Cubbon Park', 'Lalbagh Botanical Garden', 'Church Street'],
    localFood: ['Benne Masala Dosa', 'Filter Coffee', 'Bisi Bele Bath'],
  },
  bangalore: {
    lat: 12.9716,
    lng: 77.5946,
    places: ['Cubbon Park', 'Lalbagh Botanical Garden', 'Church Street'],
    localFood: ['Benne Masala Dosa', 'Filter Coffee', 'Bisi Bele Bath'],
  },
  manali: {
    lat: 32.2432,
    lng: 77.1892,
    places: ['Solang Valley', 'Hadimba Temple', 'Old Manali Cafes'],
    localFood: ['Siddu', 'Trout Fish', 'Thukpa & Momos'],
  },
  rishikesh: {
    lat: 30.0869,
    lng: 78.2676,
    places: ['Laxman Jhula', 'Triveni Ghat Ganga Aarti', 'Beatles Ashram'],
    localFood: ['Aloo Puri', 'Ayurvedic Herbal Tea', 'Wood-fired Cafe Bowls'],
  },
  varanasi: {
    lat: 25.3176,
    lng: 82.9739,
    places: ['Dashashwamedh Ghat', 'Kashi Vishwanath Corridor', 'Sarnath'],
    localFood: ['Kachori Sabzi', 'Malaiyo', 'Banarasi Paan & Tamatar Chaat'],
  },
  patna: {
    lat: 25.5941,
    lng: 85.1376,
    places: ['Golghar', 'Sabhyata Dwar', 'Bihar Museum', 'Takht Sri Patna Sahib'],
    localFood: ['Litti Chokha', 'Khaja', 'Sattu Paratha'],
  },
  agra: {
    lat: 27.1767,
    lng: 78.0081,
    places: ['Taj Mahal', 'Agra Fort', 'Mehtab Bagh'],
    localFood: ['Agra Petha', 'Bedai & Jalebi', 'Mughlai Kebabs'],
  },
};

export function lookupCitySuggestion(stopName: string): CityInfo | null {
  const normalized = stopName.trim().toLowerCase();
  if (CITY_KNOWLEDGE_BASE[normalized]) {
    return CITY_KNOWLEDGE_BASE[normalized];
  }
  for (const [key, info] of Object.entries(CITY_KNOWLEDGE_BASE)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return info;
    }
  }
  return null;
}

export function getGenericStopTips(stopName: string): {
  places: string[];
  localFood: string[];
} {
  const known = lookupCitySuggestion(stopName);
  if (known) {
    return { places: known.places, localFood: known.localFood };
  }
  return {
    places: [`${stopName} Main Market / Old Town`, 'Sunset Viewpoint', 'Local Heritage Spot'],
    localFood: ['Regional Thali', 'Popular Street Chaat / Tea Stall', 'Local Bakery'],
  };
}

/**
 * Computes great-circle Haversine distance in kilometers between two coordinates.
 */
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const SPEED_KMH: Record<TravelMode, number> = {
  flight: 680,
  train: 65,
  car: 55,
  bus: 45,
  bike: 45,
  walking: 4.5,
};

export function estimateLegTravel(
  fromCoords: { lat: number; lng: number } | null,
  toCoords: { lat: number; lng: number } | null,
  mode: TravelMode
): { distanceKm: number; durationLabel: string } | null {
  if (!fromCoords || !toCoords) return null;
  const straightKm = haversineKm(fromCoords, toCoords);
  // Road/rail routes are ~1.22x straight line distance; flights ~1.05x
  const factor = mode === 'flight' ? 1.05 : 1.22;
  const distKm = Math.max(1, Math.round(straightKm * factor));
  const hours = distKm / (SPEED_KMH[mode] || 50) + (mode === 'flight' ? 1.5 : 0);
  const totalMins = Math.max(10, Math.round(hours * 60));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  const durationLabel = h > 0 ? `${h}h ${m}m` : `${m}m`;
  return { distanceKm: distKm, durationLabel };
}
