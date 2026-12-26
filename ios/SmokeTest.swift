import Foundation
import WebKit

// Only the simulator executable includes this integration test.
@MainActor
func runSmokeTest(_ browser: WKWebView) {
    let script = #"""
        const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
        async function until(predicate, name) {
            for (let n = 0; n < 100; n++) {
                if (predicate()) return;
                await delay(100);
            }
            throw Error("Timeout: " + name);
        }
        try {
            const title = () => document.querySelector("#title")?.textContent.replace(/\s/g, "");
            await until(() => title()?.includes("晴海列车"), "first station: " + title());
            const play = document.querySelector("#play");
            play.click();
            await until(() => play.getAttribute("aria-pressed") === "true", "play state");
            const elapsed = () => document.querySelector("#elapsed")?.textContent.trim() ?? "";
            await until(() => /^\d+:[0-5]\d$/.test(elapsed()) && /[1-9]/.test(elapsed()), "player clock");
            const played = elapsed();
            document.querySelector("#next").click();
            await until(() => title()?.includes("风之丘"), "next station");
            const audio = new Audio("music/1.mp3");
            audio.muted = true;
            await audio.play();
            await until(() => audio.currentTime > 0.3, "local MP3 decode");
            audio.pause();
            await delay(1200);
            return {ok:true, played, station:title(), duration:audio.duration, width:innerWidth, height:innerHeight};
        } catch (error) {
            return {ok:false, message:String(error)};
        }
        """#
    browser.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
        let report: Any
        switch result {
        case .success(let value): report = value
        case .failure(let error): report = ["ok": false, "message": String(describing: error)]
        }
        do {
            let data = try JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted])
            let location = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            try data.write(to: location.appendingPathComponent("result.json"), options: .atomic)
        } catch {
            NSLog("Smoke test: %@", error.localizedDescription)
        }
    }
}
