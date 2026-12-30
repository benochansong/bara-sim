# PERFORMANCE REPORT · 16

Windows Node 24, local Vite SSR, one pass of tests/fem.mjs. The 144-triangle hole took 45.13 ms and the 48-tetrahedron block took 17.56 ms. Includes validation through stress recovery. No browser rendering in these timings. Reported bytes count CSR arrays only. Worker timeout is 30 s. Assembly and sparse fill are bounded.
