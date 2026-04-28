exports.handler = async (event) => {
  const { modelName, modelVersion, trainingJob, evaluation, modelRegistry, deploymentStrategy } = event;

  await new Promise((resolve) => {
    setTimeout(() => {
      console.log(`Deploying model endpoint for ${modelName} v${modelVersion} — strategy: ${deploymentStrategy || 'CANARY'}, instance: ${trainingJob.instanceType}`);
      resolve();
    }, 2000);
  });

  const strategy = deploymentStrategy || 'CANARY';

  const instanceConfigs = {
    'ml.t3.medium': { vCPU: 2, memGB: 4, costPerHour: 0.065, maxConcurrency: 20 },
    'ml.m5.large': { vCPU: 2, memGB: 8, costPerHour: 0.134, maxConcurrency: 50 },
    'ml.m5.xlarge': { vCPU: 4, memGB: 16, costPerHour: 0.269, maxConcurrency: 100 },
    'ml.m5.2xlarge': { vCPU: 8, memGB: 32, costPerHour: 0.538, maxConcurrency: 200 },
    'ml.g4dn.xlarge': { vCPU: 4, memGB: 16, costPerHour: 0.736, maxConcurrency: 60, gpu: true }
  };

  const trainingInstance = trainingJob.instanceType;
  const inferenceInstance = trainingInstance.includes('g4dn') ? 'ml.g4dn.xlarge' : 'ml.m5.large';
  const instanceConfig = instanceConfigs[inferenceInstance] || instanceConfigs['ml.m5.large'];

  const endpointName = `${modelName.toLowerCase().replace(/\s+/g, '-')}-v${modelVersion}-endpoint`;
  const endpointArn = `arn:aws:sagemaker:us-east-1:123456789012:endpoint/${endpointName}`;

  const strategyConfig = {
    CANARY: {
      description: 'Route 10% traffic to new variant for 15 minutes before full cutover',
      variants: [
        { variantName: 'prod', initialWeight: 90, instanceCount: 2, instanceType: inferenceInstance },
        { variantName: 'canary', initialWeight: 10, instanceCount: 1, instanceType: inferenceInstance }
      ],
      rolloutDurationMin: 15,
      autoRollbackEnabled: true,
      rollbackTrigger: { latencyP99Ms: 250, errorRate: 0.02 }
    },
    BLUE_GREEN: {
      description: 'Deploy green environment, shift 100% traffic after health check passes',
      variants: [
        { variantName: 'blue', initialWeight: 100, instanceCount: 2, instanceType: inferenceInstance },
        { variantName: 'green', initialWeight: 0, instanceCount: 2, instanceType: inferenceInstance }
      ],
      rolloutDurationMin: 5,
      autoRollbackEnabled: true,
      rollbackTrigger: { latencyP99Ms: 300, errorRate: 0.05 }
    },
    IMMEDIATE: {
      description: 'Replace endpoint configuration immediately',
      variants: [
        { variantName: 'AllTraffic', initialWeight: 100, instanceCount: 2, instanceType: inferenceInstance }
      ],
      rolloutDurationMin: 0,
      autoRollbackEnabled: false,
      rollbackTrigger: null
    }
  };

  const config = strategyConfig[strategy] || strategyConfig.CANARY;

  const monitoringConfig = {
    dataCapture: { enabled: true, samplingPercent: 20, s3Uri: `s3://thrubit-ml-monitoring/${endpointName}/data-capture/` },
    modelQualityMonitor: { scheduleExpression: 'cron(0 8 * * ? *)', baselineUri: evaluation.evaluationReportUri },
    dataDriftMonitor: { scheduleExpression: 'cron(0 8 * * ? *)', baselineUri: `s3://thrubit-ml-monitoring/${endpointName}/baseline/` },
    alarmConfig: { latencyP50AlarmMs: 80, latencyP99AlarmMs: 200, errorRateAlarmThreshold: 0.01 }
  };

  return {
    ...event,
    endpoint: {
      endpointName,
      endpointArn,
      endpointConfigName: `${endpointName}-config-v${modelVersion}`,
      deploymentStrategy: strategy,
      strategyDescription: config.description,
      productionVariants: config.variants,
      rolloutDurationMin: config.rolloutDurationMin,
      autoRollbackEnabled: config.autoRollbackEnabled,
      rollbackTrigger: config.rollbackTrigger,
      instanceType: inferenceInstance,
      instanceConfig,
      modelPackageArn: modelRegistry.modelPackageArn,
      invocationUrlPath: `/endpoints/${endpointName}/invocations`,
      invokeEndpointArn: endpointArn,
      monitoringConfig,
      estimatedMonthlyCostUSD: +(instanceConfig.costPerHour * 730 * config.variants.reduce((s, v) => s + v.instanceCount, 0)).toFixed(2),
      deployedAt: new Date().toISOString(),
      status: 'ENDPOINT_DEPLOYMENT_INITIATED'
    }
  };
};
