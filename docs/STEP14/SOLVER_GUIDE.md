# SOLVER GUIDE · 14

Register a Solver in Scheduler with a unique ID, period in seconds, priority, dependencies and step callback. Period zero follows the parent step. Positive periods accumulate elapsed time and execute whole substeps. Inspect calls, dt and elapsed CPU time in Solver. Stop before changing the design. A failed solve requires investigation and restart.
