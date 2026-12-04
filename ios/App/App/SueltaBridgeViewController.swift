import UIKit
import Capacitor

class SueltaBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(SueltaWidgetPlugin())
        bridge?.registerPluginInstance(SueltaSpeechPlugin())
    }
}
