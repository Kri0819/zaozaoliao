import React, { useEffect, useRef, useState } from "react";

// 本地 / Vercel 環境變數：VITE_GOOGLE_MAPS_API_KEY（瀏覽器端金鑰，請務必在 Google Cloud 設定 HTTP referrer 限制）
const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
const DEFAULT_CENTER = { lat: 22.65, lng: 120.31 }; // 高雄市
const DEFAULT_ZOOM = 11;

export const validCoord = (x) =>
  typeof x.latitude === "number" && typeof x.longitude === "number" &&
  Number.isFinite(x.latitude) && Number.isFinite(x.longitude) &&
  Math.abs(x.latitude) <= 90 && Math.abs(x.longitude) <= 180 && !(x.latitude === 0 && x.longitude === 0);

let loader = null;
function loadMaps() {
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    if (!API_KEY) return reject(new Error("NO_KEY"));
    if (window.google && window.google.maps && window.google.maps.Map) return resolve(window.google.maps);
    window.gm_authFailure = () => window.dispatchEvent(new Event("gmaps-auth-failure"));
    window.__initGoogleMaps = () => resolve(window.google.maps);
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(API_KEY)}&v=weekly&language=zh-TW&region=TW&callback=__initGoogleMaps`;
    s.async = true;
    s.onerror = () => { loader = null; s.remove(); reject(new Error("LOAD_FAILED")); };
    document.head.appendChild(s);
  });
  loader.catch(() => { if (!API_KEY) return; loader = null; });
  return loader;
}

const pinIcon = (maps, selected) => {
  const w = selected ? 40 : 30, h = Math.round(w * 1.3), c = selected ? "#FF5C7A" : "#E85D3A";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 30 39"><path d="M15 1C7.8 1 2 6.7 2 13.8 2 23.5 15 38 15 38s13-14.5 13-24.2C28 6.7 22.2 1 15 1z" fill="${c}" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14" r="5" fill="#fff"/></svg>`;
  return { url: "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg), scaledSize: new maps.Size(w, h), anchor: new maps.Point(w / 2, h) };
};

const ERRORS = {
  NO_KEY: ["尚未設定 Google Maps API 金鑰", "請設定環境變數 VITE_GOOGLE_MAPS_API_KEY 後重新啟動／重新部署。機構清單與搜尋仍可使用。", false],
  LOAD_FAILED: ["無法載入 Google 地圖", "請檢查網路連線後重試。機構清單與搜尋仍可使用。", true],
  AUTH: ["Google Maps 金鑰無法使用", "可能是金鑰錯誤、HTTP referrer 限制不符，或尚未啟用 Maps JavaScript API。機構清單與搜尋仍可使用。", false],
};

