# CFD FEM COUPLING · 17

On supported rectangular cases select Top wall → FEM. Adjacent cell gauge pressure times width and segment length gives +Y beam load. Distribute each segment-center resultant to bracketing X nodes by linear weights. Test summed force and first moment before transferring. Preset beam section and supports are assumptions. Inspect them and solve separately. No mesh feedback. A constant 1000 Pa over 0.5 m² transfers 500 N.
