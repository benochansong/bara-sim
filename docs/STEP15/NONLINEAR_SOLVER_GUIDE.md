# NONLINEAR SOLVER GUIDE · 15

Bisection and Brent start with a sign change. Newton starts at b and differentiates numerically. Secant uses both initial values. Fixed point uses x + f(x), requiring contraction for local convergence. Try cos(x)-x. The default square-root residual diverges for this iteration and is a negative test. nonlinear accepts a Jacobian callback or uses central differences with damped Newton. A stalled line search is a failure.
