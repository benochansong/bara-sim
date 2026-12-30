# WORKER ARCHITECTURE · 15

pool.batch schedules independent jobs in input order, up to three concurrently with one logical thread reserved when possible. Results are indexed by request order. Stop terminates workers, clears timers and rejects late writes after model changes. Timeout is 20 seconds per task. The calculation monitor updates after individual jobs. Browser tests exercise comparison and cancellation. Results sent by structured clone are sampled to 2048 points and 100 × 100 heatmap cells.
