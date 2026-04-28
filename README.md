<img src="https://thrubit.io/wp-content/uploads/2024/11/thrubit-logo.png" alt="Thrubit" width="180" />

# AI — Model Training Pipeline Workflow

A complete MLOps pipeline on AWS Step Functions for automating the end-to-end machine learning model lifecycle. Covers data ingestion from S3, Redshift, Glue Catalog, or SageMaker Feature Store; feature preprocessing with train/val/test splitting; SageMaker training job launch; model evaluation against configurable thresholds; model registry registration; canary or blue-green endpoint deployment; and multi-channel stakeholder notification.

---

## Workflows

### 1. `ModelTrainingPipeline`

> **File:** `statemachines/model-training-pipeline.asl.json`
> **Event:** `events/event-training.json`

Runs a single model through the full training and deployment pipeline, with parallel model registration and endpoint deployment after evaluation passes.

```
IngestTrainingData
  ├─ PreprocessFeatures
      ├─ LaunchTrainingJob
          └─ EvaluateModel
               ├─ IsModelAccurate (Choice)
               │    └─ false ──► TrainingPipelineFailed
               └─ [Parallel] RegisterModel + DeployModelEndpoint
                    └─ MergeRegistrationAndDeploy
                         └─ NotifyTrainingStatus
                              └─ TrainingPipelineComplete
```

### 2. `BulkModelRetraining`

> **File:** `statemachines/bulk-model-retraining.asl.json`
> **Event:** `events/event-batch.json`

Retrains multiple models concurrently using a Map state. Supports scheduled batch retraining runs across production models for monthly data refreshes.

```
[Map: MaxConcurrency 3 — $.models]
  ├─ BatchIngestData
  ├─ BatchPreprocessFeatures
  ├─ BatchLaunchTrainingJob
  ├─ BatchEvaluateModel
  └─ [Parallel] BatchRegisterModel + BatchDeployEndpoint
       └─ BatchNotifyStatus
```

### 3. `ModelDriftEscalation`

> **File:** `statemachines/model-drift-escalation.asl.json`
> **Event:** `events/event-drift.json`

Handles models flagged with performance drift by CloudWatch monitoring. Re-ingests fresh data, holds for review, then runs parallel retraining and baseline evaluation before routing to redeployment or unresolved escalation.

```
SetDriftContext (driftDetected: true, endpointOnHold: true)
  ├─ ReIngestDriftData
  ├─ RePreprocessDriftFeatures
  ├─ WaitForDriftReview (5s)
  └─ [Parallel] EscalatedRetrainingJob + EscalatedBaselineEvaluation
       └─ EscalatedModelRegistration
            └─ EscalatedEndpointRedeployment
                 └─ NotifyDriftResolution
                      └─ RouteDriftOutcome (Choice)
                           ├─ meetsThreshold ──► DriftEscalationResolved
                           └─ else ──► DriftEscalationUnresolved
```

### 4. `ExpressModelValidation`

> **File:** `statemachines/express-model-validation.asl.json`
> **Event:** `events/event-validation.json`

Performs fast shadow-mode validation of a candidate model on a holdout test set before promoting to production traffic. Uses a 2-second comparison wait and routes directly to canary endpoint deployment if metrics pass.

```
SetValidationContext (validationMode: SHADOW, shadowTrafficPercent: 5)
  ├─ ExpressIngestHoldoutData
  ├─ ExpressPreprocessHoldout
  ├─ ExpressEvaluateCandidate
  ├─ WaitForShadowComparison (2s)
  └─ RouteByValidationResult (Choice)
       ├─ passes ──► ExpressDeployShadowEndpoint
       │                  └─ NotifyValidationResult
       │                       └─ ValidationPassed
       └─ fails ──► ValidationFailed
```

---

## Included Components

| Component | Name | Description |
|-----------|------|-------------|
| Lambda | `ingest-training-data` | Ingests from S3, Redshift, Glue Catalog, Feature Store, or RDS with schema validation and data quality scoring |
| Lambda | `preprocess-features` | Applies StandardScaler / OHE / TargetEncoder, removes near-zero variance features, SMOTE oversampling for imbalanced tasks |
| Lambda | `launch-training-job` | Submits SageMaker training job for XGBoost, LightGBM, Deep Learning Tabular, Random Forest, or Linear Learner |
| Lambda | `evaluate-model` | Computes task-specific metrics (AUC-ROC, F1, RMSE, NDCG) versus baseline and configurable performance threshold |
| Lambda | `register-model` | Registers model package in SageMaker Model Registry with model card, artifact URIs, and approval status |
| Lambda | `deploy-model-endpoint` | Deploys SageMaker endpoint using CANARY, BLUE_GREEN, or IMMEDIATE strategy with CloudWatch monitoring config |
| Lambda | `notify-training-status` | Notifies ML engineer (email + Slack), data scientist (email), and MLOps platform (PagerDuty) on completion or failure |

---

## Directory Structure

```
model-training-pipeline-workflow/
├── template.yaml
├── README.md
├── lambdas/
│   ├── ingest-training-data.js
│   ├── preprocess-features.js
│   ├── launch-training-job.js
│   ├── evaluate-model.js
│   ├── register-model.js
│   ├── deploy-model-endpoint.js
│   └── notify-training-status.js
├── statemachines/
│   ├── model-training-pipeline.asl.json
│   ├── bulk-model-retraining.asl.json
│   ├── model-drift-escalation.asl.json
│   └── express-model-validation.asl.json
└── events/
    ├── event-training.json
    ├── event-batch.json
    ├── event-drift.json
    └── event-validation.json
```

---

## Local Testing with Thrubit

1. Open **Thrubit** and point it to this project directory
2. Select a state machine from the `statemachines/` folder
3. Load the corresponding event from the `events/` folder
4. Click **Run** to execute the workflow locally with live step-by-step visualization

---

## About Thrubit

**Thrubit** is a desktop application for running and debugging AWS Step Functions locally — no deployment required. Instantly test state machine logic, visualize execution flow, and iterate fast.

[thrubit.io](https://thrubit.io) · [Download](https://thrubit.io/download) · [Docs](https://thrubit.io/docs)

---

![AWS Step Functions](https://img.shields.io/badge/AWS-Step%20Functions-orange?logo=amazonaws)
![Node.js](https://img.shields.io/badge/Runtime-Node.js%2018.x-green?logo=node.js)
![SAM](https://img.shields.io/badge/IaC-AWS%20SAM-blueviolet?logo=amazonaws)
![License](https://img.shields.io/badge/License-MIT-blue)
