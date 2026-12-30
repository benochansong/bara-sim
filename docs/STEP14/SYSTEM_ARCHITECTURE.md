# SYSTEM ARCHITECTURE · 14

Open MULTIPHYSICS and load a lab in a saved or blank project. Studio maps graph nodes and viewport meshes to the same project.objects IDs. Runtime creates a Session at run time. The Session owns scheduling, adapter writes, the coupled Kernel, recordings and faults. The design remains separate from dynamic state. See [audit](SYSTEM_AUDIT.md) and [limits](KNOWN_LIMITATIONS.md).
