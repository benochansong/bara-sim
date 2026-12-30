# CFD ARCHITECTURE · 17

src/core/cfd/model.ts validates v1 cases. domain creates a padded cell mask, flow advances MAC velocities and scalar, projection solves pressure and post samples the field. analysis combines profiles and histories. A separate worker posts progress, stops after 45 s and cannot publish across changed cases. Results up to 1.8 million characters are archived in projects. Export larger fields separately. Case or report JSON imports settings. Recompute for visualization.
