exports.handler = async (event) => {
  const { modelName, modelVersion, algorithm, preprocessing, ingestion } = event;

  await new Promise((resolve) => {
    setTimeout(() => {
      console.log(`Launching SageMaker training job for ${modelName} v${modelVersion} — algorithm: ${algorithm}, features: ${preprocessing.finalFeatureCount}`);
      resolve();
    }, 2000);
  });

  const taskType = ingestion.schema.taskType;

  const algorithmProfiles = {
    XGBOOST: {
      image: '683313688378.dkr.ecr.us-east-1.amazonaws.com/sagemaker-xgboost:1.7-1',
      instanceType: 'ml.m5.xlarge',
      hyperparameters: {
        num_round: 500,
        max_depth: 6,
        eta: 0.05,
        subsample: 0.8,
        colsample_bytree: 0.8,
        min_child_weight: 5,
        gamma: 0.1,
        lambda: 1,
        alpha: 0,
        eval_metric: taskType === 'REGRESSION' ? 'rmse' : 'auc',
        early_stopping_rounds: 20
      },
      estimatedDurationMin: 18
    },
    LIGHTGBM: {
      image: '683313688378.dkr.ecr.us-east-1.amazonaws.com/sagemaker-lightgbm:3.3.5',
      instanceType: 'ml.m5.xlarge',
      hyperparameters: {
        num_leaves: 64,
        learning_rate: 0.05,
        n_estimators: 1000,
        min_child_samples: 20,
        reg_alpha: 0.1,
        reg_lambda: 0.1,
        subsample: 0.8,
        colsample_bytree: 0.8,
        early_stopping_rounds: 50
      },
      estimatedDurationMin: 14
    },
    DEEP_LEARNING_TABULAR: {
      image: '763104351884.dkr.ecr.us-east-1.amazonaws.com/pytorch-training:2.1.0-gpu-py310',
      instanceType: 'ml.g4dn.xlarge',
      hyperparameters: {
        hidden_layers: [256, 128, 64],
        dropout: 0.3,
        batch_norm: true,
        learning_rate: 0.001,
        batch_size: 1024,
        epochs: 50,
        optimizer: 'AdamW',
        weight_decay: 1e-4,
        scheduler: 'cosine_annealing'
      },
      estimatedDurationMin: 45
    },
    RANDOM_FOREST: {
      image: '683313688378.dkr.ecr.us-east-1.amazonaws.com/sagemaker-sklearn:1.2-1',
      instanceType: 'ml.m5.2xlarge',
      hyperparameters: {
        n_estimators: 500,
        max_depth: 20,
        min_samples_split: 10,
        min_samples_leaf: 5,
        max_features: 'sqrt',
        n_jobs: -1,
        random_state: 42
      },
      estimatedDurationMin: 25
    },
    LINEAR_LEARNER: {
      image: '382416733822.dkr.ecr.us-east-1.amazonaws.com/linear-learner:1',
      instanceType: 'ml.c5.xlarge',
      hyperparameters: {
        predictor_type: taskType === 'REGRESSION' ? 'regressor' : 'binary_classifier',
        epochs: 20,
        optimizer: 'sgd',
        learning_rate: 0.01,
        l1: 1e-4,
        wd: 1e-4,
        num_models: 32,
        num_calibration_samples: 10000
      },
      estimatedDurationMin: 8
    }
  };

  const profile = algorithmProfiles[algorithm] || algorithmProfiles.XGBOOST;
  const trainingJobName = `${modelName.toLowerCase().replace(/\s+/g, '-')}-v${modelVersion}-${Date.now()}`;

  return {
    ...event,
    trainingJob: {
      trainingJobName,
      trainingJobArn: `arn:aws:sagemaker:us-east-1:123456789012:training-job/${trainingJobName}`,
      algorithm,
      algorithmImage: profile.image,
      instanceType: profile.instanceType,
      instanceCount: profile.instanceType.includes('g4dn') ? 1 : 1,
      volumeSizeGB: 50,
      hyperparameters: profile.hyperparameters,
      inputDataConfig: [
        { channelName: 'train', dataUri: preprocessing.preprocessedTrainUri, contentType: 'application/x-parquet' },
        { channelName: 'validation', dataUri: preprocessing.preprocessedValUri, contentType: 'application/x-parquet' }
      ],
      outputDataConfig: {
        s3OutputPath: `s3://thrubit-ml-artifacts/models/${trainingJobName}/`
      },
      checkpointConfig: {
        s3Uri: `s3://thrubit-ml-artifacts/checkpoints/${trainingJobName}/`
      },
      enableManagedSpotTraining: !profile.instanceType.includes('g4dn'),
      maxRuntimeSeconds: profile.estimatedDurationMin * 60 + 300,
      estimatedDurationMin: profile.estimatedDurationMin,
      roleArn: 'arn:aws:iam::123456789012:role/SageMakerExecutionRole',
      tags: [
        { Key: 'ModelName', Value: modelName },
        { Key: 'ModelVersion', Value: modelVersion },
        { Key: 'TaskType', Value: taskType },
        { Key: 'Environment', Value: 'production' }
      ],
      launchedAt: new Date().toISOString(),
      status: 'TRAINING_JOB_LAUNCHED'
    }
  };
};
