import { Matrix, LU, QR, CHO, SVD, EVD, determinant, inverse } from 'ml-matrix'
import { check, count, valid, finite, solveMatrix, type V, type M } from './scalar'
export function dense(a: M, square = false) {
  const n = count(a.length, 1024),
    m = count(a[0].length, 1024)
  check(!square || n === m, 'SQUARE REQUIRED')
  for (const r of a) check(valid(r).length === m, 'RAGGED MATRIX')
  return new Matrix(a)
}
export { Matrix, determinant, inverse }
export function spd(A: Matrix) {
  check(A.isSymmetric(), 'SPD REQUIRED')
  const c = new CHO(A)
  check(c.isPositiveDefinite(), 'SPD REQUIRED')
  return c
}
export function factor(a: M, method: string) {
  const A = dense(a, true)
  let L: Matrix,
    R: Matrix,
    D = Matrix.eye(A.rows),
    target = A,
    pivot: number[] = []
  if (method === 'LU') {
    const f = new LU(A)
    L = f.lowerTriangularMatrix
    R = f.upperTriangularMatrix
    pivot = f.pivotPermutationVector
    target = A.subMatrixRow(pivot)
  } else if (method === 'QR') {
    const f = new QR(A)
    L = f.orthogonalMatrix
    R = f.upperTriangularMatrix
  } else if (method === 'Cholesky') {
    L = spd(A).lowerTriangularMatrix
    R = L.transpose()
  } else if (method === 'SVD') {
    const f = new SVD(A)
    L = f.leftSingularVectors
    R = f.rightSingularVectors.transpose()
    D = f.diagonalMatrix
  } else {
    check(method === 'Eigen' && A.isSymmetric(), 'SYMMETRIC ONLY')
    const f = new EVD(A)
    L = f.eigenvectorMatrix
    R = L.transpose()
    D = f.diagonalMatrix
  }
  const B = L.mmul(D)
  return {
    left: L.to2DArray(),
    diagonal: D.diag(),
    right: R.to2DArray(),
    pivot,
    residual: finite(B.mmul(R).sub(target).norm()),
    ...(method === 'Eigen'
      ? {
          eigenResidual: A.mmul(L).sub(B).norm(),
          dominant: D.diag().reduce((x, y) => (Math.abs(x) > Math.abs(y) ? x : y)),
        }
      : {}),
  }
}
export function direct(a: M, b: V, method = 'LU') {
  const A = dense(a, true),
    B = Matrix.columnVector(valid(b))
  check(A.rows === b.length)
  const sv = new SVD(A)
  if (sv.rank < A.rows)
    throw Error(
      new SVD(new Matrix(a.map((r, i) => [...r, b[i]])), { autoTranspose: true }).rank > sv.rank
        ? 'INCONSISTENT'
        : 'NON UNIQUE',
    )
  const X =
    method === 'LU'
      ? new LU(A).solve(B)
      : method === 'QR'
        ? new QR(A).solve(B)
        : method === 'Cholesky'
          ? spd(A).solve(B)
          : Matrix.columnVector(
              solveMatrix(
                a.map((r, i) => [...r, b[i]]),
                method === 'Gauss-Jordan',
                0,
              ),
            )
  const r = A.mmul(X).sub(B)
  return {
    solution: valid(X.to1DArray()),
    residual: finite(r.norm()),
    vector: r.to1DArray(),
    condition: sv.condition,
    warnings: sv.condition > 1e9 ? ['ILL CONDITIONED'] : [],
  }
}
