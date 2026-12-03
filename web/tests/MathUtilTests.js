(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// Added (not in the C# suite): pins the C# semantics of the shared helpers that the ported code relies on.
const H = G.harness;

H.test('RoundHalfEven_TiesGoToEven_LikeCSharpMathRound', () => {
  H.eq([2.5, 3.5, -2.5, -3.5, 0.5, 1.5].map(G.roundHalfEven), [2, 4, -2, -4, 0, 2]);
});

H.test('RoundHalfEven_NonTiesRoundToNearest', () => {
  H.eq([2.4999, 2.5000001, -2.4999, 7.0, 7.2].map(G.roundHalfEven), [2, 3, -2, 7, 7]);
});

H.test('Clamp_MatchesCSharpMathClamp', () => {
  H.eq([G.clamp(-1, 0, 10), G.clamp(5, 0, 10), G.clamp(11, 0, 10)], [0, 5, 10]);
});

H.test('Idiv_TruncatesTowardZero_LikeCSharpIntegerDivision', () => {
  H.eq([G.idiv(7, 2), G.idiv(-7, 2), G.idiv(790, 2), G.idiv(9, 3)], [3, -3, 395, 3]);
});
})();