export default function GoogleMapView({ items, selectedId, onSelect, onOpen, renderSummary }) {
  const boxRef = useRef(null), mapRef = useRef(null), mapsRef = useRef(null), markersRef = useRef(new Map());
  const cb = useRef({ onSelect }); cb.current = { onSelect };
  const [status, setStatus] = useState("loading"), [err, setErr] = useState(null), [attempt, setAttempt] = useState(0);
  const placed = items.filter(validCoord);
  const placedKey = placed.map((x) => x.id).join(",");
  const sel = items.find((x) => x.id === selectedId);

  // 初始化：只建立一次地圖實例
  useEffect(() => {
    let cancelled = false, map = null;
    const onAuth = () => { if (!cancelled) { setErr("AUTH"); setStatus("error"); } };
    window.addEventListener("gmaps-auth-failure", onAuth);
    setStatus("loading"); setErr(null);
    loadMaps().then((maps) => {
      if (cancelled || !boxRef.current) return;
      mapsRef.current = maps;
      map = new maps.Map(boxRef.current, { center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false, gestureHandling: "greedy" });
      map.addListener("click", () => cb.current.onSelect(null));
      mapRef.current = map; setStatus("ready");
    }).catch((e) => { if (!cancelled) { setErr(ERRORS[e.message] ? e.message : "LOAD_FAILED"); setStatus("error"); } });
    return () => {
      cancelled = true; window.removeEventListener("gmaps-auth-failure", onAuth);
      markersRef.current.forEach((m) => { m.setMap(null); mapsRef.current && mapsRef.current.event.clearInstanceListeners(m); });
      markersRef.current.clear();
      if (map && mapsRef.current) mapsRef.current.event.clearInstanceListeners(map);
      mapRef.current = null;
    };
  }, [attempt]);

  // 標記：依篩選結果增減（以 id 對應，不重建既有標記）
  useEffect(() => {
    const map = mapRef.current, maps = mapsRef.current;
    if (status !== "ready" || !map) return;
    const ids = new Set(placed.map((x) => x.id)), cur = markersRef.current;
    cur.forEach((m, id) => { if (!ids.has(id)) { m.setMap(null); maps.event.clearInstanceListeners(m); cur.delete(id); } });
    placed.forEach((x) => {
      if (cur.has(x.id)) return;
      const m = new maps.Marker({ map, position: { lat: x.latitude, lng: x.longitude }, title: x.name, icon: pinIcon(maps, false) });
      m.addListener("click", () => cb.current.onSelect(x.id));
      cur.set(x.id, m);
    });
  }, [status, placedKey]); // eslint-disable-line

  // 視野：只在結果集合改變時調整；沒有有效座標時維持原位置
  useEffect(() => {
    const map = mapRef.current, maps = mapsRef.current;
    if (status !== "ready" || !map || !placed.length) return;
    if (placed.length === 1) { map.setCenter({ lat: placed[0].latitude, lng: placed[0].longitude }); map.setZoom(15); return; }
    const b = new maps.LatLngBounds();
    placed.forEach((x) => b.extend({ lat: x.latitude, lng: x.longitude }));
    map.fitBounds(b, 48);
  }, [status, placedKey]); // eslint-disable-line

  // 選取：標記樣式、移動地圖
  useEffect(() => {
    const map = mapRef.current, maps = mapsRef.current;
    if (status !== "ready" || !map) return;
    markersRef.current.forEach((m, id) => { const on = id === selectedId; m.setIcon(pinIcon(maps, on)); m.setZIndex(on ? 999 : 1); });
    const x = placed.find((i) => i.id === selectedId);
    if (x) { map.panTo({ lat: x.latitude, lng: x.longitude }); if (map.getZoom() < 13) map.setZoom(14); }
  }, [status, selectedId, placedKey]); // eslint-disable-line

  // 容器尺寸改變（旋轉、視窗縮放）
  useEffect(() => {
    if (status !== "ready" || !boxRef.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => { const map = mapRef.current, maps = mapsRef.current; if (map) { const c = map.getCenter(); maps.event.trigger(map, "resize"); c && map.setCenter(c); } });
    ro.observe(boxRef.current);
    return () => ro.disconnect();
  }, [status]);

  const e = err && ERRORS[err];
  return (
    <div className="map">
      <div ref={boxRef} className="gmap" />
      {status === "loading" && <div className="map-msg"><p>地圖載入中…</p></div>}
      {status === "error" && e && (
        <div className="map-msg"><b>{e[0]}</b><p>{e[1]}</p>{e[2] && <button className="btn small" onClick={() => { loader = null; setAttempt((n) => n + 1); }}>重試</button>}</div>
      )}
      {status === "ready" && !items.length && <div className="map-hint">沒有符合條件的機構</div>}
      {status === "ready" && items.length > 0 && !placed.length && <div className="map-hint">符合條件的機構尚無有效座標</div>}
      {sel && (
        <div className="popup">
          {renderSummary(sel)}
          <button className="btn small" onClick={() => onOpen(sel.id)}>查看詳情</button>
        </div>
      )}
    </div>
  );
}
