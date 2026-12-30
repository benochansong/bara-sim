# SPARSE MATRIX GUIDE · 15

CSR(n,m,entries) sums repeated zero-based COO positions and removes zeros. ptr and col use Int32Array, data uses Float64Array. coo(), csc(), plus, times and mv avoid dense expansion. iterate recomputes the true residual and stops at absolute plus relative tolerance times RHS norm. CG requires caller-confirmed SPD. GMRES restarts after at most 24 directions. Diagonal preconditioning targets Krylov solvers. ILU and incomplete Cholesky remain unavailable.
