"use client";

import React, { useState } from "react";
import { LocateFixed, MapPin, Search } from "lucide-react";

export interface MapLocationValue {
  address: string;
  lat: number;
  lng: number;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface CompanyMapPickerProps {
  value: MapLocationValue;
  onChange: (next: MapLocationValue) => void;
}

/**
 * Interactive OpenStreetMap location picker with address search, browser geolocation,
 * coordinate fine-tuning, and live map marker preview.
 */
export function CompanyMapPicker({ value, onChange }: CompanyMapPickerProps) {
  const [searchQuery, setSearchQuery] = useState(value.address);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [mapHint, setMapHint] = useState<string | null>(null);

  async function handleSearch() {
    const q = searchQuery.trim();
    if (!q) return;

    setSearching(true);
    setMapHint(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=4&q=${encodeURIComponent(q)}`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) throw new Error("Map search unavailable");
      const data: NominatimResult[] = await res.json();
      setResults(data);
      if (data.length === 0) {
        setMapHint("No map match found. You can still type the address and coordinates manually.");
      } else {
        const first = data[0];
        onChange({
          address: first.display_name,
          lat: Number(first.lat),
          lng: Number(first.lon),
        });
        setSearchQuery(first.display_name);
      }
    } catch {
      setMapHint("Could not reach map search service. Enter your address manually below.");
    } finally {
      setSearching(false);
    }
  }

  function handleSelectResult(item: NominatimResult) {
    const next: MapLocationValue = {
      address: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
    };
    onChange(next);
    setSearchQuery(item.display_name);
    setResults([]);
    setMapHint(null);
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setMapHint("Geolocation is not supported by your browser.");
      return;
    }

    setLocating(true);
    setMapHint(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        let address = `${lat}, ${lng}`;

        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
            { headers: { Accept: "application/json" } }
          );
          if (res.ok) {
            const data = await res.json();
            if (typeof data.display_name === "string" && data.display_name) {
              address = data.display_name;
            }
          }
        } catch {
          // Keep coordinate label when reverse geocoding is unavailable
        }

        onChange({ address, lat, lng });
        setSearchQuery(address);
        setResults([]);
        setLocating(false);
      },
      () => {
        setMapHint("Location permission denied. Search or enter address manually.");
        setLocating(false);
      },
      { timeout: 8000 }
    );
  }

  const bbox = `${(value.lng - 0.015).toFixed(5)},${(value.lat - 0.01).toFixed(5)},${(value.lng + 0.015).toFixed(5)},${(value.lat + 0.01).toFixed(5)}`;
  const embedSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${value.lat},${value.lng}`;
  const externalMapUrl = `https://www.openstreetmap.org/?mlat=${value.lat}&mlon=${value.lng}#map=15/${value.lat}/${value.lng}`;

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <MapPin className="h-3.5 w-3.5 text-blue-600" />
          Company Location on Map
        </span>
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          {locating ? "Locating..." : "Use Current"}
        </button>
      </div>

      {/* Address Search */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              onChange({ ...value, address: e.target.value });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSearch();
              }
            }}
            placeholder="Search city, street, or office address..."
            required
            className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none"
          />
        </div>
        <button
          type="button"
          onClick={handleSearch}
          disabled={searching}
          className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition disabled:opacity-50 shrink-0"
        >
          {searching ? "..." : "Find"}
        </button>
      </div>

      {results.length > 0 && (
        <ul className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 text-xs">
          {results.map((item) => (
            <li key={item.place_id}>
              <button
                type="button"
                onClick={() => handleSelectResult(item)}
                className="w-full text-left px-3 py-2 hover:bg-blue-50 text-slate-700 transition"
              >
                {item.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {mapHint && <p className="text-[11px] text-amber-700">{mapHint}</p>}

      {/* Interactive Map Preview */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
        <iframe
          title="Company Location Map"
          src={embedSrc}
          className="w-full h-36 border-0"
          loading="lazy"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
            Latitude
          </label>
          <input
            type="number"
            step="0.0001"
            value={value.lat}
            onChange={(e) =>
              onChange({
                ...value,
                lat: Number.isFinite(Number(e.target.value))
                  ? Number(e.target.value)
                  : value.lat,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white outline-none focus:border-blue-600"
          />
        </div>
        <div>
          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
            Longitude
          </label>
          <input
            type="number"
            step="0.0001"
            value={value.lng}
            onChange={(e) =>
              onChange({
                ...value,
                lng: Number.isFinite(Number(e.target.value))
                  ? Number(e.target.value)
                  : value.lng,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white outline-none focus:border-blue-600"
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>Pin updates live as you search or adjust coordinates.</span>
        <a
          href={externalMapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-blue-600 hover:underline"
        >
          Open Map
        </a>
      </div>
    </div>
  );
}
