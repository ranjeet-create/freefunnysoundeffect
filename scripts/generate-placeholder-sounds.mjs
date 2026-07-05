#!/usr/bin/env node
/**
 * Generates synthetic placeholder WAV files for every `isPlaceholder: true`
 * entry in src/content/sounds.json. Pure Node, no dependencies, no ffmpeg/sox
 * required — writes raw PCM samples directly into a WAV container.
 *
 * These are NOT real sound effects. They're short synthesized tones so the
 * catalog, player, and download flow can be built and tested end-to-end
 * before the real CC0 sound library is sourced.
 *
 * Run manually: node scripts/generate-placeholder-sounds.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const soundsJsonPath = path.join(rootDir, 'src/content/sounds.json');
const outDir = path.join(rootDir, 'public/sounds');
const SAMPLE_RATE = 44100;

mkdirSync(outDir, { recursive: true });

/** Deterministic small hash so the same id always yields the same tone. */
function hashString(str) {
	let hash = 0;
	for (let i = 0; i < str.length; i++) {
		hash = (hash * 31 + str.charCodeAt(i)) | 0;
	}
	return Math.abs(hash);
}

/** Synthesize mono 16-bit PCM samples: a fundamental + a fifth overtone, faded in/out. */
function synthesize(id, durationSeconds) {
	const hash = hashString(id);
	const freq = 220 + (hash % 8) * 82.4; // spread across roughly A3–A5
	const waveform = hash % 2 === 0 ? 'sine' : 'square';
	const numSamples = Math.round(SAMPLE_RATE * durationSeconds);
	const samples = new Int16Array(numSamples);
	const fadeSamples = Math.min(Math.round(SAMPLE_RATE * 0.015), Math.floor(numSamples / 4));
	const amplitude = 0.6 * 32767;

	for (let i = 0; i < numSamples; i++) {
		const t = i / SAMPLE_RATE;
		let value;
		if (waveform === 'sine') {
			value = Math.sin(2 * Math.PI * freq * t) * 0.7 + Math.sin(2 * Math.PI * freq * 1.5 * t) * 0.3;
		} else {
			value = Math.sign(Math.sin(2 * Math.PI * freq * t));
		}

		let envelope = 1;
		if (i < fadeSamples) envelope = i / fadeSamples;
		else if (i > numSamples - fadeSamples) envelope = (numSamples - i) / fadeSamples;

		samples[i] = Math.round(value * amplitude * envelope);
	}

	return { samples, freq, waveform };
}

/** Wrap raw PCM samples in a canonical 44-byte RIFF/WAVE/PCM header. */
function toWavBuffer(samples) {
	const dataSize = samples.length * 2;
	const buffer = Buffer.alloc(44 + dataSize);

	buffer.write('RIFF', 0, 'ascii');
	buffer.writeUInt32LE(36 + dataSize, 4);
	buffer.write('WAVE', 8, 'ascii');
	buffer.write('fmt ', 12, 'ascii');
	buffer.writeUInt32LE(16, 16); // fmt chunk size
	buffer.writeUInt16LE(1, 20); // PCM
	buffer.writeUInt16LE(1, 22); // mono
	buffer.writeUInt32LE(SAMPLE_RATE, 24);
	buffer.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate (mono, 16-bit)
	buffer.writeUInt16LE(2, 32); // block align
	buffer.writeUInt16LE(16, 34); // bits per sample
	buffer.write('data', 36, 'ascii');
	buffer.writeUInt32LE(dataSize, 40);

	for (let i = 0; i < samples.length; i++) {
		buffer.writeInt16LE(samples[i], 44 + i * 2);
	}

	return buffer;
}

const sounds = JSON.parse(readFileSync(soundsJsonPath, 'utf-8'));
const placeholders = sounds.filter((s) => s.isPlaceholder);

if (placeholders.length === 0) {
	console.log('No isPlaceholder:true entries found in sounds.json — nothing to generate.');
	process.exit(0);
}

console.log(`Generating ${placeholders.length} placeholder WAV file(s)...\n`);
console.log('id'.padEnd(24), 'freq(Hz)'.padEnd(10), 'wave'.padEnd(8), 'duration'.padEnd(10), 'bytes'.padEnd(10), 'matches JSON?');

for (const sound of placeholders) {
	const { samples, freq, waveform } = synthesize(sound.id, sound.durationSeconds);
	const buffer = toWavBuffer(samples);
	const outPath = path.join(outDir, `${sound.id}.wav`);
	writeFileSync(outPath, buffer);

	const matches = buffer.length === sound.fileSizeBytes ? 'yes' : `NO (json says ${sound.fileSizeBytes})`;
	console.log(
		sound.id.padEnd(24),
		freq.toFixed(1).padEnd(10),
		waveform.padEnd(8),
		`${sound.durationSeconds}s`.padEnd(10),
		String(buffer.length).padEnd(10),
		matches,
	);
}

console.log(`\nDone. Wrote to ${outDir}`);
