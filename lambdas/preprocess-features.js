exports.handler = async (event) => {
  const { modelName, modelVersion, ingestion } = event;

  await new Promise((resolve) => {
    setTimeout(() => {
      console.log(`Preprocessing features for ${modelName} v${modelVersion} — ${ingestion.validRecords} valid records, task: ${ingestion.schema.taskType}`);
      resolve();
    }, 2000);
  });

  const taskType = ingestion.schema.taskType;

  const numericalTransforms = [
    { name: 'StandardScaler', description: 'Zero mean, unit variance', appliedTo: 'continuous features' },
    { name: 'MinMaxScaler', description: 'Scale to [0, 1] range', appliedTo: 'bounded features' },
    { name: 'Log1pTransformer', description: 'Log(1+x) for right-skewed distributions', appliedTo: 'count features' }
  ];

  const categoricalTransforms = [
    { name: 'OrdinalEncoder', description: 'Low-cardinality ordered categories', appliedTo: 'ordinal features' },
    { name: 'OneHotEncoder', description: 'Max 50 unique values, handle_unknown=ignore', appliedTo: 'nominal features' },
    { name: 'TargetEncoder', description: 'High-cardinality (>50 unique), smoothing=5', appliedTo: 'high-cardinality features' }
  ];

  const splitStrategy = {
    BINARY_CLASSIFICATION: { train: 0.70, val: 0.15, test: 0.15, stratify: true },
    MULTI_CLASS_CLASSIFICATION: { train: 0.70, val: 0.15, test: 0.15, stratify: true },
    REGRESSION: { train: 0.75, val: 0.12, test: 0.13, stratify: false },
    RANKING: { train: 0.70, val: 0.15, test: 0.15, stratify: false, groupBy: 'query_id' },
    ANOMALY_DETECTION: { train: 0.80, val: 0.10, test: 0.10, stratify: false }
  };

  const split = splitStrategy[taskType] || splitStrategy.BINARY_CLASSIFICATION;
  const validRecords = ingestion.validRecords;

  const trainCount = Math.floor(validRecords * split.train);
  const valCount = Math.floor(validRecords * split.val);
  const testCount = validRecords - trainCount - valCount;

  const featureCount = Math.floor(Math.random() * 80) + 20;
  const removedFeatures = Math.floor(featureCount * 0.08);
  const finalFeatureCount = featureCount - removedFeatures;

  const imbalanceRatio = taskType.includes('CLASSIFICATION') ? +(Math.random() * 8 + 1.2).toFixed(2) : null;
  const oversamplingApplied = imbalanceRatio !== null && imbalanceRatio > 3.0;

  const preprocessingPipelineId = `PREP-${modelName.toUpperCase().replace(/\s+/g, '_')}-${Date.now()}`;

  return {
    ...event,
    preprocessing: {
      preprocessingPipelineId,
      inputRecords: validRecords,
      trainCount,
      valCount,
      testCount,
      stratified: split.stratify,
      originalFeatureCount: featureCount,
      removedFeatures: {
        count: removedFeatures,
        reasons: ['zero_variance', 'near_zero_variance', 'high_null_rate']
      },
      finalFeatureCount,
      numericalTransforms,
      categoricalTransforms,
      imbalanceRatio,
      oversamplingApplied,
      oversamplingMethod: oversamplingApplied ? 'SMOTE' : null,
      missingValueStrategy: 'median_imputation',
      outlierStrategy: 'IQR_CLIPPING_3SD',
      featureImportanceMethod: 'MUTUAL_INFO',
      preprocessedDataUri: `s3://thrubit-ml-preprocessed/${preprocessingPipelineId}/`,
      preprocessedTrainUri: `s3://thrubit-ml-preprocessed/${preprocessingPipelineId}/train.parquet`,
      preprocessedValUri: `s3://thrubit-ml-preprocessed/${preprocessingPipelineId}/val.parquet`,
      preprocessedTestUri: `s3://thrubit-ml-preprocessed/${preprocessingPipelineId}/test.parquet`,
      preprocessingDurationMs: 2100 + Math.floor(Math.random() * 800),
      status: 'PREPROCESSING_COMPLETE'
    }
  };
};
