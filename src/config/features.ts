/** UI flags only. Future integrations remain unimplemented behind these flags. */
export const features = {
  premium: true,
  cameraVitals: true,
  showFutureSensors: true,
  heartRateWearable: false,
  poseEstimation: false,
  multimodalSync: false,
} as const;
export const FREE_ANALYSES_PER_MONTH = 3;
