# MATRIX ASSEMBLY · 16

DOF = node × stride + local index. Duplicate COO entries accumulate in STEP 15 CSR. Free RHS subtracts prescribed displacement contributions. Positive-pivot checks guard against mechanisms. Small reduced systems use Cholesky by default. Larger ones use diagonally scaled CG. Optional BiCGSTAB and restarted GMRES use the same CSR. Dense and modal conversions have separate size guards. ml-matrix 6.15.1 (MIT) provides dense factorizations.
