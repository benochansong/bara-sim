# NUMERICAL STABILITY · 17

Explicit Euler checks Δt[max|u|/dx + max|v|/dy + 2 max(ν,D)(dx⁻²+dy⁻²)]. Adaptive target 0.55. Fixed predictor limit 0.9. A corrected local value above 1 triggers step halving in adaptive mode with a retry bound. Central convection also requires directional cell Peclet ≤ 2. These conservative implementation checks are method specific. Compare runs at equal physical times.
