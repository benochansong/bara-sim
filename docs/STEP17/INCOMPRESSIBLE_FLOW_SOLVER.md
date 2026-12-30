# INCOMPRESSIBLE FLOW SOLVER · 17

flow(config) creates face buffers. step(cap) predicts, projects, checks stability, transports scalar and returns dt, time, rates, pressure residual and continuity. Physical time advances by accepted dt. Pressure residual is an algebraic residual. change is maximum step-to-step face change. It does not prove steady convergence. tests/mac.mjs exercises all 2D cases.
