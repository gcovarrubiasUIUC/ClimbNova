/** UI flags only. Future integrations remain unimplemented behind these flags. */
export const features = {
  premium: true,
  cameraVitals: true,
  showFutureSensors: true,
  gripForce: false,
  heartRateWearable: false,
  poseEstimation: false,
  multimodalSync: false,
} as const;
export const FREE_ANALYSES_PER_MONTH = 3;
