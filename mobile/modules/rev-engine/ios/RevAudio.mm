#import "RevAudio.h"
#import <AVFoundation/AVFoundation.h>
#include <algorithm>
#include <vector>
#include "../cpp/RevCore.hpp"

static std::vector<double> numbers(NSArray<NSNumber *> *a) {
    std::vector<double> v; v.reserve(a.count);
    for (NSNumber *n in a) v.push_back(n.doubleValue);
    return v;
}

@implementation RevAudio {
    AVAudioEngine *_engine;
    AVAudioSourceNode *_source;
    BOOL _wanted;                       // started and in the foreground
}

+ (instancetype)shared {
    static RevAudio *one; static dispatch_once_t once;
    dispatch_once(&once, ^{ one = [RevAudio new]; });
    return one;
}

- (NSString *)specs { return [NSString stringWithUTF8String:RevCore::get().specs().c_str()]; }

- (void)start {
    if (!_engine) {
        RevCore::get().run();
        _engine = [AVAudioEngine new];
        AVAudioFormat *format = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:48000 channels:2];
        RevCore *core = &RevCore::get();
        _source = [[AVAudioSourceNode alloc] initWithFormat:format renderBlock:^OSStatus(BOOL *silence, const AudioTimeStamp *time, AVAudioFrameCount count, AudioBufferList *out) {
            float both[1024], *left = (float *)out->mBuffers[0].mData, *right = (float *)out->mBuffers[out->mNumberBuffers > 1 ? 1 : 0].mData;
            for (AVAudioFrameCount at = 0; at < count;) {
                const int n = (int)std::min<AVAudioFrameCount>(512, count - at);
                core->pull(both, n);
                for (int i = 0; i < n; ++i) { left[at + i] = both[2 * i]; right[at + i] = both[2 * i + 1]; }
                at += n;
            }
            return noErr;
        }];
        [_engine attachNode:_source];
        [_engine connect:_source to:_engine.mainMixerNode format:format];
        NSNotificationCenter *center = NSNotificationCenter.defaultCenter;
        [center addObserver:self selector:@selector(interrupted:) name:AVAudioSessionInterruptionNotification object:nil];
        [center addObserver:self selector:@selector(changed:) name:AVAudioEngineConfigurationChangeNotification object:_engine];
        [center addObserver:self selector:@selector(changed:) name:AVAudioSessionMediaServicesWereResetNotification object:nil];
    }
    _wanted = YES;
    [self play];
}

- (void)play {
    if (!_wanted || _engine.isRunning) return;
    AVAudioSession *session = AVAudioSession.sharedInstance;
    [session setCategory:AVAudioSessionCategoryPlayback error:nil];      // heard with the mute switch on, like a music app
    [session setPreferredSampleRate:48000 error:nil];
    [session setPreferredIOBufferDuration:0.008 error:nil];
    [session setActive:YES error:nil];
    NSError *error = nil;
    if (![_engine startAndReturnError:&error]) NSLog(@"RevEngine: could not start audio: %@", error);
    RevCore::get().pause(false);
}

- (void)pause:(BOOL)on {
    if (!_engine) return;
    _wanted = !on;
    if (on) { RevCore::get().pause(true); [_engine pause]; } else [self play];
}

- (void)interrupted:(NSNotification *)note {
    const NSUInteger type = [note.userInfo[AVAudioSessionInterruptionTypeKey] unsignedIntegerValue];
    dispatch_async(dispatch_get_main_queue(), ^{
        if (type == AVAudioSessionInterruptionTypeBegan) { RevCore::get().pause(true); [self->_engine pause]; } else [self play];
    });
}
// Headphones in or out, or another sample rate: the engine has stopped itself.
- (void)changed:(NSNotification *)note { dispatch_async(dispatch_get_main_queue(), ^{ [self play]; }); }

- (void)load:(NSArray<NSNumber *> *)setup how:(NSInteger)how { RevCore::get().load(numbers(setup), (int)how); }
- (void)morph:(NSArray<NSNumber *> *)setup { RevCore::get().morph(numbers(setup)); }
- (void)command:(NSInteger)kind args:(NSArray<NSNumber *> *)args { RevCore::get().command((int)kind, numbers(args)); }
- (NSArray<NSNumber *> *)poll {
    const std::vector<double> v = RevCore::get().poll();
    NSMutableArray *a = [NSMutableArray arrayWithCapacity:v.size()];
    for (double x : v) [a addObject:@(x)];
    return a;
}
- (void)record { RevCore::get().record(true); }
- (double)saveRecording:(NSString *)path { return RevCore::get().saveRecording(path.UTF8String); }
@end
