# CFD MESH GENERATION · 17

nx × ny uniform rectangles have dx = L/nx, dy = H/ny. Depth multiplies face fluxes. Connected fluid cells are found by four-neighbor traversal. Solids exclude cell centers by shape masks. Hole-free single flow regions only. Airfoil sections use an illustrative symmetric thickness polynomial. Resolution affects the stair-step surface. No y+ prediction or wall inflation. Profile solves use transverse or radial cells only.
