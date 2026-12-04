import Foundation
import UIKit
import Capacitor
import Speech
import AVFoundation

@objc(SueltaSpeechPlugin)
public class SueltaSpeechPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SueltaSpeechPlugin"
    public let jsName = "SueltaSpeech"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "checkPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openAppSettings", returnType: CAPPluginReturnPromise)
    ]

    private var audioEngine: AVAudioEngine?
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    private var speechRecognizer: SFSpeechRecognizer?
    private var isListening = false
    private var isStopping = false

    private func micPermissionString() -> String {
        switch AVAudioSession.sharedInstance().recordPermission {
        case .granted:
            return "granted"
        case .denied:
            return "denied"
        case .undetermined:
            return "prompt"
        @unknown default:
            return "prompt"
        }
    }

    private func speechPermissionString() -> String {
        switch SFSpeechRecognizer.authorizationStatus() {
        case .authorized:
            return "granted"
        case .denied, .restricted:
            return "denied"
        case .notDetermined:
            return "prompt"
        @unknown default:
            return "prompt"
        }
    }

    @objc public override func checkPermissions(_ call: CAPPluginCall) {
        let mic = micPermissionString()
        let speech = speechPermissionString()
        call.resolve([
            "microphone": mic,
            "speechRecognition": speech,
            "granted": mic == "granted" && speech == "granted"
        ])
    }

    @objc public override func requestPermissions(_ call: CAPPluginCall) {
        requestNativePermissions { micGranted, speechGranted in
            let mic = micGranted ? "granted" : self.micPermissionString()
            let speech = speechGranted ? "granted" : self.speechPermissionString()
            call.resolve([
                "microphone": mic,
                "speechRecognition": speech,
                "granted": micGranted && speechGranted
            ])
        }
    }

    private func requestNativePermissions(completion: @escaping (Bool, Bool) -> Void) {
        let session = AVAudioSession.sharedInstance()
        let handleMicResult: (Bool) -> Void = { micGranted in
            guard micGranted else {
                DispatchQueue.main.async {
                    completion(false, self.speechPermissionString() == "granted")
                }
                return
            }
            let currentSpeech = SFSpeechRecognizer.authorizationStatus()
            if currentSpeech == .authorized {
                DispatchQueue.main.async {
                    completion(true, true)
                }
            } else if currentSpeech == .notDetermined {
                SFSpeechRecognizer.requestAuthorization { status in
                    DispatchQueue.main.async {
                        completion(true, status == .authorized)
                    }
                }
            } else {
                DispatchQueue.main.async {
                    completion(true, false)
                }
            }
        }

        switch session.recordPermission {
        case .granted:
            handleMicResult(true)
        case .undetermined:
            session.requestRecordPermission { granted in
                handleMicResult(granted)
            }
        case .denied:
            handleMicResult(false)
        @unknown default:
            handleMicResult(false)
        }
    }

    @objc func openAppSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString), UIApplication.shared.canOpenURL(url) {
                UIApplication.shared.open(url, options: [:]) { success in
                    call.resolve(["opened": success])
                }
            } else {
                call.resolve(["opened": false])
            }
        }
    }

    @objc func start(_ call: CAPPluginCall) {
        let language = call.getString("language") ?? "es-ES"

        requestNativePermissions { [weak self] micGranted, speechGranted in
            guard let self = self else { return }

            guard micGranted && speechGranted else {
                call.resolve([
                    "started": false,
                    "errorCode": "permission_denied",
                    "microphone": micGranted ? "granted" : "denied",
                    "speechRecognition": speechGranted ? "granted" : "denied"
                ])
                return
            }

            DispatchQueue.main.async {
                self.beginRecognition(language: language, call: call)
            }
        }
    }

    private func beginRecognition(language: String, call: CAPPluginCall) {
        teardownAudio(emitEvent: false)
        isStopping = false

        let recognizer = SFSpeechRecognizer(locale: Locale(identifier: language))
            ?? SFSpeechRecognizer(locale: Locale(identifier: "es-ES"))
            ?? SFSpeechRecognizer()

        guard let activeRecognizer = recognizer, activeRecognizer.isAvailable else {
            call.resolve([
                "started": false,
                "errorCode": "service_unavailable",
                "message": "El servicio de reconocimiento de voz no está disponible en este momento."
            ])
            return
        }

        self.speechRecognizer = activeRecognizer

        do {
            let audioSession = AVAudioSession.sharedInstance()
            try audioSession.setCategory(.record, mode: .measurement, options: .duckOthers)
            try audioSession.setActive(true, options: .notifyOthersOnDeactivation)

            let engine = AVAudioEngine()
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.shouldReportPartialResults = true

            let inputNode = engine.inputNode
            let recordingFormat = inputNode.outputFormat(forBus: 0)
            guard recordingFormat.sampleRate > 0, recordingFormat.channelCount > 0 else {
                throw NSError(domain: "SueltaSpeech", code: -1, userInfo: [NSLocalizedDescriptionKey: "Formato de micrófono no disponible"])
            }

            inputNode.removeTap(onBus: 0)
            inputNode.installTap(onBus: 0, bufferSize: 1024, format: recordingFormat) { [weak self] buffer, _ in
                self?.recognitionRequest?.append(buffer)
            }

            engine.prepare()
            try engine.start()

            self.audioEngine = engine
            self.recognitionRequest = request
            self.isListening = true

            self.recognitionTask = activeRecognizer.recognitionTask(with: request) { [weak self] result, error in
                guard let self = self else { return }

                if let result = result {
                    let transcript = result.bestTranscription.formattedString
                    self.notifyListeners("speechPartial", data: [
                        "transcript": transcript,
                        "isFinal": result.isFinal
                    ])
                    if result.isFinal {
                        DispatchQueue.main.async {
                            self.teardownAudio(emitEvent: true, reason: "final")
                        }
                    }
                }

                if let error = error {
                    let wasStopping = self.isStopping
                    DispatchQueue.main.async {
                        self.teardownAudio(emitEvent: !wasStopping, reason: wasStopping ? "stopped" : error.localizedDescription)
                    }
                }
            }

            self.notifyListeners("speechState", data: ["listening": true])
            call.resolve(["started": true])
        } catch {
            self.teardownAudio(emitEvent: false)
            call.resolve([
                "started": false,
                "errorCode": "audio_error",
                "message": error.localizedDescription
            ])
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.isStopping = true
            self.teardownAudio(emitEvent: true, reason: "stopped")
            call.resolve(["stopped": true])
        }
    }

    private func teardownAudio(emitEvent: Bool, reason: String = "stopped") {
        let wasListening = isListening
        isListening = false

        if let engine = audioEngine {
            if engine.isRunning {
                engine.stop()
            }
            engine.inputNode.removeTap(onBus: 0)
        }
        audioEngine = nil

        recognitionRequest?.endAudio()
        recognitionRequest = nil

        recognitionTask?.cancel()
        recognitionTask = nil

        do {
            try AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        } catch {
            // Ignorar si la sesión ya estaba inactiva
        }

        if emitEvent && wasListening {
            notifyListeners("speechState", data: [
                "listening": false,
                "reason": reason
            ])
        }
    }
}
