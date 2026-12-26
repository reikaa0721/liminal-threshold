// Narrow declarations for the Apple runtime calls made by Radio.m.
// For macOS builds include the system SDK headers instead.
typedef signed char BOOL;
typedef long NSInteger;
typedef unsigned long NSUInteger;
typedef struct CGPoint { double x, y; } CGPoint;
typedef struct CGSize { double width, height; } CGSize;
typedef struct CGRect { CGPoint origin; CGSize size; } CGRect;
#define nil ((id)0)
#define UIStatusBarStyleLightContent 1
#define UIScrollViewContentInsetAdjustmentNever 2
#define WKAudiovisualMediaTypeNone 0
typedef NSInteger UIStatusBarStyle;

@class NSString, NSURL, UIScene, UIWindowScene, UIApplication, UISceneConnectionOptions, NSDictionary;
__attribute__((objc_root_class))
@interface NSObject
+ (instancetype)alloc;
+ (instancetype)new;
+ (Class)class;
- (instancetype)init;
@end
@interface NSString: NSObject @end
@interface NSURL: NSObject
- (NSURL *)URLByAppendingPathComponent:(NSString *)path;
@end
@interface NSBundle: NSObject
+ (instancetype)mainBundle;
@property (readonly) NSURL *resourceURL;
@end
@interface UISceneSession: NSObject
@property (readonly) NSString *role;
@end
@interface UISceneConfiguration: NSObject
- (instancetype)initWithName:(NSString *)name sessionRole:(NSString *)role;
@property Class delegateClass;
@end
@interface UIView: NSObject @end
@interface UIViewController: NSObject
@property (strong) UIView *view;
- (void)viewDidLoad;
@end
@interface UIWindow: UIView
- (instancetype)initWithWindowScene:(UIWindowScene *)windowScene;
@property (strong) UIViewController *rootViewController;
- (void)makeKeyAndVisible;
@end
@interface UIScrollView: UIView
@property NSInteger contentInsetAdjustmentBehavior;
@property BOOL bounces;
@end
@interface WKWebViewConfiguration: NSObject
@property BOOL allowsInlineMediaPlayback;
@property NSUInteger mediaTypesRequiringUserActionForPlayback;
@end
@protocol WKNavigationDelegate @end
@protocol UIWindowSceneDelegate @end
@protocol UIApplicationDelegate @end
@interface WKWebView: UIView
- (instancetype)initWithFrame:(CGRect)rect configuration:(WKWebViewConfiguration *)configuration;
- (id)loadFileURL:(NSURL *)url allowingReadAccessToURL:(NSURL *)root;
@property (readonly) UIScrollView *scrollView;
@property (weak) id<WKNavigationDelegate> navigationDelegate;
@end
@interface AVAudioSession: NSObject
+ (instancetype)sharedInstance;
- (BOOL)setCategory:(NSString *)category error:(id *)error;
@end
extern NSString * const AVAudioSessionCategoryPlayback;
extern NSString *NSStringFromClass(Class);
extern int UIApplicationMain(int, char **, NSString *, NSString *);
