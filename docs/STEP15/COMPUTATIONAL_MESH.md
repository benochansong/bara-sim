# COMPUTATIONAL MESH · 15

grid(nx,ny,nz,L) builds uniformly spaced line, quadrilateral or hexahedral connectivity in a separate computational model. validateMesh checks duplicate points and index validity. Boundary metadata validates duplicate locations and units. General Robin and periodic enforcement is outside the field solver. bar uses EA/L per segment with the first DOF fixed. volumes stores ordered faces and unit cross section.
