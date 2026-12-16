/* 地點：用內建的鄉鎮市區界線判斷座標在哪個縣市、區，以及解析貼上的位置文字。
 * 這個檔案不做任何網路連線。 */
(function (root) {
  'use strict';
  const COUNTIES = ['臺北市', '新北市', '桃園市', '臺中市', '臺南市', '高雄市', '基隆市', '新竹市', '新竹縣', '苗栗縣', '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣'];
  function inRing(pt, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function inPolygon(pt, poly) { if (!inRing(pt, poly[0])) return false; for (let k = 1; k < poly.length; k++) if (inRing(pt, poly[k])) return false; return true; }
  /* fc = data/taiwan_towns.geojson；回傳 { county, town } 或 null */
  function townAt(fc, lat, lng) {
    if (!fc) return null;
    const pt = [lng, lat];
    for (const f of fc.features) {
      const g = f.geometry; if (!g) continue;
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      if (polys.some(p => inPolygon(pt, p))) return { county: f.properties.COUNTYNAME, town: f.properties.TOWNNAME };
    }
    return null;
  }
  /* 兩個座標之間的距離（公尺） */
  function distM(a, b) {
    const R = 6371000, toR = x => x * Math.PI / 180;
    const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  /* 解析貼上的位置文字（捷徑「緯度,經度 街道」、Apple 地圖分享、地址），回傳 { lat, lng, county, town, road, number } 中找得到的欄位 */
  function parsePasted(text) {
    const out = {};
    const t = String(text || '');
    const m = t.match(/(-?\d{1,2}\.\d{3,})\s*[,，]\s*(-?\d{2,3}\.\d{3,})/);
    if (m) { const a = +m[1], b = +m[2]; if (a > 21 && a < 27 && b > 118 && b < 123) { out.lat = a; out.lng = b; } }
    // 地址的縣市、區、路、門牌各自找，不管順序（Apple 地圖常是「路、區、市」的順序）
    let s = t.replace(/https?:\/\/\S+/g, ' ').replace(/台(?=[北中南東])/g, '臺').replace(/中華民國|臺灣|台灣|Taiwan/gi, ' ');
    const cm = s.match(new RegExp(COUNTIES.join('|')));
    if (cm) { out.county = cm[0]; s = s.replace(cm[0], ' '); }
    const nm = s.match(/(?:\d+巷)?(?:\d+弄)?\d+(?:之\d+)?號/);
    if (nm) { out.number = nm[0]; s = s.replace(nm[0], ' '); }
    const tm = s.match(/[一-鿿]{1,3}?[區鄉鎮市]/);
    if (tm) { out.town = tm[0]; s = s.replace(tm[0], ' '); }
    const rm = s.match(/[一-鿿]{1,10}?(?:路|街|大道)(?:[一二三四五六七八九十]段)?/);
    if (rm) out.road = rm[0];
    return out;
  }

  const api = { COUNTIES, inRing, inPolygon, townAt, distM, parsePasted };
  root.PRH = Object.assign(root.PRH || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
