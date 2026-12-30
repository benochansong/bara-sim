# FEM ARCHITECTURE · 16

src/core/fem/model.ts defines a defaulted version 1 configuration. geometry.ts generates topology, elements.ts integrates local terms, engine.ts assembles and solves, studies.ts handles independent scenarios. Workers publish phase progress. Project storage embeds reports below 1.5 million characters. Reopen and solve to regenerate visual results. Larger reports can be exported as JSON. See [audit](SYSTEM_AUDIT.md).
