# ODE SOLVER GUIDE · 15

ode accepts a vector RHS, initial vector, start/end and positive step. Semi-implicit updates coordinates in reverse order. Adaptive RK4 uses two half steps and a full step with difference norm divided by 15. It rejects steps exceeding the absolute local tolerance. scheduledODE registers subintegration over each STEP 14 parent interval. Backward Euler calls damped Newton. daeStep solves one implicit index-one style step with an initially consistent algebraic residual. Explicit methods can diverge on stiff systems.
