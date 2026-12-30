# UNIT SYSTEM · 14

Use units.ts for conversions at adapter boundaries. Internally use seconds, watts, joules, Pa, m³/s and radians. Distinguish temperature differences from absolute temperatures and supply reference pressure for gauge conversions. Verify a new dimension with round trips and incompatible inputs in tests/multiphysics.mjs.
