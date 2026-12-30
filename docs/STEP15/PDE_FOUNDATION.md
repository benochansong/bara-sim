# PDE FOUNDATION · 15

field uses uniform spatial spacing. For explicit heat diffusion the step ratio kΔt/Δx² must not exceed 1/2 in 1D or 1/4 in 2D. Wave uses zero initial velocity and advection uses positive-speed upwinding. Both check Courant number ≤ 1. Jacobi solves Laplace and Poisson with update magnitude as stopping metric. Left/right values are prescribed and other edges zero except corners. FVM uses two half-cell boundary distances and constant diffusivity.
