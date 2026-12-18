# Data Provenance

## Solar System (JPL J2000.0) Preset (`solarSystemJPL`)
- **Source:** NASA/JPL Horizons API (`https://ssd.jpl.nasa.gov/api/horizons.api`)
- **Retrieval Date:** 2026-12-19
- **Epoch:** `JD 2451544.500000000` (`A.D. 2000-Jan-01 00:00:00.0000 TDB`)
- **Targets:** Sun (`10`, `DE441`), Jupiter (`599`, `jup365_merged`), Mars (`499`, `mar099`)
- **Center:** Solar System Barycenter (`500@0`)
- **Reference Frame:** Ecliptic of J2000.0
- **Units & Conversions:**
  - Length: AU ($1\text{ AU} = 149{,}597{,}870.700\text{ km}$)
  - Time: Julian year ($365.25\text{ days}$); velocities converted via $\text{AU/yr} = (\text{AU/day}) \times 365.25$
  - Mass: Solar masses ($M_\odot = 1$, $M_J = 1/1047.348644\,M_\odot$, $M_{\text{Mars}} = 1/3098703.59\,M_\odot$)
  - Gravitational Constant: $G = 4\pi^2\,\text{AU}^3 / (M_\odot \cdot \text{yr}^2)$
- **3-Body Subset Note:** Shifted into the 3-body subset's barycentric frame via Galilean translation/boost. Because other Solar System bodies are omitted, propagation diverges from the full JPL ephemeris over time.

## Normalized Planetary Analogue (`solarSystem`)
- Handwritten normalized masses `[5.0, 0.03, 0.015]`, $G = 1$, heliocentric initial frame. Illustrative teaching preset only.
