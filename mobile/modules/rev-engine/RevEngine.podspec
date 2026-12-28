Pod::Spec.new do |s|
  s.name           = 'RevEngine'
  s.version        = '1.0.0'
  s.summary        = 'Live engine sound simulation'
  s.license        = 'MIT'
  s.author         = 'Rev Studio'
  s.homepage       = 'https://github.com/kasutu/rev-studio'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'UIKit'

  # cpp/sim is included by cpp/Sim.inc, so it must not be compiled by itself.
  s.source_files = 'ios/*.{h,mm,swift}', 'cpp/*.{hpp,cpp}'
  s.public_header_files = 'ios/RevAudio.h'
  s.private_header_files = 'cpp/*.hpp'
  s.preserve_paths = 'cpp/**/*'
  s.libraries = 'c++'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'CLANG_CXX_LANGUAGE_STANDARD' => 'c++20',
    'GCC_OPTIMIZATION_LEVEL' => '3',
    'GCC_SYMBOLS_PRIVATE_EXTERN' => 'YES',
    'OTHER_CPLUSPLUSFLAGS' => '$(inherited) -ffp-contract=off',
    'HEADER_SEARCH_PATHS' => '$(inherited) "$(PODS_TARGET_SRCROOT)/cpp"'
  }
end
