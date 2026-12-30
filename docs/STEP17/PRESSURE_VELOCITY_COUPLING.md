# PRESSURE VELOCITY COUPLING · 17

Build −DG once as CSR, including outlet half-distance or a symmetric pinned row/column in a closed box. At each step solve −DGp = −ρDu*/Δt with warm-started diagonally preconditioned conjugate gradients. Correct u = u* − Δt Gp/ρ. Check maximum divergence and integrated mass mismatch using corrected faces. Pressure iteration exhaustion and singular search directions fail explicitly.
