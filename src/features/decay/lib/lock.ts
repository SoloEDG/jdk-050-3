import type { DecayEvent, DecaySample, TrackId } from '../../../shared/types';

/** Toggle the calibration lock on one sample; locked samples pull the arc fit harder. */
export function toggleLock(event: DecayEvent, trackId: TrackId, index: number): DecayEvent {
  return {
    ...event,
    tracks: event.tracks.map(track => {
      if (track.id !== trackId) return track;
      const samples: DecaySample[] = track.samples.map((sample, i) =>
        i === index ? { ...sample, locked: !sample.locked } : sample);
      return { ...track, samples };
    }),
  };
}

export function trackById(event: DecayEvent, trackId: TrackId) {
  return event.tracks.find(track => track.id === trackId) ?? event.tracks[0];
}
