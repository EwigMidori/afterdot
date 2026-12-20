#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

static void hideTopEdge(WKWebView *view) {
    // The page already reserves the status bar inset and paints a solid header.
#if __IPHONE_OS_VERSION_MAX_ALLOWED >= 260000
    if (@available(iOS 26.0, *)) {
        view.scrollView.topEdgeEffect.hidden = YES;
    }
#endif
}

@interface AfterdotAppearance : NSObject <WKScriptMessageHandler>
@end

@implementation AfterdotAppearance
- (void)userContentController:(WKUserContentController *)controller
      didReceiveScriptMessage:(WKScriptMessage *)message {
    WKWebView *view = message.webView;
    if (!view || !message.frameInfo.isMainFrame || ![message.body isKindOfClass:NSDictionary.class]) return;
    NSNumber *color = message.body[@"rgb"];
    NSNumber *style = message.body[@"style"];
    if (![color isKindOfClass:NSNumber.class] || color.unsignedLongLongValue > 0xffffff ||
        ![style isKindOfClass:NSNumber.class] || style.unsignedLongLongValue > UIUserInterfaceStyleDark) return;

    unsigned rgb = color.unsignedIntValue;
    UIColor *paper = [UIColor colorWithRed:((rgb >> 16) & 255) / 255.0
                                     green:((rgb >> 8) & 255) / 255.0
                                      blue:(rgb & 255) / 255.0 alpha:1];
    UIWindow *window = view.window;
    window.overrideUserInterfaceStyle = (UIUserInterfaceStyle)style.integerValue;
    window.backgroundColor = paper;
    window.rootViewController.view.backgroundColor = paper;
    view.backgroundColor = paper;
    view.underPageBackgroundColor = paper;
    view.scrollView.backgroundColor = paper;
    hideTopEdge(view);
    [window.rootViewController setNeedsStatusBarAppearanceUpdate];
}
@end

void afterdot_bind_appearance(void *webview) {
    WKWebView *view = (__bridge WKWebView *)webview;
    hideTopEdge(view);
    [view.configuration.userContentController addScriptMessageHandler:[AfterdotAppearance new]
                                                                 name:@"afterdotAppearance"];
}
