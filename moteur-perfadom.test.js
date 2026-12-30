// Lancer : node --test moteur-perfadom.test.js
const test = require("node:test"), assert = require("node:assert/strict");
const m = require("./moteur-perfadom.js");
const cure = (duree, parJour, o = {}) => m.calculerCure({ jours: m.construireCalendrier({ duree, parJour }), deplacement: true, ...o });
const z = n => Array(n).fill(0), u = (n, k = 1) => Array(n).fill(k);

test("cas pratique OMéDIT IDF : 13 jours à 2 par jour", () => assert.deepEqual(cure(13, 2).totaux, { 6: 1, 19: 1, 17: 12 }));
test("7, 10 et 14 jours à 1 par jour", () => {
  assert.deepEqual(cure(7, 1).totaux, { 6: 1, 18: 1 });
  assert.deepEqual(cure(10, 1).totaux, { 6: 1, 18: 1, 17: 3 });
  assert.deepEqual(cure(14, 1).totaux, { 6: 1, 18: 2 });
});
test("10 et 12 jours à 3 par jour", () => {
  assert.deepEqual(cure(10, 3).totaux, { 6: 1, 20: 1, 17: 9 });
  assert.deepEqual(cure(12, 3).totaux, { 6: 1, 20: 1, 19: 1, 17: 1 });
});
test("table : forfait hebdomadaire à 7 et 14, sinon la combinaison la moins coûteuse", () => {
  // Tarifs de contrôle OMéDIT IDF 28/10/2024, utilisés uniquement ici.
  const prix = { 17: 10.80, 18: 76.02, 19: 143.80, 20: 204.24 }, cap = { 18: 7, 19: 14, 20: 21 };
  for (let n = 1; n <= 21; n++) {
    if (n === 7 || n === 14) continue;
    const c = [null, 18, 19, 20].flatMap(h => { const k = Math.max(0, n - (h ? cap[h] : 0)); return h === 20 && k ? [] : [{ v: [h, k], p: (h ? prix[h] : 0) + k * prix[17] }]; });
    c.sort((a, b) => a.p - b.p);
    assert.deepEqual(m.TABLE_GRAVITE[n], c[0].v, `n = ${n}`);
  }
});
test("le nombre de perfusions est toujours couvert, jamais 17 avec 20", () => {
  const cap = { 17: 1, 18: 7, 19: 14, 20: 21 };
  for (let n = 1; n <= 21; n++) {
    const c = m.combinaison(n);
    assert.ok(c.reduce((s, f) => s + cap[f.id] * f.qty, 0) >= n);
    assert.ok(!(c.some(f => f.id === 17) && c.some(f => f.id === 20)));
  }
});
test("dépassement du plafond CNAM signalé", () => {
  assert.deepEqual(cure(13, 2).periodes.map(p => p.plafondCnam), [false, true]);
  assert.equal(cure(13, 1).periodes[1].plafondCnam, false);
});
test("facturation à J+6, J+13", () => assert.deepEqual(cure(10, 1).periodes.map(p => p.facturation), [6, 13]));
test("pause de 7 jours ou plus : la période repart du jour de reprise", () => {
  const r = m.calculerCure({ jours: [...u(3), ...z(7), ...u(5)], deplacement: true });
  assert.deepEqual(r.periodes.map(p => [p.debut, p.facturation, p.perfs]), [[0, 6, 3], [10, 16, 5]]);
  assert.deepEqual(r.totaux, { 6: 1, 17: 8 });
});
test("pause plus courte : la grille ne bouge pas", () => {
  const r = m.calculerCure({ jours: [...u(6), ...z(5), ...u(4)], deplacement: true });
  assert.deepEqual(r.periodes.map(p => p.debut), [0, 7, 14]);
});
test("nouveau Perfadom 6 seulement après 6 semaines", () => {
  const a = ecart => m.calculerCure({ jours: [1, ...z(ecart - 1), 1], deplacement: true }).totaux[6];
  assert.equal(a(41), 1); assert.equal(a(42), 2);
});
test("pas de Perfadom 6 au comptoir, après cure récente ou avec un autre mode", () => {
  for (const o of [{ deplacement: false }, { cureRecente: true }, { autreMode: true }]) assert.equal(cure(7, 1, o).totaux[6], undefined);
});
test("cure récente : un nouveau Perfadom 6 redevient possible 6 semaines plus tard", () =>
  assert.equal(m.calculerCure({ jours: [1, ...z(41), 1], deplacement: true, cureRecente: true }).totaux[6], 1));
test("lundi, mercredi, vendredi pendant 14 jours", () => {
  const jours = m.construireCalendrier({ duree: 14, parJour: 1, joursSemaine: [1, 3, 5], premierJourSemaine: 1 });
  assert.deepEqual(m.calculerCure({ jours, deplacement: true }).totaux, { 6: 1, 17: 6 });
});
test("toutes les perfusions sont comptées une seule fois (2 000 calendriers)", () => {
  let g = 7; const r = () => (g = (g * 48271) % 2147483647) / 2147483647;
  for (let k = 0; k < 2000; k++) {
    const jours = Array.from({ length: 1 + Math.floor(r() * 90) }, () => r() < .5 ? 0 : 1 + Math.floor(r() * 3));
    const c = m.calculerCure({ jours });
    assert.equal(c.periodes.reduce((s, p) => s + p.perfs, 0), jours.reduce((a, b) => a + b, 0));
    c.periodes.forEach((p, i) => { assert.ok(p.perfs > 0); if (i) assert.ok(p.debut > c.periodes[i - 1].fin); });
  }
});
test("calendrier vide et saisies impossibles", () => {
  assert.deepEqual(m.calculerCure({ jours: [0, 0] }).periodes, []);
  assert.throws(() => m.calculerCure({ jours: [4] })); assert.throws(() => m.construireCalendrier({ duree: 0, parJour: 1 }));
});
test("entretien : 7 jours d'écart, 4 sur 28 jours, puis à vérifier", () =>
  assert.deepEqual(m.evaluerEntretiens("2026-11-01", ["2026-11-05", "2026-11-08", "2026-11-12", "2026-11-15", "2026-11-22", "2026-11-29", "2026-12-06"]).map(r => r.statut),
    ["non", "oui", "non", "oui", "oui", "oui", "verifier"]));
