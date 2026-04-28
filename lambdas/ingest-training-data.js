exports.handler = async (event) => {
  const { modelName, modelVersion, datasetId, dataSource, targetColumn, taskType, requestedBy } = event;

  await new Promise((resolve) => {
    setTimeout(() => {
      console.log(`Ingesting training data for model ${modelName} v${modelVersion} — dataset: ${datasetId}, task: ${taskType}`);
      resolve();
    }, 2000);
  });

  const dataSourceProfiles = {
    S3: { connector: 'amazon-s3', latencyMs: 820, batchSize: 50000, compression: 'SNAPPY' },
    REDSHIFT: { connector: 'amazon-redshift', latencyMs: 2400, batchSize: 200000, compression: 'ZSTD' },
    GLUE_CATALOG: { connector: 'aws-glue', latencyMs: 1200, batchSize: 100000, compression: 'GZIP' },
    FEATURE_STORE: { connector: 'sagemaker-feature-store', latencyMs: 650, batchSize: 75000, compression: 'SNAPPY' },
    RDS: { connector: 'amazon-rds-mysql', latencyMs: 3100, batchSize: 30000, compression: 'NONE' }
  };

  const taskSchemas = {
    BINARY_CLASSIFICATION: {
      requiredColumns: [targetColumn, 'feature_set'],
      outputType: 'PROBABILITY',
      metricsToTrack: ['accuracy', 'f1', 'auc_roc', 'precision', 'recall']
    },
    MULTI_CLASS_CLASSIFICATION: {
      requiredColumns: [targetColumn, 'feature_set'],
      outputType: 'CLASS_PROBABILITIES',
      metricsToTrack: ['accuracy', 'weighted_f1', 'macro_f1', 'top_k_accuracy']
    },
    REGRESSION: {
      requiredColumns: [targetColumn, 'feature_set'],
      outputType: 'CONTINUOUS',
      metricsToTrack: ['rmse', 'mae', 'r2', 'mape']
    },
    RANKING: {
      requiredColumns: [targetColumn, 'query_id', 'feature_set'],
      outputType: 'SCORE',
      metricsToTrack: ['ndcg_at_10', 'mrr', 'map']
    },
    ANOMALY_DETECTION: {
      requiredColumns: ['feature_set'],
      outputType: 'ANOMALY_SCORE',
      metricsToTrack: ['precision_at_k', 'recall_at_k', 'auc_pr']
    }
  };

  const source = dataSourceProfiles[dataSource] || dataSourceProfiles.S3;
  const schema = taskSchemas[taskType] || taskSchemas.BINARY_CLASSIFICATION;
  const ingestionId = `INGEST-${datasetId}-${Date.now()}`;

  const totalRecords = Math.floor(Math.random() * 500000) + 100000;
  const malformedRecords = Math.floor(totalRecords * 0.0012);
  const duplicateRecords = Math.floor(totalRecords * 0.0034);
  const validRecords = totalRecords - malformedRecords - duplicateRecords;

  const columnStats = schema.requiredColumns.map((col) => ({
    column: col,
    nullRate: +(Math.random() * 0.015).toFixed(4),
    uniqueCount: Math.floor(Math.random() * 50000) + 500,
    dataType: col === targetColumn ? 'INT' : 'FLOAT64',
    minValue: col !== 'feature_set' ? +(Math.random() * -5).toFixed(4) : null,
    maxValue: col !== 'feature_set' ? +(Math.random() * 100 + 5).toFixed(4) : null
  }));

  return {
    ...event,
    ingestion: {
      ingestionId,
      datasetId,
      dataSource,
      connector: source.connector,
      batchSize: source.batchSize,
      compression: source.compression,
      totalRecords,
      validRecords,
      malformedRecords,
      duplicateRecords,
      dataQualityScore: +(validRecords / totalRecords * 100).toFixed(2),
      columnStats,
      schema: {
        taskType,
        targetColumn,
        requiredColumns: schema.requiredColumns,
        outputType: schema.outputType,
        metricsToTrack: schema.metricsToTrack
      },
      s3DataUri: `s3://thrubit-ml-datasets/${datasetId}/train/`,
      s3ValidationUri: `s3://thrubit-ml-datasets/${datasetId}/val/`,
      s3TestUri: `s3://thrubit-ml-datasets/${datasetId}/test/`,
      ingestionDurationMs: source.latencyMs + Math.floor(Math.random() * 400),
      requestedBy,
      ingestionTimestamp: new Date().toISOString(),
      status: 'INGESTION_COMPLETE'
    }
  };
};
