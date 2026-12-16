/* 位置文字解析（prototype/lib/location.js）：捷徑貼上的文字、Apple 地圖分享、地址，以及座標判斷縣市與區 */
const fs = require('fs');
const path = require('path');
const { test, finish, assert, eq, loadLib, PROTO } = require('./helpers/harness');
const { parsePasted, townAt, distM, inPolygon } = loadLib('location.js');
const towns = JSON.parse(fs.readFileSync(path.join(PROTO, 'data', 'taiwan_towns.geojson'), 'utf8'));

(async () => {
  await test('捷徑格式「緯度,經度 街道」', () => {
    eq(parsePasted('25.033964,121.564468 忠孝東路四段100號'), { lat: 25.033964, lng: 121.564468, number: '100號', road: '忠孝東路四段' });
  });
  await test('Apple 地圖的「路、區、市」倒過來的順序', () => {
    eq(parsePasted('忠孝東路四段100號, 大安區, 臺北市 106, 台灣'), { county: '臺北市', number: '100號', town: '大安區', road: '忠孝東路四段' });
  });
  await test('郵遞區號、國名、巷號連在一起的地址', () => {
    eq(parsePasted('106台灣臺北市大安區忠孝東路四段100巷5號'), { county: '臺北市', number: '100巷5號', town: '大安區', road: '忠孝東路四段' });
  });
  await test('路名裡有「市」字時，區名不會被切錯', () => {
    eq(parsePasted('臺北市中正區市民大道一段100號'), { county: '臺北市', number: '100號', town: '中正區', road: '市民大道一段' });
  });
  await test('Apple 地圖分享的連結：取出座標', () => {
    eq(parsePasted('https://maps.apple.com/?ll=25.033964,121.564468&q=%E6%88%91'), { lat: 25.033964, lng: 121.564468 });
  });
  await test('台灣範圍外的座標不採用；沒有位置的文字回傳空的', () => {
    eq(parsePasted('35.6,139.7'), {});
    eq(parsePasted('hello'), {});
  });
  await test('座標判斷縣市與區（內建的鄉鎮市區界線）', () => {
    eq(townAt(towns, 25.0375, 121.5637), { county: '臺北市', town: '信義區' });
    eq(townAt(towns, 24.9536, 121.2254), { county: '桃園市', town: '中壢區' });
    eq(townAt(towns, 24.0, 119.0), null);
    eq(townAt(null, 25.0375, 121.5637), null);
  });
  await test('界線中間挖空的區塊（例如被別的區包住）不算在裡面', () => {
    const square = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], hole = [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]];
    eq(inPolygon([2, 2], [square, hole]), true);
    eq(inPolygon([5, 5], [square, hole]), false);
    eq(inPolygon([5, 5], [square]), true);
    eq(inPolygon([11, 5], [square, hole]), false);
  });
  await test('兩點距離：緯度差 1 度約 111 公里', () => {
    const d = distM({ lat: 25, lng: 121 }, { lat: 26, lng: 121 });
    assert(d > 111000 && d < 111400, String(d));
  });
  finish();
})();
