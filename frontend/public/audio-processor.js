// AudioWorklet processor — runs in the audio rendering thread
class AudioProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel && channel.length > 0) {
      // Transfer a copy so the main thread can safely read it
      const copy = new Float32Array(channel);
      this.port.postMessage({ audioData: copy }, [copy.buffer]);
    }
    return true;
  }
}

registerProcessor('audio-processor', AudioProcessor);
