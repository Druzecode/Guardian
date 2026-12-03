(function () {
'use strict';
const G = (globalThis.Guardian ??= {});
// C#-compatible numeric helpers for the Guardian.Core port. See docs/web/feasibility.md ("Number gotchas").

// C# Math.Round(double) uses banker's rounding (ties to even). JS Math.round ties go up.
G.roundHalfEven = function roundHalfEven(x) {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff < 0.5) return floor;
  if (diff > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
};

// C# Math.Clamp(value, min, max).
G.clamp = function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
};

// C# integer division: truncates toward zero.
G.idiv = function idiv(a, b) {
  return Math.trunc(a / b);
};
})();
