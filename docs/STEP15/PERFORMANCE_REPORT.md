# PERFORMANCE REPORT · 15

Windows Node 24.22.3 Vite SSR, single calls, variable JIT and concurrent load. A 256² dense identity product took 11.96 ms, operand payload 524288 bytes. CSR conversion plus matrix-vector product took 1.24 ms, CSR storage 4100 bytes. These operations differ. Peak memory was not measured. CG on the 2×2 preset required 2 iterations both with and without diagonal scaling, 0.17 and 1.48 ms respectively. A 1024-point FFT preset took 4.58 ms. No speedup inference from these samples.
