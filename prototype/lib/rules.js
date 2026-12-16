/* 可檢舉判斷：依三個回答（車種、停放位置、駕駛在不在）決定能不能檢舉、適用哪一條規則。
 * 規則內容（法條、罰鍰、不能檢舉的理由）在 data/violations.json，這裡只做判斷。 */
(function (root) {
  'use strict';
  /* answers = { vehicle, place, driver }；vio = data/violations.json
   * 回傳 { state: 'pending' | 'no' | 'warn' | 'yes', ruleId?, text? } */
  function verdictFor(answers, vio) {
    const a = answers;
    if (!vio) return { state: 'pending' };
    if (a.vehicle === 'motorcycle') return { state: 'no', text: vio.not_reportable.motorcycle };
    if (a.place === 'arcade') return { state: 'no', text: vio.not_reportable.arcade };
    if (a.place === 'roadside') return { state: 'no', text: vio.not_reportable.roadside };
    if (!a.vehicle || !a.place || !a.driver) return { state: 'pending' };
    const base = a.place === 'sidewalk' ? 'sidewalk' : 'crosswalk';
    if (a.driver === 'present') return { state: 'warn', ruleId: base + '_temp_stop' };
    return { state: 'yes', ruleId: base + '_parking' };
  }

  const api = { verdictFor };
  root.PRH = Object.assign(root.PRH || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
