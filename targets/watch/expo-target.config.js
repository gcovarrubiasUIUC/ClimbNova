module.exports = {
  type: "watch",
  name: "ClimbNovaWatch",
  displayName: "ClimbNova",
  bundleIdentifier: ".watchkitapp",
  deploymentTarget: "10.0",
  frameworks: ["HealthKit"],
  entitlements: { "com.apple.developer.healthkit": true },
};
