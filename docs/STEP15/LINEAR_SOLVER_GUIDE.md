# LINEAR SOLVER GUIDE · 15

Use direct(A,b,method) for small nonsingular systems. Singular augmented rank distinguishes inconsistency from nonuniqueness within SVD thresholds. Pivoted elimination shares solveMatrix with the circuit module. LU, QR, Cholesky, SVD and symmetric eigen decomposition use ml-matrix 6.15.1 (MIT). Factor reconstruction uses Frobenius norm. A small residual may accompany large forward error at high condition number. CG and Cholesky require SPD. Stationary iterations may diverge. SOR uses 0 < ω < 2.
