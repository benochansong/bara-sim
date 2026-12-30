# FINITE VOLUME METHOD · 17

Cell centers store pressure and scalar. Cartesian face centers store normal velocities. Each cell shares fluxes with its neighbors. Momentum uses conservative convective flux differences on staggered volumes. Upwind is default. Diffusive fluxes use centered gradients and wall ghost values. The radial 1D operator weights faces by radius. An exact Hagen–Poiseuille formula is a separate comparison.
