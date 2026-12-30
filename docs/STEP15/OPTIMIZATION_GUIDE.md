# OPTIMIZATION GUIDE · 15

Golden search assumes a unimodal objective over a finite interval. Grid and seeded random modes report best feasible samples only. Set constraint to g(x) ≤ 0. Narrow feasible sets can be missed. Linear programming minimizes cᵀx subject to Ax ≤ b and nonnegative x using javascript-lp-solver 1.2.0 (Unlicense). Use paired inequalities for equality. Infeasibility and unboundedness have separate failure paths. Monte Carlo uses the STEP 14 seed stream with bounded rejection. Local derivatives omit variable interactions.
