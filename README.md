<p align="center">
  <a href="https://thrubit.io"><img src="https://thrubit.io/wp-content/uploads/thrubit-logo-dark.svg" alt="Thrubit Logo" width="220" /></a>
</p>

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

## Local Testing
Run and iterate on the workflow using Thrubit:

1. Open Thrubit  
2. Import `template.yaml`  
3. Load any event from `/events`  
4. Execute the workflow locally

## About Thrubit
Thrubit enables fast, cost-free local execution of Step Functions with full visibility into state transitions.

---

<a href="https://thrubit.io"><img src="https://img.shields.io/badge/Built%20for-Thrubit-35c2f8?style=for-the-badge"></a>
<img src="https://img.shields.io/badge/AWS-Lambda-F38B00?style=for-the-badge">
<img src="https://img.shields.io/badge/AWS-Step%20Functions-DD3446?style=for-the-badge">

