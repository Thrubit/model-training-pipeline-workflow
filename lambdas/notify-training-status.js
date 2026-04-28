exports.handler = async (event) => {
  const { modelName, modelVersion, evaluation, endpoint, modelRegistry, trainingJob, requestedBy } = event;

  await new Promise((resolve) => {
    setTimeout(() => {
      console.log(`Notifying stakeholders for ${modelName} v${modelVersion} — status: ${evaluation.status}, endpoint: ${endpoint?.endpointName}`);
      resolve();
    }, 2000);
  });

  const isPassed = evaluation.meetsThreshold;

  const recipients = [
    {
      role: 'ML_ENGINEER',
      name: requestedBy || 'ML Platform Team',
      email: 'ml-platform@company.com',
      channels: ['EMAIL', 'SLACK'],
      slackChannel: '#ml-deployments',
      message: isPassed
        ? `Model ${modelName} v${modelVersion} has been trained, evaluated, and is pending approval in the Model Registry. Primary metric (${evaluation.primaryMetricName}): ${evaluation.primaryMetricValue}. Endpoint ${endpoint.endpointName} deployment initiated with ${endpoint.deploymentStrategy} strategy.`
        : `Model ${modelName} v${modelVersion} failed evaluation. ${evaluation.primaryMetricName}=${evaluation.primaryMetricValue} is below threshold of ${evaluation.performanceThresholdApplied}. Review training job ${trainingJob.trainingJobName} and consider adjusting hyperparameters or the feature pipeline.`,
      actionItems: isPassed
        ? ['Review model card in SageMaker Registry', 'Approve or reject model package', `Monitor ${endpoint.endpointName} via CloudWatch dashboard`]
        : ['Investigate feature importance report', 'Review training job logs', 'Consider AutoML tuning job']
    },
    {
      role: 'DATA_SCIENTIST',
      name: 'Data Science Lead',
      email: 'data-science@company.com',
      channels: ['EMAIL'],
      message: isPassed
        ? `Training run complete for ${modelName} v${modelVersion}. Improvement vs baseline: +${evaluation.improvementVsBaseline}%. Top feature: ${evaluation.featureImportance?.[0]?.featureName || 'N/A'}. Full evaluation report available at ${evaluation.evaluationReportUri}.`
        : `Model training for ${modelName} v${modelVersion} did not meet the performance threshold. Detailed metrics and feature importance data are available for analysis.`,
      actionItems: isPassed ? ['Review feature importance shifts vs previous version'] : ['Audit data quality and feature distributions']
    },
    {
      role: 'PLATFORM_OPS',
      name: 'MLOps Platform',
      email: 'mlops@company.com',
      channels: ['PAGERDUTY'],
      message: isPassed
        ? `SageMaker endpoint ${endpoint.endpointName} deployment initiated. Estimated monthly cost: $${endpoint.estimatedMonthlyCostUSD}. Monitoring: data capture 20% sampling, daily model quality + data drift monitors scheduled.`
        : `Training job ${trainingJob.trainingJobName} completed with failing evaluation. No endpoint deployed. Model package registered as Rejected in group ${modelRegistry.modelPackageGroupName}.`,
      actionItems: isPassed ? ['Confirm endpoint InService status in 10-15 min', 'Verify CloudWatch alarms are active'] : []
    }
  ];

  const notificationSummary = {
    notificationId: `NOTIFY-${modelName.replace(/\s+/g, '_').toUpperCase()}-v${modelVersion}-${Date.now()}`,
    modelName,
    modelVersion,
    notificationStatus: isPassed ? 'DEPLOYED' : 'FAILED',
    primaryMetricName: evaluation.primaryMetricName,
    primaryMetricValue: evaluation.primaryMetricValue,
    improvementVsBaseline: evaluation.improvementVsBaseline,
    endpointName: isPassed ? endpoint.endpointName : null,
    modelPackageArn: modelRegistry.modelPackageArn,
    notifications: recipients.map((r) => ({
      role: r.role,
      channels: r.channels,
      dispatched: true,
      dispatchedAt: new Date().toISOString()
    })),
    notifiedAt: new Date().toISOString()
  };

  return {
    ...event,
    notification: notificationSummary,
    pipelineStatus: isPassed ? 'TRAINING_PIPELINE_COMPLETE' : 'TRAINING_PIPELINE_FAILED'
  };
};
