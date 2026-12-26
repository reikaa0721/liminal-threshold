#if __has_include(<UIKit/UIKit.h>)
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <AVFAudio/AVFAudio.h>
#else
#import "Interfaces.h"
#endif

@interface RadioController : UIViewController <WKNavigationDelegate>
@end
@implementation RadioController
- (UIStatusBarStyle)preferredStatusBarStyle { return UIStatusBarStyleLightContent; }
- (void)loadView {
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    config.allowsInlineMediaPlayback = 1;
    config.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
    WKWebView *browser = [[WKWebView alloc] initWithFrame:(CGRect){0} configuration:config];
    browser.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    browser.scrollView.bounces = 0;
    browser.navigationDelegate = self;
    self.view = browser;
}
- (void)openRadio {
    NSURL *root = [NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"Web"];
    [(WKWebView *)self.view loadFileURL:[root URLByAppendingPathComponent:@"index.html"]
                   allowingReadAccessToURL:root];
}
- (void)viewDidLoad {
    [super viewDidLoad];
    [self openRadio];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView {
    [self openRadio];
}
@end

@interface RadioScene : NSObject <UIWindowSceneDelegate>
@property (strong, nonatomic) UIWindow *window;
@end
@implementation RadioScene
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session
      options:(UISceneConnectionOptions *)options {
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    self.window.rootViewController = [RadioController new];
    [self.window makeKeyAndVisible];
}
@end

@interface RadioApp : NSObject <UIApplicationDelegate>
@end
@implementation RadioApp
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)options {
    [AVAudioSession.sharedInstance setCategory:AVAudioSessionCategoryPlayback error:0];
    return 1;
}
- (UISceneConfiguration *)application:(UIApplication *)app
  configurationForConnectingSceneSession:(UISceneSession *)session
  options:(UISceneConnectionOptions *)options {
    UISceneConfiguration *config = [[UISceneConfiguration alloc] initWithName:nil sessionRole:session.role];
    config.delegateClass = RadioScene.class;
    return config;
}
@end

int main(int argc, char **argv) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass(RadioApp.class));
    }
}
