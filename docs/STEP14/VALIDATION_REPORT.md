# VALIDATION REPORT · 14

Run node tests/multiphysics.mjs and node tests/integration.mjs. Absolute tolerance defaults to 1e-6 with case overrides in the assertions. Checks include 10 kW → 9 kW → 7.2 kW, 200 W heating, 6 mm expansion, invalid graphs, failed convergence, conservation, repeatability and all five scenarios. Chrome case multiphysics checks pause, exports, recording, checkpoint, save and Korean controls. These checks cover example inputs only.
