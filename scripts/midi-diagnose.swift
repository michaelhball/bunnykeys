// macOS CoreMIDI input inventory. Read-only: sends no MIDI messages.
// Run: swift -module-cache-path /tmp/migs-swift-cache scripts/midi-diagnose.swift
import Foundation
import CoreMIDI

func name(_ object: MIDIObjectRef) -> String {
    for property in [kMIDIPropertyDisplayName, kMIDIPropertyName] {
        var value: Unmanaged<CFString>?
        if MIDIObjectGetStringProperty(object, property, &value) == noErr,
           let text = value?.takeRetainedValue() as String?, !text.isEmpty { return text }
    }
    return "Unnamed"
}
var client = MIDIClientRef()
let status = MIDIClientCreateWithBlock("Migs Keys input diagnostic" as CFString, &client) { _ in }
guard status == noErr else {
    print("Could not connect to CoreMIDI: OSStatus \(status)")
    exit(1)
}
defer { MIDIClientDispose(client) }
print("CoreMIDI devices: \(MIDIGetNumberOfDevices())")
for i in 0..<MIDIGetNumberOfDevices() {
    let device = MIDIGetDevice(i)
    var offline: Int32 = 0
    MIDIObjectGetIntegerProperty(device, kMIDIPropertyOffline, &offline)
    print("Device: \(name(device)) · \(offline == 0 ? "online" : "offline")")
}
print("MIDI inputs: \(MIDIGetNumberOfSources())")
for i in 0..<MIDIGetNumberOfSources() {
    let source = MIDIGetSource(i)
    print("Input: \(name(source))")
}
print("MIDI outputs: \(MIDIGetNumberOfDestinations())")
for i in 0..<MIDIGetNumberOfDestinations() {
    print("Output: \(name(MIDIGetDestination(i)))")
}

// Optional bounded input test. All MIDI inputs are monitored, without outputs.
// Example: ... scripts/midi-diagnose.swift --listen 30
if let flag = CommandLine.arguments.firstIndex(of: "--listen") {
    let seconds = flag + 1 < CommandLine.arguments.count ? Double(CommandLine.arguments[flag + 1]) ?? 30 : 30
    guard seconds >= 1 && seconds <= 60 else { print("Choose 1–60 seconds."); exit(2) }
    var ports: [MIDIPortRef] = []
    let lock = NSLock()
    var received = 0
    for i in 0..<MIDIGetNumberOfSources() {
        let source = MIDIGetSource(i)
        let label = name(source)
        var port = MIDIPortRef()
        let result = MIDIInputPortCreateWithBlock(client, "Migs Keys read-only input test" as CFString, &port) { list, _ in
            var packet = UnsafeRawPointer(list).advanced(by: MemoryLayout<MIDIPacketList>.offset(of: \.packet)!).assumingMemoryBound(to: MIDIPacket.self)
            for _ in 0..<list.pointee.numPackets {
                let bytes = UnsafeRawPointer(packet).advanced(by: MemoryLayout<MIDIPacket>.offset(of: \.data)!).assumingMemoryBound(to: UInt8.self)
                let data = Array(UnsafeBufferPointer(start: bytes, count: Int(packet.pointee.length)))
                // Ignore realtime clock/active-sensing packets; show musical data.
                if data.contains(where: { $0 < 0xF8 }) {
                    lock.lock()
                    received += 1
                    if received <= 60 { print("Received on \(label): " + data.prefix(24).map { String(format: "%02X", $0) }.joined(separator: " ")) }
                    fflush(stdout)
                    lock.unlock()
                }
                packet = UnsafePointer(MIDIPacketNext(packet))
            }
        }
        guard result == noErr else { print("Cannot open input \(label): \(result)"); continue }
        let connected = MIDIPortConnectSource(port, source, nil)
        if connected == noErr { ports.append(port) } else { print("Cannot connect input \(label): \(connected)"); MIDIPortDispose(port) }
    }
    print("Listening to \(ports.count) input(s) for \(Int(seconds)) seconds. Play several keys now.")
    fflush(stdout)
    RunLoop.current.run(until: Date().addingTimeInterval(seconds))
    for port in ports { MIDIPortDispose(port) }
    lock.lock(); print("Received \(received) musical MIDI packet(s)."); lock.unlock()
}
