import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, WMSTileLayer, Marker, Popup, Polyline, Circle, useMapEvents } from 'react-leaflet';
import { LatLngBounds } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const API_BASE_URL = 'http://localhost:8085/api/places';

const BASEMAPS = [
  { id: 'osm', name: 'OpenStreetMap', url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png' },
  { id: 'street', name: 'Street View', url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png' },
  { id: 'satellite', name: 'Satellite', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}' },
  { id: 'topo', name: 'Topographic', url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png' }
];

const WMS_LAYERS = [
  { 
    id: 'wms1', 
    name: 'OpenWeatherMap Precipitation', 
    url: 'https://maps.openweathermap.org/maps/2.0/weather/{op}/{z}/{x}/{y}?appid=439d4b804bc8187953eb36d2a8c26a02',
    layers: 'precipitation_new',
    bounds: new LatLngBounds([-90, -180], [90, 180]),
    isOpenWeather: true
  },
  { 
    id: 'wms2', 
    name: 'World Countries (GeoServer)', 
    url: 'https://ows.terrestris.de/osm/service',
    layers: 'OSM-WMS',
    bounds: new LatLngBounds([-90, -180], [90, 180])
  },
  { 
    id: 'wms3', 
    name: 'US Weather Radar', 
    url: 'https://mesonet.agron.iastate.edu/cgi-bin/wms/nexrad/n0r.cgi',
    layers: 'nexrad-n0r-900913',
    bounds: new LatLngBounds([24, -125], [50, -65])
  }
];

function MapEventHandler({ activeTool, onMapClick, mapRef }) {
  const map = useMapEvents({
    click: (e) => {
      if (onMapClick) {
        onMapClick(e.latlng);
      }
    }
  });

  useEffect(() => {
    if (mapRef) {
      mapRef.current = map;
    }
  }, [map, mapRef]);

  useEffect(() => {
    if (activeTool) {
      map.getContainer().style.cursor = 'crosshair';
    } else {
      map.getContainer().style.cursor = '';
    }
  }, [activeTool, map]);

  return null;
}

export default function GeoSpatialMapApp() {
  const [activeBasemap, setActiveBasemap] = useState(BASEMAPS[0]);
  const [center, setCenter] = useState([40.7128, -74.0060]);
  const [zoom, setZoom] = useState(10);
  const mapRef = useRef(null);
  const [wmsLayers, setWmsLayers] = useState(WMS_LAYERS.map(l => ({ ...l, visible: false, opacity: 0.7 })));
  const [activeTool, setActiveTool] = useState(null);
  const [places, setPlaces] = useState([]);
  const [nearbyPlaces, setNearbyPlaces] = useState([]);
  const [nearestPlace, setNearestPlace] = useState(null);
  const [newPlaceName, setNewPlaceName] = useState('');
  const [newPlaceType, setNewPlaceType] = useState('');
  const [newPlaceCoords, setNewPlaceCoords] = useState(null);
  const [distancePoints, setDistancePoints] = useState([]);
  const [distance, setDistance] = useState(null);
  const [searchCoords, setSearchCoords] = useState(null);
  const [searchRadius, setSearchRadius] = useState(5);
  const [nearestSearchCoords, setNearestSearchCoords] = useState(null);
  const [featureInfo, setFeatureInfo] = useState(null);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');

  const showMessage = (msg, type) => {
    setMessage(msg);
    setMessageType(type);
    setTimeout(() => {
      setMessage('');
      setMessageType('');
    }, 3000);
  };

  const addPlace = async () => {
    if (!newPlaceName || !newPlaceType || !newPlaceCoords) {
      showMessage('Please fill all fields', 'error');
      return;
    }
    try {
      const response = await fetch(`${API_BASE_URL}/save-place`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newPlaceName,
          type: newPlaceType,
          latitude: newPlaceCoords.lat,
          longitude: newPlaceCoords.lng
        })
      });
      if (response.ok) {
        const data = await response.json();
        showMessage(`Location "${data.name}" saved successfully!`, 'success');
        setPlaces([...places, data]);
        setNewPlaceName('');
        setNewPlaceType('');
        setNewPlaceCoords(null);
        setActiveTool(null);
      } else {
        showMessage('Failed to save location', 'error');
      }
    } catch (error) {
      showMessage('Error: ' + error.message, 'error');
    }
  };

  const findNearbyPlaces = async () => {
    if (!searchCoords) {
      showMessage('Click on map to set search location', 'error');
      return;
    }
    try {
      const response = await fetch(`${API_BASE_URL}/nearby?lat=${searchCoords.lat}&lon=${searchCoords.lng}&km=${searchRadius}`);
      if (response.ok )  {
        const data = await response.json();
        setNearbyPlaces(data);
        showMessage(`Found places within ${searchRadius}km`, 'success');
      } else {
        showMessage('Failed to find nearby places', 'NA');
      }
    } catch (error) {
      showMessage('Error: ' + error.message, 'error');
    }
  };

  const findNearestPlace = async () => {
    if (!nearestSearchCoords) {
      showMessage('Click on map to set search location', 'error');
      return;
    }
    try {
      const response = await fetch(`${API_BASE_URL}/nearest?lat=${nearestSearchCoords.lat}&lon=${nearestSearchCoords.lng}`);
      if (response.ok) {
        const data = await response.json();
        setNearestPlace(data);
        showMessage(`Found nearest place: ${data.name}`, 'success');
      } else {
        showMessage('No places found', 'error');
      }
    } catch (error) {
      showMessage('Error: ' + error.message, 'error');
    }
  };

  const calculateDistance = async () => {
    if (distancePoints.length !== 2) {
      showMessage('Select exactly 2 points on map', 'error');
      return;
    }
    try {
      const response = await fetch(`${API_BASE_URL}/distance?lat1=${distancePoints[0].lat}&lon1=${distancePoints[0].lng}&lat2=${distancePoints[1].lat}&lon2=${distancePoints[1].lng}`);
      if (response.ok) {
        const dist = await response.json();
        setDistance(dist);
        showMessage(`Distance: ${(dist / 1000).toFixed(2)} km`, 'success');
      } else {
        showMessage('Failed to calculate distance', 'error');
      }
    } catch (error) {
      showMessage('Error: ' + error.message, 'error');
    }
  };

  const handleBasemapChange = (basemap) => {
    if (mapRef.current) {
      const map = mapRef.current;
      setCenter([map.getCenter().lat, map.getCenter().lng]);
      setZoom(map.getZoom());
    }
    setActiveBasemap(basemap);
  };

  const toggleWMSLayer = (id) => {
    setWmsLayers(prev => prev.map(l => l.id === id ? { ...l, visible: !l.visible } : l));
  };

  const updateLayerOpacity = (id, opacity) => {
    setWmsLayers(prev => prev.map(l => l.id === id ? { ...l, opacity } : l));
  };

  const moveLayer = (index, direction) => {
    const newLayers = [...wmsLayers];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex >= 0 && targetIndex < newLayers.length) {
      [newLayers[index], newLayers[targetIndex]] = [newLayers[targetIndex], newLayers[index]];
      setWmsLayers(newLayers);
    }
  };

  const zoomToLayer = (layer) => {
    if (mapRef.current && layer.bounds) {
      mapRef.current.fitBounds(layer.bounds);
    }
  };

  const handleMapClick = async (latlng) => {
    if (activeTool === 'add') {
      setNewPlaceCoords(latlng);
    } else if (activeTool === 'distance') {
      const newPoints = [...distancePoints, latlng];
      setDistancePoints(newPoints);
      if (newPoints.length > 2) {
        setDistancePoints([latlng]);
        setDistance(null);
      }
    } else if (activeTool === 'nearby') {
      setSearchCoords(latlng);
    } else if (activeTool === 'nearest') {
      setNearestSearchCoords(latlng);
    } else if (activeTool === 'info') {
      const visibleLayers = wmsLayers.filter(l => l.visible);
      if (visibleLayers.length > 0 && mapRef.current) {
        const map = mapRef.current;
        const point = map.latLngToContainerPoint(latlng);
        const size = map.getSize();
        const bounds = map.getBounds();
        const bbox = `${bounds.getWest()},${bounds.getSouth()},${bounds.getEast()},${bounds.getNorth()}`;
        const layer = visibleLayers[0];
        const url = `${layer.url}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetFeatureInfo&LAYERS=${layer.layers}&QUERY_LAYERS=${layer.layers}&BBOX=${bbox}&FEATURE_COUNT=5&HEIGHT=${size.y}&WIDTH=${size.x}&FORMAT=image/png&INFO_FORMAT=application/json&SRS=EPSG:4326&X=${Math.floor(point.x)}&Y=${Math.floor(point.y)}`;
        try {
          const response = await fetch(url);
          if (response.ok) {
            const data = await response.json();
            if (data.features && data.features.length > 0) {
              setFeatureInfo({ latlng, properties: data.features[0].properties });
            }
          }
        } catch (error) {
          console.error('Error getting feature info:', error);
        }
      }
    }
  };

  const resetTools = () => {
    setActiveTool(null);
    setDistancePoints([]);
    setDistance(null);
    setSearchCoords(null);
    setNearestSearchCoords(null);
    setNearbyPlaces([]);
    setNearestPlace(null);
    setNewPlaceCoords(null);
  };

  return (
    <div className="flex h-screen bg-gray-100">
      <div className="w-96 bg-white shadow-lg overflow-y-auto">
        <div className="p-4">
          <h1 className="text-2xl font-bold mb-6 text-blue-600">GeoSpatial Manager</h1>
          
          {message && (
            <div className={`mb-4 p-3 rounded ${messageType === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
              {message}
            </div>
          )}

          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-3">📍 Basemaps</h2>
            <div className="space-y-2">
              {BASEMAPS.map(basemap => (
                <button key={basemap.id} onClick={() => handleBasemapChange(basemap)}
                  className={`w-full text-left px-4 py-2 rounded border transition ${activeBasemap.id === basemap.id ? 'bg-blue-500 text-white border-blue-600 font-semibold' : 'bg-white border-gray-300 hover:bg-gray-50'}`}>
                  {basemap.name} {activeBasemap.id === basemap.id && '✓'}
                </button>
              ))}
            </div>
          </div>

          <hr className="my-6" />

          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-3">🗺️ WMS Layers</h2>
            <div className="space-y-3">
              {wmsLayers.map((layer, idx) => (
                <div key={layer.id} className="border border-gray-200 rounded p-3 bg-gray-50">
                  <div className="flex items-center justify-between mb-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={layer.visible} onChange={() => toggleWMSLayer(layer.id)} className="w-4 h-4" />
                      <span className="font-medium">{layer.name}</span>
                    </label>
                    <div className="flex gap-1">
                      <button onClick={() => moveLayer(idx, 'up')} disabled={idx === 0}
                        className="px-2 py-1 text-xs bg-white rounded border disabled:opacity-30 hover:bg-gray-100">↑</button>
                      <button onClick={() => moveLayer(idx, 'down')} disabled={idx === wmsLayers.length - 1}
                        className="px-2 py-1 text-xs bg-white rounded border disabled:opacity-30 hover:bg-gray-100">↓</button>
                    </div>
                  </div>
                  {layer.visible && (
                    <div className="space-y-2 mt-2">
                      <div>
                        <label className="text-xs text-gray-600 font-medium">Opacity: {Math.round(layer.opacity * 100)}%</label>
                        <input type="range" min="0" max="1" step="0.1" value={layer.opacity}
                          onChange={(e) => updateLayerOpacity(layer.id, parseFloat(e.target.value))} className="w-full" />
                      </div>
                      <button onClick={() => zoomToLayer(layer)} className="text-xs text-blue-600 hover:underline font-medium">
                        📍 Zoom to layer extent
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <hr className="my-6" />


          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-3">➕ Add Location</h2>
            <button onClick={() => { resetTools(); setActiveTool('add'); }}
              className={`w-full px-4 py-3 rounded font-medium mb-3 transition ${activeTool === 'add' ? 'bg-green-500 text-white shadow-lg' : 'bg-gray-200 hover:bg-gray-300'}`}>
              📍 Click Map to Add
            </button>
            {activeTool === 'add' && newPlaceCoords && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded">
                <h3 className="font-semibold mb-2">New Location Details</h3>
                <div className="space-y-2">
                  <input type="text" value={newPlaceName} onChange={(e) => setNewPlaceName(e.target.value)}
                    placeholder="Name (e.g., Central Park)" className="w-full px-3 py-2 border border-gray-300 rounded" />
                  <input type="text" value={newPlaceType} onChange={(e) => setNewPlaceType(e.target.value)}
                    placeholder="Type (e.g., Park)" className="w-full px-3 py-2 border border-gray-300 rounded" />
                  <div className="text-xs text-gray-600 bg-white p-2 rounded">
                    <strong>Coordinates:</strong><br />Lat: {newPlaceCoords.lat.toFixed(6)}<br />Lon: {newPlaceCoords.lng.toFixed(6)}
                  </div>
                  <button onClick={addPlace} className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 font-medium">
                    💾 Save Place
                  </button>
                </div>
              </div>
            )}
          </div>

          <hr className="my-6" />

          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-3">🔍 Find Nearby Places</h2>
            <button onClick={() => { resetTools(); setActiveTool('nearby'); }}
              className={`w-full px-4 py-3 rounded font-medium mb-3 transition ${activeTool === 'nearby' ? 'bg-green-500 text-white shadow-lg' : 'bg-gray-200 hover:bg-gray-300'}`}>
              📍 Click Map to Search
            </button>
            {activeTool === 'nearby' && (
              <div className="space-y-2">
                <div>
                  <label className="text-sm font-medium">Radius (km):</label>
                  <input type="number" value={searchRadius} onChange={(e) => setSearchRadius(parseFloat(e.target.value))}
                    className="w-full px-3 py-2 border border-gray-300 rounded" min="1" max="100" />
                </div>
                {searchCoords && (
                  <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded">
                    Search at: {searchCoords.lat.toFixed(4)}, {searchCoords.lng.toFixed(4)}
                  </div>
                )}
                <button onClick={findNearbyPlaces} className="w-full bg-purple-600 text-white py-2 rounded hover:bg-purple-700 font-medium">
                  🔍 Search Nearby
                </button>
              </div>
            )}
            {nearbyPlaces.length > 0 && (
              <div className="mt-3 p-3 bg-green-50 border border-green-200 rounded max-h-48 overflow-y-auto">
                <h4 className="font-semibold mb-2">Found {nearbyPlaces.length} places:</h4>
                <ul className="text-sm space-y-1">
                  {nearbyPlaces.map((place, idx) => (
                    <li key={idx} className="p-2 bg-white rounded">
                      <strong>{place.name}</strong> - {place.type}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <hr className="my-6" />

          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-3">🎯 Find Nearest Place</h2>
            <button onClick={() => { resetTools(); setActiveTool('nearest'); }}
              className={`w-full px-4 py-3 rounded font-medium mb-3 transition ${activeTool === 'nearest' ? 'bg-green-500 text-white shadow-lg' : 'bg-gray-200 hover:bg-gray-300'}`}>
              📍 Click Map to Find
            </button>
            {activeTool === 'nearest' && nearestSearchCoords && (
              <div className="space-y-2">
                <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded">
                  Search at: {nearestSearchCoords.lat.toFixed(4)}, {nearestSearchCoords.lng.toFixed(4)}
                </div>
                <button onClick={findNearestPlace} className="w-full bg-orange-600 text-white py-2 rounded hover:bg-orange-700 font-medium">
                  🎯 Find Nearest
                </button>
              </div>
            )}
            {nearestPlace && (
              <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded">
                <h4 className="font-semibold mb-1">Nearest Place:</h4>
                <p className="text-sm"><strong>{nearestPlace.name}</strong></p>
                <p className="text-sm text-gray-600">{nearestPlace.type}</p>
              </div>
            )}
          </div>

          <hr className="my-6" />

          <div className="mb-6">
            <h2 className="text-lg font-semibold mb-3">📏 Distance Tool</h2>
            <button onClick={() => { resetTools(); setActiveTool('distance'); }}
              className={`w-full px-4 py-3 rounded font-medium mb-3 transition ${activeTool === 'distance' ? 'bg-green-500 text-white shadow-lg' : 'bg-gray-200 hover:bg-gray-300'}`}>
              📍 Click 2 Points
            </button>
            {activeTool === 'distance' && (
              <div className="space-y-2">
                <p className="text-sm text-gray-600">Points selected: {distancePoints.length}/2</p>
                {distancePoints.length === 2 && (
                  <button onClick={calculateDistance} className="w-full bg-red-600 text-white py-2 rounded hover:bg-red-700 font-medium">
                    📏 Calculate Distance
                  </button>
                )}
              </div>
            )}
            {distance !== null && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded">
                <h4 className="font-semibold mb-1">Distance Result:</h4>
                <p className="text-2xl font-bold text-red-600">{(distance / 1000).toFixed(2)} km</p>
                <p className="text-sm text-gray-600">{distance.toFixed(0)} meters</p>
              </div>
            )}
          </div>

          <button onClick={resetTools} className="w-full bg-gray-600 text-white py-2 rounded hover:bg-gray-700 font-medium">
            🔄 Reset All Tools
          </button>
        </div>
      </div>

      <div className="flex-1 relative">
        <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }}>
          <TileLayer key={activeBasemap.id} url={activeBasemap.url} attribution="Map data" />
          {wmsLayers.filter(l => l.visible).reverse().map(layer => {
            if (layer.isOpenWeather) {
              return (
                <TileLayer
                  key={layer.id}
                  url={layer.url.replace('{op}', 'precipitation_new')}
                  opacity={layer.opacity}
                  attribution="OpenWeatherMap"
                />
              );
            }
            return (
              <WMSTileLayer 
                key={layer.id} 
                url={layer.url} 
                layers={layer.layers} 
                format="image/png" 
                transparent={true} 
                opacity={layer.opacity}
                version="1.1.1"
                crs={L.CRS.EPSG3857}
              />
            );
          })}
         {places
  .filter(p => p.latitude != null && p.longitude != null)
  .map((place, idx) => (
    <Marker key={`place-${idx}`} position={[place.latitude, place.longitude]}>
      <Popup>
        <div>
          <div className="font-semibold">{place.name}</div>
          <div className="text-sm text-gray-600">{place.type}</div>
        </div>
      </Popup>
    </Marker>
))}

        {/* -------- NEARBY PLACES -------- */}
{nearbyPlaces
  .filter(
    place =>
      place?.latitude != null &&
      place?.longitude != null
  )
  .map((place, idx) => (
    <Marker
      key={`nearby-${idx}`}
      position={[place.latitude, place.longitude]}
    >
      <Popup>
        <div>
          <div className="font-semibold">{place.name}</div>
          <div className="text-sm text-gray-600">{place.type}</div>
          <div className="text-xs text-blue-600">Nearby Result</div>
        </div>
      </Popup>
    </Marker>
))}

{/* -------- SEARCH RADIUS -------- */}
{searchCoords?.lat != null &&
 searchCoords?.lng != null &&
 activeTool === "nearby" && (
  <Circle
    center={[searchCoords.lat, searchCoords.lng]}
    radius={searchRadius * 1000}
    pathOptions={{ color: "blue", fillColor: "blue", fillOpacity: 0.1 }}
  />
)}

{/* -------- NEAREST PLACE -------- */}
{nearestPlace?.latitude != null &&
 nearestPlace?.longitude != null && (
  <Marker
    position={[nearestPlace.latitude, nearestPlace.longitude]}
  >
    <Popup>
      <div>
        <div className="font-semibold text-orange-600">NEAREST</div>
        <div className="font-semibold">{nearestPlace.name}</div>
        <div className="text-sm text-gray-600">{nearestPlace.type}</div>
      </div>
    </Popup>
  </Marker>
)}

{/* -------- NEAREST SEARCH POINT -------- */}
{nearestSearchCoords?.lat != null &&
 nearestSearchCoords?.lng != null &&
 activeTool === "nearest" && (
  <Marker
    position={[
      nearestSearchCoords.lat,
      nearestSearchCoords.lng,
    ]}
  />
)}

          {distancePoints.map((point, idx) => (
            <Marker key={`dist-${idx}`} position={[point.lat, point.lng]}>
              <Popup>Point {idx + 1}</Popup>
            </Marker>
          ))}
          {distancePoints.length === 2 && (
            <Polyline positions={distancePoints.map(p => [p.lat, p.lng])} color="red" weight={3} />
          )}
          {featureInfo && (
            <Popup position={[featureInfo.latlng.lat, featureInfo.latlng.lng]} onClose={() => setFeatureInfo(null)}>
              <div className="max-w-xs">
                <div className="font-semibold mb-2 text-blue-600">Feature Information</div>
                <table className="w-full text-sm">
                  <tbody>
                    {Object.entries(featureInfo.properties).map(([key, value]) => (
                      <tr key={key} className="border-b">
                        <td className="py-1 pr-2 font-medium">{key}:</td>
                        <td className="py-1">{String(value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Popup>
          )}
          <MapEventHandler activeTool={activeTool} onMapClick={handleMapClick} mapRef={mapRef} />
        </MapContainer>
      </div>
    </div>
  );
}