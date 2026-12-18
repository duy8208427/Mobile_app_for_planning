/** Chấm đỏ trên bản đồ: vị trí điện thoại tại điểm bị báo cáo. */
export type MapPoint = {
  id: string;
  code: string;
  title: string;
  status_label?: string;
  latitude: number;
  longitude: number;
  photos?: string[];
  simulated?: boolean;
};

/** JSON placed inside a <script>: citizen text must not be able to close the tag. */
const embed = (value: unknown) =>
  JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export function violationMapHtml(geojson: unknown, center: [number, number], points: MapPoint[] = []): string {
  return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<link href="https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.css" rel="stylesheet"/>
<style>
html,body,#map{margin:0;height:100%;font-family:'Be Vietnam Pro',system-ui,sans-serif}
.dot{width:20px;height:20px;border-radius:50%;background:#e0281c;border:3px solid #fff;box-shadow:0 0 0 2px #e0281c;cursor:pointer;padding:0;box-sizing:border-box}
.pop b{display:block;font-size:15px;color:#14231f}
.pop span{display:block;font-size:13px;color:#53645e;margin:2px 0}
.pop div{display:flex;gap:4px;overflow-x:auto;margin-top:4px}
.pop img{width:72px;height:72px;object-fit:cover;border-radius:8px;flex:none}
.pop button{margin-top:6px;width:100%;min-height:42px;border:0;border-radius:10px;font:inherit;font-size:14px;background:#17604f;color:#fff;font-weight:700}
</style>
</head><body>
<div id="map"></div>
<script src="https://unpkg.com/maplibre-gl@5.6.0/dist/maplibre-gl.js"></script>
<script>
const gj = ${embed(geojson)};
const points = ${embed(points)};
const map = new maplibregl.Map({
  container: 'map',
  style: {
    version: 8,
    sources: {
      // Esri imagery sits under OSM so the map still has a basemap on networks that block OSM tiles.
      sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 18, attribution: 'Esri, Maxar, Earthstar Geographics' },
      osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap' }
    },
    layers: [{ id: 'sat', type: 'raster', source: 'sat' }, { id: 'osm', type: 'raster', source: 'osm' }]
  },
  center: ${embed(center)},
  zoom: 15,
  attributionControl: { compact: true }
});
const credit = document.querySelector('.maplibregl-ctrl-attrib');
if (credit) { credit.classList.remove('maplibregl-compact-show'); credit.removeAttribute('open'); }
function send(id) {
  const msg = JSON.stringify({ openCase: id });
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(msg);
  else window.parent.postMessage(msg, '*');
}
function el(tag, text) { const e = document.createElement(tag); if (text) e.textContent = text; return e; }
points.forEach((p) => {
  const dot = el('button');
  dot.className = 'dot';
  dot.setAttribute('aria-label', 'Sai phạm ' + p.code);
  const box = el('div');
  box.className = 'pop';
  box.append(el('b', p.code + (p.simulated ? ' (giả lập)' : '')), el('span', p.title), el('span', p.status_label || ''));
  if (p.photos && p.photos.length) {
    const row = el('div');
    p.photos.forEach((src) => { const i = el('img'); i.src = src; i.alt = 'Ảnh hiện trường'; row.append(i); });
    box.append(row);
  }
  // Đưa chấm lên cao để khung thông tin nằm gọn trong bản đồ
  dot.addEventListener('click', () => map.easeTo({ center: [p.longitude, p.latitude], offset: [0, -110], duration: 300 }));
  const open = el('button', 'Xem hồ sơ');
  open.onclick = () => send(p.id);
  box.append(open);
  new maplibregl.Marker({ element: dot }).setLngLat([p.longitude, p.latitude])
    .setPopup(new maplibregl.Popup({ offset: 14, maxWidth: '240px', anchor: 'top' }).setDOMContent(box)).addTo(map);
});
if (points.length > 1) {
  const b = new maplibregl.LngLatBounds();
  points.forEach((p) => b.extend([p.longitude, p.latitude]));
  map.fitBounds(b, { padding: 50, maxZoom: 17, animate: false });
}
map.on('load', () => {
  // Nghi vấn AI tô tím để không lẫn với chấm đỏ của hồ sơ
  map.addSource('v', { type: 'geojson', data: gj });
  map.addLayer({
    id: 'v-fill', type: 'fill', source: 'v',
    paint: {
      'fill-color': ['match', ['get', 'status'], 'confirmed', '#f97316', '#9333ea'],
      'fill-opacity': 0.55
    }
  });
  map.addLayer({
    id: 'v-line', type: 'line', source: 'v',
    paint: { 'line-color': '#581c87', 'line-width': 1.5 }
  });
});
</script>
</body></html>`;
}
