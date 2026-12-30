# PERFORMANCE REPORT · 14

Windows, Node 24, Vite SSR, lab(6), 1,000 warm-up and 10,000 measured steps of 0.01 s. One local run took 79.88 ms before and 68.07 ms after caching validated PID configuration per Kernel. Timing varies with JIT and machine load. Reproduce using tests/integration.mjs. This excludes rendering and native domains.
