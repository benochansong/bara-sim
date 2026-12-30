# VALIDATION REPORT · 18

Run node tests/thermal.mjs and node tests/browser.mjs thermal after building. Internal numerical checks include equal-wall temperature, zero gravity, upward hot-side and downward cold-side motion, stored energy, linear conduction, three wall resistances, lumped cooling, water heat exchange, invalid inputs and archived output.

Default example on Node 24, 24 × 24 grid and 600 steps, took 334 ms in one local run. Simulated time reached 5.419 s. Peak speed was 0.02966 m/s. The maximum local continuity residual was 7.44e−9 s⁻¹. Incoming and outgoing heat were each about 0.580 J. The remaining balance after storage was 1.25e−15 J. These are transient results and do not establish steady convergence or agreement with external data.

Conduction was tested on a 12 × 12 plate with 100 °C and 20 °C sides. After 2000 steps the first cell was still 0.001915 K away from its steady analytical value. Extending integration to 3000 steps brought error below 0.001 K. Other scalar checks default to 1e−6 absolute tolerance in their reported units.
