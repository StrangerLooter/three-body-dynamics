/**
 * Compact browser-safe summary generated directly from docs/benchmarks/phase2-neural-baseline.json.
 * Zero Node fs / ML runtime imports. Verified for exact parity in scripts/test-hybrid-intelligence.js.
 */
export const PHASE2_BASELINE_SUMMARY = Object.freeze({
  "schemaVersion": "1.0.0",
  "reportId": "phase2-neural-baseline-v1",
  "datasetId": "tbd-sample-reference-v1",
  "canonicalChecksum": "23d27dc58caca9108313325029a3c5e8836f6137d9ef1efaaf4212679981672b",
  "fileSha256": "9e7c9dde7c2fb7a97e7b59f975e91bd39177f16f5e691b880e1091089d09c539",
  "trajectoryCount": 8,
  "completedTrajectoryCount": 7,
  "excludedFailureCount": 1,
  "splitCounts": {
    "train": 4,
    "val": 1,
    "test": 1,
    "ood": 1
  },
  "oodRegimes": [
    "chaotic_scattering"
  ],
  "scientificClaims": {
    "mlReplacesReferenceSolver": false,
    "generalizationProven": false,
    "conservationGuaranteedByML": false,
    "summary": "Pipeline-validation baseline on the small 8-trajectory sample fixture (tbd-sample-reference-v1). Authoritative physics remains the classical numerical solver; learned models are strictly evaluated as comparative ml-prediction baselines."
  },
  "limitations": [
    "tbd-sample-reference-v1 contains only 8 trajectories (4 completed train, 1 val, 1 test, 1 completed OOD, 1 singularity failure fixture), which is far too small for research-grade generalization claims.",
    "Train/val/test/OOD trajectories span heterogeneous physical regimes (periodic choreography, central configuration, hierarchical triple, CR3BP, astronomical AU/yr, chaotic scattering); nondimensionalization aligns scales but does not make dynamics identically distributed.",
    "Ridge and Windowed MLP predict unconstrained state increments and do NOT enforce symplectic structure, energy conservation, or angular-momentum conservation.",
    "Short-horizon rollout errors (H=3) demonstrate compounding drift even on small horizons; long-horizon chaotic trajectory matching is not scientifically meaningful due to exponential sensitivity.",
    "Pure NumPy baselines are intentionally lightweight CPU benchmarks (no torch/jax/GPU)."
  ],
  "models": [
    {
      "id": "classical-rk4-ref",
      "name": "Classical RK4 Reference Solver",
      "version": "1.0.0",
      "methodLabel": "reference-numerical",
      "isReferenceSolver": true,
      "parameterCount": 0,
      "metrics": {
        "train": {
          "windowCount": 62,
          "positionRmse": 7.241344290051183e-8,
          "velocityRmse": 5.895337286511037e-7,
          "energyDriftMax": 0.000009017373449049515,
          "relEnergyDriftMax": 0.000006292080208823896,
          "angularMomentumDriftMax": 0.000002186847612869016,
          "inferenceLatencyMsPerStep": 2.599245161271087
        },
        "val": {
          "windowCount": 8,
          "positionRmse": 3.771127532252816e-9,
          "velocityRmse": 7.511055795697507e-8,
          "energyDriftMax": 1.8453988337441274e-14,
          "relEnergyDriftMax": 5.012478157047616e-12,
          "angularMomentumDriftMax": 2.517083763642347e-15,
          "inferenceLatencyMsPerStep": 2.5076750001744585
        },
        "test": {
          "windowCount": 18,
          "positionRmse": 1.4508544109078233e-11,
          "velocityRmse": 2.6093054107997227e-11,
          "energyDriftMax": 4.518607710224387e-14,
          "relEnergyDriftMax": 5.217638755720736e-14,
          "angularMomentumDriftMax": 5.995204332975845e-14,
          "inferenceLatencyMsPerStep": 2.681772222280819
        },
        "ood": {
          "windowCount": 13,
          "positionRmse": 0.00004682789817413976,
          "velocityRmse": 0.0012582405491709705,
          "energyDriftMax": 0.04407583312593677,
          "relEnergyDriftMax": 0.028083083058237108,
          "angularMomentumDriftMax": 0.0004930643473291096,
          "inferenceLatencyMsPerStep": 2.8631384616696427
        }
      }
    },
    {
      "id": "constant-velocity-v1",
      "name": "Constant-Velocity Kinematic",
      "version": "1.0.0",
      "methodLabel": "reference-numerical",
      "isReferenceSolver": false,
      "parameterCount": 0,
      "metrics": {
        "train": {
          "windowCount": 62,
          "positionRmse": 0.008859747884346493,
          "velocityRmse": 0.14779277339004215,
          "energyDriftMax": 4.147824165090234,
          "relEnergyDriftMax": 2.8942399343122127,
          "angularMomentumDriftMax": 0.0000021667530174740177,
          "inferenceLatencyMsPerStep": 0.029800000007643605
        },
        "val": {
          "windowCount": 8,
          "positionRmse": 0.00537100059277377,
          "velocityRmse": 0.18234206605619402,
          "energyDriftMax": 0.00000799013031645146,
          "relEnergyDriftMax": 0.0021702817272252627,
          "angularMomentumDriftMax": 2.6020852139652106e-17,
          "inferenceLatencyMsPerStep": 0.029912500053796975
        },
        "test": {
          "windowCount": 18,
          "positionRmse": 0.0016663993962384694,
          "velocityRmse": 0.019240379728945652,
          "energyDriftMax": 0.004978452974639169,
          "relEnergyDriftMax": 0.005748622330111634,
          "angularMomentumDriftMax": 1.3322676295501878e-15,
          "inferenceLatencyMsPerStep": 0.02954444446206455
        },
        "ood": {
          "windowCount": 13,
          "positionRmse": 0.03301492115006296,
          "velocityRmse": 0.3588366311383616,
          "energyDriftMax": 8.306847713234506,
          "relEnergyDriftMax": 5.292739302654612,
          "angularMomentumDriftMax": 1.7696871020287665e-7,
          "inferenceLatencyMsPerStep": 0.029438461541968327
        }
      }
    },
    {
      "id": "persistence-v1",
      "name": "Naive Persistence",
      "version": "1.0.0",
      "methodLabel": "reference-numerical",
      "isReferenceSolver": false,
      "parameterCount": 0,
      "metrics": {
        "train": {
          "windowCount": 62,
          "positionRmse": 0.057616779410014377,
          "velocityRmse": 0.14779277339004215,
          "energyDriftMax": 0.00002646308169063083,
          "relEnergyDriftMax": 0.0000184652253243054,
          "angularMomentumDriftMax": 0.0000021667530173629954,
          "inferenceLatencyMsPerStep": 0.017546774283654223
        },
        "val": {
          "windowCount": 8,
          "positionRmse": 0.03727123901313716,
          "velocityRmse": 0.18234206605619402,
          "energyDriftMax": 2.6233355765459265e-15,
          "relEnergyDriftMax": 7.125512401762791e-13,
          "angularMomentumDriftMax": 2.42861286636753e-17,
          "inferenceLatencyMsPerStep": 0.016474999938509427
        },
        "test": {
          "windowCount": 18,
          "positionRmse": 0.04385858126664285,
          "velocityRmse": 0.019240379728945652,
          "energyDriftMax": 1.1102230246251565e-15,
          "relEnergyDriftMax": 1.2819751242557092e-15,
          "angularMomentumDriftMax": 1.3322676295501878e-15,
          "inferenceLatencyMsPerStep": 0.01751666660412512
        },
        "ood": {
          "windowCount": 13,
          "positionRmse": 0.09647324458090278,
          "velocityRmse": 0.3588366311383616,
          "energyDriftMax": 0.000005039279158625121,
          "relEnergyDriftMax": 0.0000032107956929811228,
          "angularMomentumDriftMax": 1.7696871040608494e-7,
          "inferenceLatencyMsPerStep": 0.016476923169998024
        }
      }
    },
    {
      "id": "ridge-transition-v1",
      "name": "Ridge Linear State-Transition",
      "version": "1.0.0",
      "methodLabel": "ml-prediction",
      "isReferenceSolver": false,
      "parameterCount": 360,
      "metrics": {
        "train": {
          "windowCount": 62,
          "positionRmse": 0.0037227339071701344,
          "velocityRmse": 0.06376093732933455,
          "energyDriftMax": 2.31570328903208,
          "relEnergyDriftMax": 1.615835355689187,
          "angularMomentumDriftMax": 0.2589759271163547,
          "inferenceLatencyMsPerStep": 0.051396774236514654
        },
        "val": {
          "windowCount": 8,
          "positionRmse": 0.018998608947550677,
          "velocityRmse": 0.0956323402760935,
          "energyDriftMax": 0.5397857680434883,
          "relEnergyDriftMax": 146.61678127939624,
          "angularMomentumDriftMax": 0.13689881895482828,
          "inferenceLatencyMsPerStep": 0.04692499999237043
        },
        "test": {
          "windowCount": 18,
          "positionRmse": 0.05848158625283311,
          "velocityRmse": 0.11869405229636655,
          "energyDriftMax": 0.8221682602367225,
          "relEnergyDriftMax": 0.949358132733676,
          "angularMomentumDriftMax": 0.7263013573478542,
          "inferenceLatencyMsPerStep": 0.046633333315387264
        },
        "ood": {
          "windowCount": 13,
          "positionRmse": 2.243174583191461,
          "velocityRmse": 13.566758394402195,
          "energyDriftMax": 11325.18350967798,
          "relEnergyDriftMax": 7215.883321894765,
          "angularMomentumDriftMax": 845.8587899247283,
          "inferenceLatencyMsPerStep": 0.04329230761448763
        }
      }
    },
    {
      "id": "windowed-seq-mlp-v1",
      "name": "Windowed Sequence MLP",
      "version": "1.0.0",
      "methodLabel": "ml-prediction",
      "isReferenceSolver": false,
      "parameterCount": 3442,
      "metrics": {
        "train": {
          "windowCount": 62,
          "positionRmse": 0.0011084758817120942,
          "velocityRmse": 0.0032393307974572165,
          "energyDriftMax": 0.08385236556699094,
          "relEnergyDriftMax": 0.058509921190271076,
          "angularMomentumDriftMax": 0.012437583638983599,
          "inferenceLatencyMsPerStep": 0.082470967710481
        },
        "val": {
          "windowCount": 8,
          "positionRmse": 0.02844302949068583,
          "velocityRmse": 0.15764374147691707,
          "energyDriftMax": 1.091754048721747,
          "relEnergyDriftMax": 296.54258049915006,
          "angularMomentumDriftMax": 0.22940828525216042,
          "inferenceLatencyMsPerStep": 0.06530000007387571
        },
        "test": {
          "windowCount": 18,
          "positionRmse": 0.03689815535317622,
          "velocityRmse": 0.24381987997719273,
          "energyDriftMax": 0.42504622921622526,
          "relEnergyDriftMax": 0.49080110971204605,
          "angularMomentumDriftMax": 1.8499904104657032,
          "inferenceLatencyMsPerStep": 0.06217777788858964
        },
        "ood": {
          "windowCount": 13,
          "positionRmse": 0.08721513735656339,
          "velocityRmse": 0.3617819077124676,
          "energyDriftMax": 3.9240640547083396,
          "relEnergyDriftMax": 2.50023218981127,
          "angularMomentumDriftMax": 0.47682955869709887,
          "inferenceLatencyMsPerStep": 0.06076153840695042
        }
      }
    }
  ]
});
