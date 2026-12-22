import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { WebView as RNWebView, type WebViewMessageEvent } from "react-native-webview";

// react-native-webview's class typings don't line up with React 19's JSX types yet.
const WebView = RNWebView as unknown as React.ComponentType<Record<string, unknown> & { ref?: React.Ref<RNWebView> }>;
type WebView = RNWebView;
import { ADDIS_CENTER, SERVICE_BOUNDS } from "@/lib/format";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: "pickup" | "dropoff" | "driver" | "me";
}

export interface MapHandle {
  flyTo: (lat: number, lng: number, zoom?: number) => void;
}

/**
 * Leaflet + OpenStreetMap inside a WebView: no map API key needed, and the same tiles as the web app.
 * The map is locked to the Addis Ababa service area.
 */
export const MapView = forwardRef<MapHandle, {
  markers?: MapMarker[];
  line?: boolean;
  initial?: { lat: number; lng: number; zoom?: number };
  fit?: boolean;
  onMoveStart?: () => void;
  onMoveEnd?: (c: { lat: number; lng: number; user: boolean }) => void;
  style?: StyleProp<ViewStyle>;
}>(function MapView({ markers = [], line, initial, fit = true, onMoveStart, onMoveEnd, style }, ref) {
  const web = useRef<WebView>(null);
  const ready = useRef(false);
  const pending = useRef<string[]>([]);

  const send = (msg: object) => {
    const js = `window.__tolo && window.__tolo(${JSON.stringify(msg)}); true;`;
    if (ready.current) web.current?.injectJavaScript(js);
    else pending.current.push(js);
  };

  useImperativeHandle(ref, () => ({ flyTo: (lat, lng, zoom) => send({ type: "fly", lat, lng, zoom }) }));

  // Push markers whenever they change.
  const markerKey = JSON.stringify(markers) + String(line) + String(fit);
  useEffect(() => send({ type: "markers", markers, line, fit }), [markerKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const html = useMemo(() => buildHtml(initial ?? { ...ADDIS_CENTER, zoom: 13 }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const onMessage = (e: WebViewMessageEvent) => {
    const msg = JSON.parse(e.nativeEvent.data) as { type: string; lat: number; lng: number; user: boolean };
    if (msg.type === "ready") {
      ready.current = true;
      pending.current.forEach((js) => web.current?.injectJavaScript(js));
      pending.current = [];
      send({ type: "markers", markers, line, fit });
    } else if (msg.type === "movestart") onMoveStart?.();
    else if (msg.type === "moveend") onMoveEnd?.({ lat: msg.lat, lng: msg.lng, user: msg.user });
  };

  return (
    <View style={[styles.wrap, style]}>
      <WebView
        ref={web}
        source={{ html, baseUrl: "https://tolo.local/" }}
        originWhitelist={["*"]}
        onMessage={onMessage}
        javaScriptEnabled
        scrollEnabled={false}
        overScrollMode="never"
        setBuiltInZoomControls={false}
        style={{ backgroundColor: "#eae6dc" }}
      />
    </View>
  );
});

function buildHtml(start: { lat: number; lng: number; zoom?: number }) {
  const b = SERVICE_BOUNDS;
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>html,body,#m{margin:0;height:100%;background:#eae6dc}.leaflet-control-attribution{font-size:9px}</style>
</head><body><div id="m"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
var bounds=L.latLngBounds([${b.minLat},${b.minLng}],[${b.maxLat},${b.maxLng}]);
var map=L.map('m',{zoomControl:false,maxBounds:bounds,maxBoundsViscosity:1,minZoom:11}).setView([${start.lat},${start.lng}],${start.zoom ?? 15});
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,bounds:bounds,attribution:'&copy; OpenStreetMap'}).addTo(map);
var layer=L.layerGroup().addTo(map), user=false, lastKey='';
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))}
map.on('dragstart',function(){user=true});
map.on('movestart',function(){post({type:'movestart'})});
map.on('moveend',function(){var c=map.getCenter();post({type:'moveend',lat:c.lat,lng:c.lng,user:user});user=false});
function pin(color,letter){return L.divIcon({className:'',iconSize:[30,40],iconAnchor:[15,39],html:'<svg width="30" height="40" viewBox="0 0 28 36"><path d="M14 35s12-11.2 12-21A12 12 0 0 0 2 14c0 9.8 12 21 12 21z" fill="'+color+'" stroke="#fff" stroke-width="2"/><text x="14" y="18" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#fff">'+letter+'</text></svg>'})}
function dot(color,size){return L.divIcon({className:'',iconSize:[size,size],iconAnchor:[size/2,size/2],html:'<div style="width:'+size+'px;height:'+size+'px;border-radius:50%;background:'+color+';border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35)"></div>'})}
window.__tolo=function(msg){
  if(msg.type==='fly'){user=true;map.flyTo([msg.lat,msg.lng],msg.zoom||Math.max(map.getZoom(),16),{duration:.6});return}
  if(msg.type==='markers'){
    layer.clearLayers();var pts=[];
    msg.markers.forEach(function(m){
      var icon=m.kind==='pickup'?pin('#0d6e4f','A'):m.kind==='dropoff'?pin('#14161a','B'):m.kind==='driver'?dot('#1d5fbf',22):dot('#0d6e4f',16);
      L.marker([m.lat,m.lng],{icon:icon,interactive:false,zIndexOffset:m.kind==='driver'?500:0}).addTo(layer);pts.push([m.lat,m.lng]);
    });
    var a=msg.markers.find(function(m){return m.kind==='pickup'}),bb=msg.markers.find(function(m){return m.kind==='dropoff'});
    if(msg.line&&a&&bb)L.polyline([[a.lat,a.lng],[bb.lat,bb.lng]],{color:'#14161a',weight:3,opacity:.6,dashArray:'6 8'}).addTo(layer);
    var key=msg.markers.map(function(m){return m.id}).sort().join('|');
    if(msg.fit&&pts.length&&key!==lastKey){lastKey=key;
      if(pts.length===1)map.setView(pts[0],15);else map.fitBounds(pts,{padding:[50,50],maxZoom:16});}
  }
};
post({type:'ready'});
</script></body></html>`;
}

const styles = StyleSheet.create({ wrap: { flex: 1, overflow: "hidden", backgroundColor: "#eae6dc" } });
