// Opens the game in Safari, and from the home screen the way it's installed on a phone, and turns the phone at several
// moments of the load. Pictures and the times of the turns go to the folder in OUT.
import XCTest

final class TurnTests: XCTestCase {
  let url = URL(string: "http://localhost:8123/")!
  let out = ProcessInfo.processInfo.environment["OUT"] ?? NSTemporaryDirectory()
  let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
  let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  var n = 0

  func note(_ s: String) {
    let line = String(format: "%.2f TEST ", Date().timeIntervalSince1970) + s + "\n", p = out + "/page.log"
    print(line)
    if let f = FileHandle(forWritingAtPath: p) { f.seekToEndOfFile(); f.write(line.data(using: .utf8)!); f.closeFile() }
  }
  func shot(_ name: String) {
    n += 1
    let file = String(format: "%@-%02d.png", name, n)
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: out + "/" + file))
    note("picture " + file)
  }
  func turn(_ o: UIDeviceOrientation) { note("turning"); XCUIDevice.shared.orientation = o; note("turned to " + (o.isLandscape ? "sideways" : "upright")) }
  func wait(_ s: Double) { Thread.sleep(forTimeInterval: s) }
  // turn after so many seconds, look at it for a while, turn back
  func turning(_ name: String, after s: Double) {
    wait(s); shot(name + "-before"); turn(.landscapeLeft)
    let t = Date()
    for at in [0.7, 2, 4, 8, 15, 30] { wait(max(0, at - Date().timeIntervalSince(t))); shot(name + "-sideways-\(at)s") }
    turn(.portrait); wait(1); shot(name + "-upright")
  }

  override func setUp() { continueAfterFailure = true; XCUIDevice.shared.orientation = .portrait }

  // left alone, never turned: does it load at all here
  func testLoad() {
    XCUIDevice.shared.system.open(url)
    for i in 1...6 { wait(30); shot("load-\(i * 30)s") }
  }

  func testSafari() {
    for s in [1.0, 5, 12] {
      safari.terminate(); XCUIDevice.shared.orientation = .portrait
      note("Safari, turned after \(s) s"); XCUIDevice.shared.system.open(url)
      turning("safari-\(Int(s))", after: s)
    }
  }

  func testHomeScreen() {
    XCUIDevice.shared.system.open(url)
    _ = safari.wait(for: .runningForeground, timeout: 30); wait(45); shot("add-1")
    // Share > Add to Home Screen; newer Safari keeps Share behind a "more" button
    let find = { (names: [String]) -> XCUIElement? in
      for a in [self.safari, self.home] { for x in names { let e = a.descendants(matching: .any).matching(NSPredicate(format: "label == %@ OR identifier == %@", x, x)).firstMatch; if e.waitForExistence(timeout: 4) { return e } } }
      return nil
    }
    if let e = find(["ShareButton", "Share"]) { e.tap() } else if let m = find(["MoreMenuButton", "More", "PageFormatMenuButton"]) { m.tap(); wait(2); find(["Share", "ShareButton"])?.tap() }
    wait(3); shot("add-2")
    if find(["Add to Home Screen"]) == nil { find(["View More", "More", "Edit Actions…"])?.tap(); safari.swipeUp(); wait(2); shot("add-3") }
    find(["Add to Home Screen"])?.tap(); wait(3); shot("add-4")
    find(["Add"])?.tap(); wait(4); shot("add-5")
    let icon = home.icons["HEADCOUNT"].firstMatch
    if !icon.waitForExistence(timeout: 10) { try? (safari.debugDescription + "\n\n" + home.debugDescription).write(toFile: out + "/screen.txt", atomically: true, encoding: .utf8); XCTFail("the icon isn't on the home screen"); return }
    for s in [1.0, 5, 12] {
      XCUIDevice.shared.press(.home); wait(1); XCUIDevice.shared.press(.home); wait(1)
      closeAll(); XCUIDevice.shared.orientation = .portrait; wait(1)
      note("home screen app, turned after \(s) s"); home.icons["HEADCOUNT"].firstMatch.tap()
      turning("app-\(Int(s))", after: s)
    }
  }
  // the app switcher: throw the game away, so the next start is a fresh one
  func closeAll() {
    let a = home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.999)), b = home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6))
    a.press(forDuration: 0.1, thenDragTo: b, withVelocity: .slow, thenHoldForDuration: 1); wait(1)
    home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).press(forDuration: 0.05, thenDragTo: home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.02)), withVelocity: .fast, thenHoldForDuration: 0); wait(1)
    XCUIDevice.shared.press(.home); wait(1)
  }
}
