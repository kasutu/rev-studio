#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// Plays the simulation through AVAudioEngine.
@interface RevAudio : NSObject
+ (instancetype)shared;
- (NSString *)specs;
- (void)start;
- (void)pause:(BOOL)on;
- (void)load:(NSArray<NSNumber *> *)setup how:(NSInteger)how;
- (void)morph:(NSArray<NSNumber *> *)setup;
- (void)command:(NSInteger)kind args:(NSArray<NSNumber *> *)args;
- (NSArray<NSNumber *> *)poll;
- (void)record;
- (double)saveRecording:(NSString *)path;
@end

NS_ASSUME_NONNULL_END
