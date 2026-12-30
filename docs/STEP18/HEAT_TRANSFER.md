# HEAT TRANSFER · 18

STEP 17 specifies a heat-transfer extension including buoyancy and natural convection. A separate STEP 18 brief was unavailable. This release implements those dependencies and related thermal examples. Its scope is provisional.

Open THERMAL, choose one of five cases and select Solve heat. Use SI inputs with temperatures in degrees Celsius. Radiation converts to Kelvin. A thermal run executes in a worker with a 45 s timeout. Stop cancels it. Project v1 supplies defaults to older files and stores a report if under 1.5 million characters. Export CSV for cells or histories and JSON for case settings and output. Recompute after loading to inspect the temperature map.

- Natural convection uses the STEP 17 projection solver in a closed, stationary cavity. Left and right walls have fixed temperatures, horizontal walls are insulated. A face-averaged temperature perturbation applies upward acceleration gβ(T−Tref). Tref is the mean of the side-wall temperatures. The model requires small relative density changes. The implementation rejects large βΔT and checks absolute temperature.
- Conduction solves the same cell energy balance without advection. Volumetric input is W/m³. Thermal diffusivity equals k/(ρcp). Wall-face conductance accounts for half-cell distance. The plate can transfer a uniform mean temperature change to a fully restrained STEP 16 bar. Material coefficients and support remain assumptions of that separate bar.
- Layered wall sums resistance per area, including two convective films. The plot shows interfaces in sequence. Its horizontal scale is an index.
- Cooling integrates a uniform-temperature body with convection, gray-body exchange to large surroundings and constant input. Adaptive RK4 also integrates both losses. The uniform-temperature assumption must be checked independently.
- Heat exchanger reuses STEP 09 water effectiveness-NTU formulas with cp = 4180 J/(kg K), parallel or counter flow.

Inspect [validation](VALIDATION_REPORT.md) before using the results. These examples do not cover general conjugate solid-fluid systems, phase changes, radiation view factors, certified materials or industrial equipment control.
