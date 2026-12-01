Pod::Spec.new do |s|
  s.name = 'ClimbNovaWatch'
  s.version = '1.0.0'
  s.summary = 'ClimbNova Apple Watch workout mirroring'
  s.homepage = 'https://github.com/gcovarrubiasUIUC/ClimbNova'
  s.author = 'ClimbNova'
  s.license = { :type => 'Proprietary' }
  s.source = { :git => 'https://github.com/gcovarrubiasUIUC/ClimbNova.git' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.0'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'HealthKit'
  s.source_files = '**/*.swift'
end
