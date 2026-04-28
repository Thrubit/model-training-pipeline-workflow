exports.handler = async (event) => {
  const { modelName, modelVersion, trainingJob, ingestion, performanceThreshold } = event;

  await new Promise((resolve) => {
    setTimeout(() => {
      console.log(`Evaluating model ${modelName} v${modelVersion} — job: ${trainingJob.trainingJobName}, task: ${ingestion.schema.taskType}`);
      resolve();
    }, 2000);
  });

  const taskType = ingestion.schema.taskType;
  const threshold = performanceThreshold || {};

  const generateClassificationMetrics = () => {
    const accuracy = +(0.78 + Math.random() * 0.18).toFixed(4);
    const precision = +(accuracy - 0.02 + Math.random() * 0.04).toFixed(4);
    const recall = +(accuracy - 0.03 + Math.random() * 0.06).toFixed(4);
    const f1 = +(2 * precision * recall / (precision + recall)).toFixed(4);
    const aucRoc = +(0.82 + Math.random() * 0.15).toFixed(4);
    const aucPr = +(aucRoc - 0.05 + Math.random() * 0.04).toFixed(4);
    const logLoss = +(0.35 - aucRoc * 0.15).toFixed(4);
    const brierScore = +(0.18 - aucRoc * 0.05).toFixed(4);
    const tpRate = recall;
    const fpRate = +(0.04 + Math.random() * 0.08).toFixed(4);
    const tnCount = Math.floor(Math.random() * 20000) + 10000;
    const tpCount = Math.floor(Math.random() * 8000) + 3000;
    const fnCount = Math.floor(Math.random() * 1500) + 200;
    const fpCount = Math.floor(tnCount * fpRate);
    return {
      accuracy, precision, recall, f1, aucRoc, aucPr, logLoss, brierScore,
      tpRate, fpRate,
      confusionMatrix: { tp: tpCount, fp: fpCount, fn: fnCount, tn: tnCount },
      calibrationError: +(0.025 + Math.random() * 0.02).toFixed(4)
    };
  };

  const generateRegressionMetrics = () => {
    const rmse = +(Math.random() * 12 + 3).toFixed(4);
    const mae = +(rmse * 0.65 + Math.random() * 2).toFixed(4);
    const r2 = +(0.72 + Math.random() * 0.22).toFixed(4);
    const mape = +(rmse * 0.4 + Math.random() * 3).toFixed(2);
    const medAe = +(mae * 0.8).toFixed(4);
    return { rmse, mae, r2, mape, medAe, explainedVariance: +(r2 + 0.005).toFixed(4) };
  };

  const generateRankingMetrics = () => ({
    ndcgAt10: +(0.68 + Math.random() * 0.20).toFixed(4),
    ndcgAt5: +(0.62 + Math.random() * 0.18).toFixed(4),
    mrr: +(0.55 + Math.random() * 0.25).toFixed(4),
    map: +(0.50 + Math.random() * 0.22).toFixed(4)
  });

  const metricsByTask = {
    BINARY_CLASSIFICATION: generateClassificationMetrics(),
    MULTI_CLASS_CLASSIFICATION: generateClassificationMetrics(),
    REGRESSION: generateRegressionMetrics(),
    RANKING: generateRankingMetrics(),
    ANOMALY_DETECTION: { precisionAtK: +(0.75 + Math.random() * 0.18).toFixed(4), recallAtK: +(0.68 + Math.random() * 0.2).toFixed(4), aucPr: +(0.80 + Math.random() * 0.14).toFixed(4) }
  };

  const metrics = metricsByTask[taskType] || metricsByTask.BINARY_CLASSIFICATION;

  const baselineMetrics = {
    BINARY_CLASSIFICATION: { aucRoc: 0.72, f1: 0.68, accuracy: 0.74 },
    MULTI_CLASS_CLASSIFICATION: { accuracy: 0.69, weighted_f1: 0.67 },
    REGRESSION: { rmse: 18.5, r2: 0.61, mae: 12.2 },
    RANKING: { ndcgAt10: 0.60, mrr: 0.48 },
    ANOMALY_DETECTION: { aucPr: 0.72, precisionAtK: 0.68 }
  };

  const baseline = baselineMetrics[taskType] || baselineMetrics.BINARY_CLASSIFICATION;

  const primaryMetric = taskType === 'REGRESSION' ? metrics.r2 : (metrics.aucRoc || metrics.ndcgAt10 || metrics.aucPr);
  const baselinePrimary = taskType === 'REGRESSION' ? baseline.r2 : (baseline.aucRoc || baseline.ndcgAt10 || baseline.aucPr);
  const improvementVsBaseline = +(((primaryMetric - baselinePrimary) / baselinePrimary) * 100).toFixed(2);

  const minThreshold = threshold.minAucRoc || threshold.minR2 || threshold.minNdcg || 0.80;
  const meetsThreshold = primaryMetric >= minThreshold;

  const featureImportance = Array.from({ length: 10 }, (_, i) => ({
    featureIndex: i,
    featureName: `feature_${String(i + 1).padStart(3, '0')}`,
    importance: +(1 / (i + 1) * 0.25 + Math.random() * 0.05).toFixed(4),
    shapMean: +(Math.random() * 0.08 + 0.01).toFixed(4)
  })).sort((a, b) => b.importance - a.importance);

  return {
    ...event,
    evaluation: {
      evaluationId: `EVAL-${trainingJob.trainingJobName}`,
      testDataUri: event.preprocessing.preprocessedTestUri,
      taskType,
      metrics,
      baselineMetrics: baseline,
      improvementVsBaseline,
      primaryMetricName: taskType === 'REGRESSION' ? 'r2' : 'aucRoc',
      primaryMetricValue: primaryMetric,
      performanceThresholdApplied: minThreshold,
      meetsThreshold,
      featureImportance,
      modelArtifactUri: `${trainingJob.outputDataConfig.s3OutputPath}output/model.tar.gz`,
      evaluationReportUri: `s3://thrubit-ml-reports/evaluations/${trainingJob.trainingJobName}/report.json`,
      evaluatedAt: new Date().toISOString(),
      status: meetsThreshold ? 'EVALUATION_PASSED' : 'EVALUATION_FAILED'
    }
  };
};
