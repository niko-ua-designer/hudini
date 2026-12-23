//! The captured sound of every source and the one chunk made out of them.
use std::collections::VecDeque;
use std::sync::{Arc, Mutex, MutexGuard};

use crate::{CHUNK, FRAME};

/// A source keeps at most 200 ms; older sound is dropped
const CAP: usize = CHUNK * 5;

/// Sound of one source that is not mixed yet
#[derive(Default)]
pub(crate) struct Buffer(pub(crate) VecDeque<u8>);

impl Buffer {
    pub fn push(&mut self, data: &[u8]) {
        self.0.extend(data);
        if self.0.len() > CAP {
            // whole frames only, so the channels stay in place
            let extra = (self.0.len() - CAP).div_ceil(FRAME) * FRAME;
            self.0.drain(..extra);
        }
    }

    /// Up to one chunk of whole frames, oldest first
    fn take(&mut self) -> impl Iterator<Item = u8> + '_ {
        let n = self.0.len().min(CHUNK) / FRAME * FRAME;
        self.0.drain(..n)
    }
}

/// A buffer filled by a capture thread and emptied by the mixer
pub(crate) type Shared = Arc<Mutex<Buffer>>;

pub(crate) fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// One chunk out of all sources: missing data is silence, the sum is clamped
pub(crate) fn mix(buffers: &[Shared]) -> Vec<u8> {
    let mut sum = vec![0i32; CHUNK / 2];
    for b in buffers {
        let data: Vec<u8> = lock(b).take().collect();
        for (s, x) in sum.iter_mut().zip(data.chunks_exact(2)) {
            *s += i16::from_le_bytes([x[0], x[1]]) as i32;
        }
    }
    sum.iter().flat_map(|&s| (s.clamp(i16::MIN as i32, i16::MAX as i32) as i16).to_le_bytes()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn source(v: i16, frames: usize) -> Shared {
        let pcm: Vec<u8> = std::iter::repeat_n(v.to_le_bytes(), frames * 2).flatten().collect();
        let b = Shared::default();
        lock(&b).push(&pcm);
        b
    }
    fn sample(chunk: &[u8], i: usize) -> i16 {
        i16::from_le_bytes([chunk[i * 2], chunk[i * 2 + 1]])
    }

    #[test]
    fn mixing_clamps_and_fills_with_silence() {
        let silent = mix(&[]);
        assert_eq!((silent.len(), silent.iter().all(|&b| b == 0)), (CHUNK, true));
        let c = mix(&[source(30000, 10), source(30000, 5)]);
        assert_eq!((c.len(), sample(&c, 0), sample(&c, 10), sample(&c, 20)), (CHUNK, 32767, 30000, 0));
        assert_eq!(sample(&mix(&[source(-30000, 1), source(-30000, 1)]), 0), -32768);
    }

    #[test]
    fn a_buffer_keeps_200_ms_of_whole_frames() {
        let mut b = Buffer::default();
        b.push(&vec![1; CAP + 3]);
        assert_eq!(b.0.len(), CAP - 1);
        assert_eq!(b.take().count(), CHUNK);
    }
}
