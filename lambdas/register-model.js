exports.handler = async (event) => {
  const { modelName, modelVersion, algorithm, trainingJob, evaluation, ingestion, requestedBy } = event;

  await new Promise((resolve) => {
    setTimeout(() => {
      console.log(`Registering model ${modelName} v${modelVersion} in SageMaker Model Registry — primary metric: ${evaluation.primaryMetricName}=${evaluation.primaryMetricValue}`);
      resolve();
    }, 2000);
  });

  const modelPackageGroupName = modelName.toLowerCase().replace(/\s+/g, '-');
  const modelPackageArn = `arn:aws:sagemaker:us-east-1:123456789012:model-package/${modelPackageGroupName}/${modelVersion}`;

  const approvalStatus = evaluation.meetsThreshold ? 'PendingManualApproval' : 'Rejected';

  const modelCard = {
    modelCardName: `${modelPackageGroupName}-v${modelVersion}`,
    modelCardStatus: 'Draft',
    intendedUses: [
      { purpose: ingestion.schema.taskType, riskRating: evaluation.primaryMetricValue >= 0.90 ? 'LOW' : evaluation.primaryMetricValue >= 0.80 ? 'MEDIUM' : 'HIGH' }
    ],
    trainingDetails: {
      algorithm,
      trainingJobName: trainingJob.trainingJobName,
      trainingDataset: ingestion.datasetId,
      trainingObservations: ingestion.ingestion?.trainCount || 0,
      hyperparameters: trainingJob.hyperparameters
    },
    evaluationDetails: {
      primaryMetric: evaluation.primaryMetricName,
      primaryMetricValue: evaluation.primaryMetricValue,
      evaluationDataset: 'holdout_test_set',
      evaluationObservations: ingestion.preprocessing?.testCount || 0
    },
    additionalInformation: {
      caveatsAndRecommendations: evaluation.primaryMetricValue < 0.85 ? 'Model performance below preferred threshold. Consider additional feature engineering or hyperparameter tuning before production promotion.' : 'Model meets performance criteria for production consideration.',
      customDetails: {
        taskType: ingestion.schema.taskType,
        targetColumn: ingestion.schema.targetColumn,
        featureCount: ingestion.preprocessing?.finalFeatureCount
      }
    }
  };

  const versionMetadata = {
    stage: 'STAGING',
    previousVersion: modelVersion > 1 ? `${modelVersion - 1}` : null,
    registeredBy: requestedBy,
    approvedBy: null,
    approvalNote: null,
    tags: {
      Environment: 'staging',
      TaskType: ingestion.schema.taskType,
      Algorithm: algorithm,
      DatasetId: ingestion.datasetId,
      AucRoc: String(evaluation.primaryMetricValue)
    }
  };

  return {
    ...event,
    modelRegistry: {
      modelPackageGroupName,
      modelPackageArn,
      modelPackageVersion: parseInt(modelVersion, 10),
      approvalStatus,
      modelCard,
      versionMetadata,
      artifactLocations: {
        modelArtifact: evaluation.modelArtifactUri,
        evaluationReport: evaluation.evaluationReportUri,
        preprocessingPipeline: `s3://thrubit-ml-artifacts/pipelines/${event.preprocessing?.preprocessingPipelineId}/pipeline.pkl`
      },
      registeredAt: new Date().toISOString(),
      status: approvalStatus === 'PendingManualApproval' ? 'REGISTRATION_COMPLETE_PENDING_APPROVAL' : 'REGISTRATION_REJECTED'
    }
  };
};
