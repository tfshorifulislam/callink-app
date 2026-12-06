import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildFallbackWaveform,
  downsampleWaveform,
  formatFileSize,
  formatVoiceDuration,
} from "./voiceHelpers";

describe("voiceHelpers", () => {
  it("formats voice durations and file sizes", () => {
    assert.equal(formatVoiceDuration(0), "0:00");
    assert.equal(formatVoiceDuration(73_000), "1:13");
    assert.equal(formatFileSize(512), "512 B");
    assert.equal(formatFileSize(2048), "2.0 KB");
    assert.equal(formatFileSize(3 * 1024 * 1024), "3.0 MB");
  });

  it("downsamples and clamps waveform bars", () => {
    const bars = downsampleWaveform([0, 0.5, 1.5, 0.2], 10);
    assert.equal(bars.length, 10);
    assert.ok(bars.every((b) => b >= 0.1 && b <= 1));
  });

  it("generates deterministic fallback waveforms", () => {
    const a = buildFallbackWaveform("msg-123", 20);
    const b = buildFallbackWaveform("msg-123", 20);
    assert.equal(a.length, 20);
    assert.deepEqual(a, b);
  });
});
